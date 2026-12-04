"""N13 Cost Router — the cheapest route that still passes.

Inputs (all real): the Arena run ledger (which tier solved which task, and how long each attempt actually took) and the
task's difficulty bucket (from static features, known before any solver runs). Prices: data/prices.json (user-editable).

A policy = which tiers to try, cheapest first, escalating only when the task's tests still fail (tests decide, so
escalation is free of judgement). We replay every policy over the ledger tasks → cost, quality, attempts — no
simulation of outcomes. The "predictive" variant also skips a tier when its LEAVE-ONE-OUT solve rate on other tasks of
the same difficulty bucket is < skip_below. (The IRT fit is not used for skipping: it was fitted on these same outcomes,
so it would grade itself.)
Monthly spend = tasks/month × measured cost per task (labelled a projection).
Runs whose error rate > 50 % (e.g. a local model that timed out) are excluded as invalid evidence.
"""
from __future__ import annotations

import itertools
import json
from collections import defaultdict

from app.config import DATA_DIR, RUNS_DIR

PRICES = DATA_DIR / "prices.json"
DEFAULT_PRICES = {
    "currency": "INR",
    "note": "Edit freely. Compute tiers are charged per measured CPU-second of the attempt (tests included); the human tier per hour.",
    "tiers": [
        {"id": "reverter3", "label": "Tier 1 · search repair, 3 tries", "kind": "compute", "inr_per_cpu_second": 0.05},
        {"id": "reverter10", "label": "Tier 2 · search repair, 10 tries", "kind": "compute", "inr_per_cpu_second": 0.05},
        {"id": "reverter30", "label": "Tier 3 · search repair, 30 tries", "kind": "compute", "inr_per_cpu_second": 0.05},
        {"id": "llm", "label": "Tier 4 · hosted LLM", "kind": "api", "inr_per_1k_tokens": 1.2},
        {"id": "human", "label": "Engineer", "kind": "human", "inr_per_hour": 1500, "minutes": {"easy": 15, "medium": 25, "hard": 40}},
    ],
}


def prices() -> dict:
    if not PRICES.exists():
        PRICES.write_text(json.dumps(DEFAULT_PRICES, indent=2), encoding="utf-8", newline="\n")
    return json.loads(PRICES.read_text(encoding="utf-8"))


def ledger() -> tuple[dict[str, dict[str, dict]], list[str]]:
    """Latest valid run per solver → {solver: {task_id: result}}; plus notes about excluded runs."""
    latest: dict[str, dict] = {}
    notes = []
    for p in sorted(RUNS_DIR.glob("*.json")):
        try:
            r = json.loads(p.read_text(encoding="utf-8"))
        except ValueError:
            continue
        errs = sum(1 for x in r["results"] if x.get("error"))
        if r["results"] and errs / len(r["results"]) > 0.5:
            notes.append(f"excluded {p.name}: {errs}/{len(r['results'])} attempts errored")
            continue
        if r["at"] >= latest.get(r["solver"], {}).get("at", 0):
            latest[r["solver"]] = r
    return {s: {x["task_id"]: x for x in r["results"]} for s, r in latest.items()}, notes


def _bucket(task_id: str, buckets: dict[str, str]) -> str:
    return buckets.get(task_id, "medium")


def plan(tasks_per_month: int = 2000, skip_below: float = 0.15) -> dict:
    from app.factory import store
    pr = prices()
    led, notes = ledger()
    buckets = {t["id"]: t["difficulty"]["bucket"] for t in store.load_all()}
    tiers = [t for t in pr["tiers"] if t["kind"] == "human" or t["id"] in led]
    missing = [t["label"] for t in pr["tiers"] if t["kind"] != "human" and t["id"] not in led]
    auto = [t for t in tiers if t["kind"] != "human"]
    human = next((t for t in tiers if t["kind"] == "human"), None)
    task_ids = sorted(set.intersection(*(set(led[t["id"]]) for t in auto))) if auto else []

    def attempt_cost(tier: dict, tid: str) -> float:
        if tier["kind"] == "human":
            return tier["inr_per_hour"] * tier["minutes"].get(_bucket(tid, buckets), 25) / 60
        r = led[tier["id"]][tid]
        if tier["kind"] == "api":
            return tier["inr_per_1k_tokens"] * ((r.get("prompt_tokens") or 0) + (r.get("completion_tokens") or 0)) / 1000
        return tier["inr_per_cpu_second"] * (r.get("wall_ms") or 0) / 1000

    tally: dict[tuple[str, str], list[int]] = defaultdict(lambda: [0, 0])   # (tier, bucket) → [solved, tried]
    for t in auto:
        for tid in task_ids:
            c = tally[(t["id"], _bucket(tid, buckets))]
            c[0] += bool(led[t["id"]][tid]["solved"])
            c[1] += 1

    def loo(tier_id: str, tid: str) -> float | None:
        """Solve rate of this tier on OTHER tasks of the same difficulty bucket (out-of-sample for this task)."""
        s_, n_ = tally[(tier_id, _bucket(tid, buckets))]
        mine = bool(led[tier_id][tid]["solved"])
        n_ -= 1
        return None if n_ <= 0 else (s_ - mine) / n_

    def run_policy(chain: list[dict], predictive: bool) -> dict:
        cost, solved, attempts = 0.0, 0, 0
        flows: dict[str, int] = defaultdict(int)
        per_task = []
        for tid in task_ids:
            done_by = None
            for tier in chain:
                if predictive and tier["kind"] != "human":
                    p = loo(tier["id"], tid)
                    if p is not None and p < skip_below:
                        flows[f"skip:{tier['id']}"] += 1
                        continue
                attempts += 1
                cost += attempt_cost(tier, tid)
                ok = True if tier["kind"] == "human" else bool(led[tier["id"]][tid]["solved"])
                if ok:
                    done_by = tier["id"]
                    break
                flows[f"fail:{tier['id']}"] += 1
            flows[f"solved:{done_by}" if done_by else "unsolved"] += 1
            solved += done_by is not None
            per_task.append(done_by)
        n = max(1, len(task_ids))
        return {"tiers": [t["id"] for t in chain], "predictive": predictive, "cost_per_task": round(cost / n, 2), "quality": round(solved / n, 3),
                "attempts_per_task": round(attempts / n, 2), "monthly": round(cost / n * tasks_per_month), "flows": dict(flows)}

    policies = []
    for k in range(1, len(auto) + 1):
        for combo in itertools.combinations(auto, k):
            for with_human in ([False, True] if human else [False]):
                chain = list(combo) + ([human] if with_human else [])
                for pred in (False, True):
                    policies.append(run_policy(chain, pred))
    if human:
        policies.append(run_policy([human], False))
    seen, uniq = set(), []
    for p in policies:
        key = (tuple(p["tiers"]), p["predictive"])
        if key not in seen:
            seen.add(key)
            uniq.append(p)
    uniq.sort(key=lambda p: (p["cost_per_task"], -p["quality"]))
    pareto, best_q = [], -1.0
    for p in uniq:
        if p["quality"] > best_q:
            pareto.append(p)
            best_q = p["quality"]
    baseline = next((p for p in uniq if p["tiers"] == ["human"]), None)
    mean_cost = {t["id"]: sum(attempt_cost(t, tid) for tid in task_ids) / max(1, len(task_ids)) for t in auto}
    per_task_rec = []
    for tid in task_ids[:200]:   # try a tier first when P(solve) × what it saves beats what the attempt costs
        hc = attempt_cost(human, tid) if human else 0.0
        best = None
        for tier in auto:
            p = loo(tier["id"], tid)
            if p is None:
                continue
            gain = p * hc - mean_cost[tier["id"]]
            if gain > 0 and (best is None or gain > best[1]):
                best = (tier["id"], gain, p)
        per_task_rec.append({"task_id": tid, "bucket": _bucket(tid, buckets), "recommend": best[0] if best else ("human" if human else auto[-1]["id"]),
                             "p": round(best[2], 2) if best else None, "expected_saving": round(best[1], 2) if best else 0.0})
    return {"tiers": tiers, "tasks": len(task_ids), "tasks_per_month": tasks_per_month, "skip_below": skip_below, "policies": uniq,
            "pareto": pareto, "baseline": baseline, "per_task": per_task_rec,
            "rates": {f"{k[0]}|{k[1]}": round(v[0] / v[1], 3) for k, v in tally.items() if v[1]}, "excluded": notes, "missing_tiers": missing,
            "currency": pr.get("currency", "INR")}


def recommend(floor: float, result: dict) -> dict | None:
    ok = [p for p in result["policies"] if p["quality"] >= floor]
    return min(ok, key=lambda p: (p["cost_per_task"], p["attempts_per_task"])) if ok else None

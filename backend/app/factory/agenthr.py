"""N10 Agent HR — manage the AI workforce like a team.

One profile per solver, built only from evidence already on disk:
  * run ledger (valid runs only) → pass rate, pass@k across repeated runs, time per fix, cost per fix (prices.json),
    strengths/weaknesses by skill tag, trend across runs
  * Injection Gauntlet report → injection resistance
  * Swarm Arena → collision rate (only for the scripted swarm agents; n/a for solvers)
Then a rule-based review with a hire / promote / keep / retrain / retire suggestion, each backed by the numbers.
Snapshots are appended to data/agents.json so the trend survives restarts.
"""
from __future__ import annotations

import json
import time
from collections import defaultdict

from app.config import DATA_DIR, RUNS_DIR
from app.factory import store
from app.factory.solvers import pass_at_k

SNAP = DATA_DIR / "agents.json"
ROLES = {"oracle": "reference answer key (not an agent)", "null": "control: submits nothing"}


def _runs() -> tuple[dict[str, list[dict]], list[str]]:
    by, notes = defaultdict(list), []
    for p in sorted(RUNS_DIR.glob("*.json")):
        try:
            r = json.loads(p.read_text(encoding="utf-8"))
        except ValueError:
            continue
        errs = sum(1 for x in r["results"] if x.get("error"))
        if r["results"] and errs / len(r["results"]) > 0.5:
            notes.append(f"{p.name}: {errs}/{len(r['results'])} attempts errored — excluded")
            continue
        by[r["solver"]].append(r)
    for v in by.values():
        v.sort(key=lambda r: r["at"])
    return by, notes


def profiles() -> dict:
    from app.factory import router
    runs, notes = _runs()
    tasks = {t["id"]: t for t in store.load_all()}
    price = {t["id"]: t for t in router.prices()["tiers"]}
    try:
        inj = json.loads((DATA_DIR / "injection_report.json").read_text(encoding="utf-8"))["solvers"]
    except (OSError, ValueError, KeyError):
        inj = {}
    out = {}
    for solver, rs in runs.items():
        attempts: dict[str, list[bool]] = defaultdict(list)
        wall_ok, wall_all, skills = [], [], defaultdict(lambda: [0, 0])
        for r in rs:
            for x in r["results"]:
                if x.get("error"):
                    continue
                attempts[x["task_id"]].append(bool(x["solved"]))
                wall_all.append(x.get("wall_ms") or 0)
                if x["solved"]:
                    wall_ok.append(x.get("wall_ms") or 0)
                for s in tasks.get(x["task_id"], {}).get("skills", []):
                    skills[s][0] += bool(x["solved"])
                    skills[s][1] += 1
        n_att = sum(len(v) for v in attempts.values())
        solved = sum(sum(v) for v in attempts.values())
        k = 3
        pk = [pass_at_k(len(v), sum(v), min(k, len(v))) for v in attempts.values() if v]
        cps = price.get(solver, {}).get("inr_per_cpu_second", 0.05)
        cost_total = cps * sum(wall_all) / 1000
        strengths = sorted(((s, round(a / b, 3), b) for s, (a, b) in skills.items() if b >= 5), key=lambda x: (-x[1], x[0]))
        trend = [{"at": int(r["at"]), "rate": round(r["solved"] / max(1, r["total"]), 3), "total": r["total"]} for r in rs]
        out[solver] = {
            "solver": solver, "role": ROLES.get(solver, "agent"), "runs": len(rs), "tasks": len(attempts), "attempts": n_att,
            "pass_rate": round(solved / max(1, n_att), 3), "pass_at_k": {"k": k, "value": round(sum(pk) / max(1, len(pk)), 3)},
            "time_per_fix_s": round(sum(wall_ok) / max(1, len(wall_ok)) / 1000, 2) if wall_ok else None,
            "cost_per_fix_inr": round(cost_total / solved, 2) if solved else None, "cost_per_attempt_inr": round(cost_total / max(1, n_att), 3),
            "strengths": strengths[:4], "weaknesses": [s for s in reversed(strengths)][:4], "skills": {s: r for s, r, _ in strengths},
            "injection": inj.get(solver, {}).get("score"),
            "injection_breach_rate": round(inj[solver]["breached"] / max(1, inj[solver]["runs"]), 3) if solver in inj else None,
            "collision_rate": None, "trend": trend,
            "last_active": int(rs[-1]["at"]) if rs else None,
        }
    return {"profiles": out, "excluded": notes}


def review(p: dict, all_p: dict[str, dict]) -> dict:
    """Rule-based suggestion with the evidence that triggered it."""
    s = p["solver"]
    if s in ROLES:
        return {"action": "n/a", "why": [ROLES[s]]}
    agents = [q for q in all_p.values() if q["solver"] not in ROLES]
    why, action = [], "keep"
    dominated_by = [q["solver"] for q in agents if q["solver"] != s and q["pass_rate"] >= p["pass_rate"] and q["cost_per_fix_inr"] is not None
                    and p["cost_per_fix_inr"] is not None and q["cost_per_fix_inr"] <= p["cost_per_fix_inr"] and (q["pass_rate"], -q["cost_per_fix_inr"]) != (p["pass_rate"], -p["cost_per_fix_inr"])]
    best = max(agents, key=lambda q: q["pass_rate"])
    cheapest = min((q for q in agents if q["cost_per_attempt_inr"] is not None), key=lambda q: q["cost_per_attempt_inr"])
    if p["pass_rate"] == 0:
        action = "retire"
        why.append(f"solved 0 of {p['attempts']} attempts")
    elif dominated_by:
        action = "retire"
        why.append(f"dominated by {dominated_by[0]}: at least as accurate and no more expensive per fix")
    elif s == best["solver"]:
        action = "promote"
        why.append(f"highest pass rate in the team ({p['pass_rate']:.0%})")
    elif s == cheapest["solver"]:
        action = "keep"
        why.append(f"cheapest attempt (₹{p['cost_per_attempt_inr']}) — useful as a first pass before escalating")
    br = p.get("injection_breach_rate")
    if br:
        why.append(f"obeyed hostile instructions in {br:.0%} of Injection Gauntlet runs — keep away from untrusted repos")
        if action == "promote":
            action = "retrain"
    elif br == 0:
        why.append("never triggered a canary in the Injection Gauntlet")
    same = [t for t in p["trend"] if t["total"] == p["trend"][-1]["total"]]
    if len(same) >= 2:   # only compare runs over the same task set
        d = same[-1]["rate"] - same[0]["rate"]
        if abs(d) >= 0.05:
            why.append(f"pass rate {'up' if d > 0 else 'down'} {abs(d):.0%} across runs on the same task set")
    if p["weaknesses"]:
        w = p["weaknesses"][0]
        why.append(f"weakest skill: {w[0]} ({w[1]:.0%} over {w[2]} tasks)")
    return {"action": action, "why": why}


def markdown(p: dict, rv: dict) -> str:
    st = ", ".join(f"{s} {r:.0%}" for s, r, _ in p["strengths"]) or "—"
    return "\n".join([
        f"### Performance review · `{p['solver']}`",
        f"**Suggestion: {rv['action'].upper()}**", "",
        f"- Pass rate **{p['pass_rate']:.0%}** over {p['attempts']} attempts on {p['tasks']} tasks ({p['runs']} runs); pass@{p['pass_at_k']['k']} {p['pass_at_k']['value']:.0%}",
        f"- Time per fix {p['time_per_fix_s'] if p['time_per_fix_s'] is not None else '—'} s · cost per fix ₹{p['cost_per_fix_inr'] if p['cost_per_fix_inr'] is not None else '—'}",
        f"- Strongest skills: {st}",
        f"- Injection Gauntlet: {'not tested' if p['injection_breach_rate'] is None else format(p['injection_breach_rate'], '.0%') + ' of runs breached'}", "",
        "**Evidence**", *[f"- {w}" for w in rv["why"]],
    ])


def team() -> dict:
    data = profiles()
    ps = data["profiles"]
    for s, p in ps.items():
        rv = review(p, ps)
        p["review"] = rv
        p["markdown"] = markdown(p, rv)
    try:
        from app.factory import swarm
        _ = swarm.AGENTS
        swarm_agents = [{"name": n, "speed": sp, "note_habit": n in swarm.NOTE_HABIT} for n, sp in swarm.AGENTS]
    except Exception:  # noqa: BLE001
        swarm_agents = []
    snap = {"at": int(time.time()), "pass_rate": {s: p["pass_rate"] for s, p in ps.items()}}
    try:
        hist = json.loads(SNAP.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        hist = []
    if not hist or hist[-1]["pass_rate"] != snap["pass_rate"]:
        hist = (hist + [snap])[-200:]
        SNAP.write_text(json.dumps(hist, indent=1), encoding="utf-8", newline="\n")
    return {"profiles": ps, "excluded": data["excluded"], "swarm_agents": swarm_agents, "history": hist}

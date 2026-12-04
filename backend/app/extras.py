"""Feature batch #1 — multi-problem extensions built on the task factory and the live twin.

Each function here is exposed under /api/x/* and listed in the Feature Atlas (app/features.py).
"""
from __future__ import annotations

import hashlib
import json
import random
import re
import time
from collections import defaultdict

from app.config import DEPARTMENTS, RUNS_DIR
from app.factory import gaphunter, mutscore, store
from app.factory.scanner import scan_department, test_references

CANARY_PREFIX = "TASKFORGE-CANARY"


# ---------------------------------------------------------------- B1 Contamination canaries
def canary(task: dict) -> str:
    """Deterministic canary GUID per task. Embedded in starter tests; if it ever appears in model output, the task leaked."""
    return f"{CANARY_PREFIX}-{hashlib.sha256(('canary:' + task['content_hash']).encode()).hexdigest()[:24]}"


def canary_scan(text: str) -> dict:
    found = re.findall(CANARY_PREFIX + r"-[0-9a-f]{24}", text)
    by = {canary(t): t["id"] for t in store.load_all()}
    return {"found": [{"canary": c, "task_id": by.get(c)} for c in found], "contaminated": bool(found)}


# ---------------------------------------------------------------- B2 Onboarding curriculum
def curriculum(department: str) -> dict:
    tasks = [t for t in store.load_all() if t["department"] == department]
    funcs = {f.name: f for f in scan_department(department)}
    depth: dict[str, int] = {}

    def lvl(name: str, seen: frozenset = frozenset()) -> int:   # call-graph height: leaves are 0, callers sit above their callees
        if name in depth:
            return depth[name]
        kids = [c for c in funcs[name].calls if c in funcs and c != name and c not in seen]
        v = 1 + max((lvl(c, seen | {name}) for c in kids), default=-1)
        depth[name] = v
        return v
    for name in funcs:   # learn the leaves first, then the functions built on them
        lvl(name)
    tasks.sort(key=lambda t: (depth.get(t["target_symbol"], 0), t["difficulty"]["score"]))
    stages = []
    for i, t in enumerate(tasks):
        stages.append({"step": i + 1, "id": t["id"], "title": t["title"], "difficulty": t["difficulty"]["bucket"],
                       "level": depth.get(t["target_symbol"], 0), "symbol": t["target_symbol"],
                       "skills": t["skills"], "unlocks": [x for x in funcs if t["target_symbol"] in funcs[x].calls],
                       "xp": int(50 + t["difficulty"]["score"] * 150)})
    return {"department": department, "stages": stages, "total_xp": sum(s["xp"] for s in stages)}


# ---------------------------------------------------------------- B3 Candidate-unique interview packs
def interview_pack(candidate: str, role: str = "backend") -> dict:
    seed = int(hashlib.sha256(f"{candidate.lower().strip()}:{role}".encode()).hexdigest()[:8], 16)
    rng = random.Random(seed)
    tasks = [t for t in store.load_all() if t["department"] in DEPARTMENTS]   # only codebases we can run tests for
    pack = []
    for bucket in ("easy", "medium", "hard"):
        pool = [t for t in tasks if t["difficulty"]["bucket"] == bucket] or tasks
        t = rng.choice(pool)
        pack.append({"id": t["id"], "title": t["title"], "department": t["department"], "difficulty": bucket,
                     "minutes": {"easy": 15, "medium": 25, "hard": 40}[bucket]})
    integrity = hashlib.sha256(json.dumps(pack, sort_keys=True).encode()).hexdigest()[:16]
    return {"candidate": candidate, "role": role, "seed": seed, "tasks": pack, "integrity_hash": integrity,
            "note": "Each candidate gets a different, equally-validated set; leaked answers are useless to others."}


# ---------------------------------------------------------------- B4 Model capability DNA + B9 Elo leaderboard
def _runs():
    """Valid Arena runs only (the same rule as Dev Anatomy): runs where most tasks errored are skipped, and errored results
    are dropped, so infrastructure failures never count as a model failing a skill."""
    for p in sorted(RUNS_DIR.glob("*.json")):
        try:
            run = json.loads(p.read_text(encoding="utf-8"))
        except Exception:  # noqa: BLE001
            continue
        res = run.get("results") or []
        if res and sum(1 for x in res if x.get("error")) / len(res) > 0.5:
            continue
        yield {**run, "results": [x for x in res if not x.get("error")]}


def model_dna() -> dict:
    tasks = {t["id"]: t for t in store.load_all()}
    dna: dict[str, dict[str, list[int]]] = defaultdict(lambda: defaultdict(lambda: [0, 0]))
    for run in _runs():
        for r in run["results"]:
            t = tasks.get(r["task_id"])
            if not t:
                continue
            for s in t["skills"]:
                dna[run["solver"]][s][0] += int(r["solved"]); dna[run["solver"]][s][1] += 1
    return {solver: {s: round(a / b, 3) for s, (a, b) in sk.items()} for solver, sk in dna.items()}


def model_dna_groups() -> dict:
    """The same solve rates rolled up into Dev Anatomy's eleven skill groups, smoothed as (solved + 1) / (attempts + 2)."""
    from app.factory.anatomy import MUSCLES, SKILL_TO_MUSCLE
    tasks = {t["id"]: t for t in store.load_all()}
    agg: dict[str, dict[str, list[int]]] = defaultdict(lambda: defaultdict(lambda: [0, 0]))
    for run in _runs():
        for r in run["results"]:
            t = tasks.get(r["task_id"])
            if not t:
                continue
            for m in {SKILL_TO_MUSCLE[s] for s in t["skills"] if s in SKILL_TO_MUSCLE}:
                agg[run["solver"]][m][0] += int(r["solved"]); agg[run["solver"]][m][1] += 1
    return {"groups": [{"id": m, "label": lbl} for m, (lbl, _) in MUSCLES.items()],
            "solvers": {sv: {m: {"rate": round((a + 1) / (n + 2), 3), "n": n} for m, (a, n) in g.items()} for sv, g in agg.items()}}


def elo() -> list[dict]:
    rating = defaultdict(lambda: 1000.0)
    games = defaultdict(int)
    by_task: dict[str, dict[str, bool]] = defaultdict(dict)
    for run in _runs():
        for r in run["results"]:
            by_task[r["task_id"]][run["solver"]] = r["solved"]
    for res in by_task.values():
        solvers = list(res)
        for i in range(len(solvers)):
            for j in range(i + 1, len(solvers)):
                a, b = solvers[i], solvers[j]
                sa = 0.5 if res[a] == res[b] else (1.0 if res[a] else 0.0)
                ea = 1 / (1 + 10 ** ((rating[b] - rating[a]) / 400))
                rating[a] += 16 * (sa - ea); rating[b] += 16 * ((1 - sa) - (1 - ea))
                games[a] += 1; games[b] += 1
    return sorted([{"solver": s, "elo": round(r), "games": games[s]} for s, r in rating.items()], key=lambda x: -x["elo"])


# ---------------------------------------------------------------- B5 Spec clarity radar
def spec_clarity() -> list[dict]:
    out = []
    for t in store.load_all():
        md = t["requirements"]["markdown"]
        crit = len(t["requirements"]["acceptance_criteria"])
        numbers = len(re.findall(r"\d", md))
        examples = md.count("`")
        tests = len(t["tests"]["fail_to_pass"])
        score = min(1.0, 0.09 * crit + 0.004 * numbers + 0.008 * examples + 0.05 * tests)
        issues = []
        if crit < 3: issues.append("few acceptance criteria")
        if numbers < 3: issues.append("no concrete numbers/examples")
        if tests < 2: issues.append("behaviour pinned by a single test")
        out.append({"id": t["id"], "title": t["title"], "department": t["department"], "clarity": round(score, 2),
                    "verdict": "clear" if score >= 0.7 else "ambiguous" if score < 0.45 else "ok", "issues": issues})
    return sorted(out, key=lambda r: r["clarity"])


# ---------------------------------------------------------------- B6 Blast radius
def blast_radius(department: str, func: str) -> dict:
    from app.intel.prescribe import PLAYBOOKS
    m = mutscore.load().get("functions", {}).get(f"{department}:{func}", {})
    refs = test_references(department).get(func.split(".")[-1], [])
    funcs = scan_department(department)
    callers = [f.name for f in funcs if func.split(".")[-1] in f.calls]
    # everything that reaches this function through calls: a KPI that watches any of them is affected too
    reach, frontier = {func}, [func]
    while frontier:
        cur = frontier.pop().split(".")[-1]
        for f in funcs:
            if cur in f.calls and f.name not in reach:
                reach.add(f.name)
                frontier.append(f.name)
    kpis, via = [], {}
    for k, pb in PLAYBOOKS.items():
        hit = [x for x in pb.get("focus", []) if x in reach or x.split(".")[-1] in {r.split(".")[-1] for r in reach}]
        if hit:
            kpis.append(k)
            via[k] = "direct" if func in hit else f"via {hit[0]}"
    return {"department": department, "function": func, "tests": refs, "guarding_tests_from_mutation": m.get("guards", []),
            "callers": callers, "upstream": sorted(reach - {func}), "kpis": kpis, "kpi_via": via, "mutation_score": m.get("score"),
            "tasks": [t["id"] for t in store.load_all() if t["department"] == department and t["target_symbol"] == func]}


# ---------------------------------------------------------------- B7 Notification centre + B10 timeline
def notifications() -> list[dict]:
    from app.intel import hitl, orchestra
    o = orchestra.get()
    out = [{"kind": "approval", "title": p["title"], "at": p.get("queued_at", time.time()), "ref": p.get("mission"), "level": "warn"}
           for p in hitl.pending()[:10]]
    for m in list(o.missions)[:20]:
        if m.status == "done":
            out.append({"kind": "mission", "title": f"Mission complete: {m.title}", "at": m.messages[-1]["at"] if m.messages else m.started,
                        "ref": m.id, "level": "ok"})
        if m.template == "code_incident" and m.status in ("running", "waiting"):
            out.append({"kind": "incident", "title": f"Live code incident: {m.artifacts.get('incident', {}).get('function')}",
                        "at": m.started, "ref": m.id, "level": "error"})
    g = gaphunter.load()
    if g:
        out.append({"kind": "quality", "title": f"Test Gap Hunter: {g.get('killed')} new verified tests ready", "at": time.time() - 60,
                    "ref": None, "level": "info"})
    return sorted(out, key=lambda n: -n["at"])[:30]


def timeline(limit: int = 200) -> list[dict]:
    from app.intel import orchestra
    o = orchestra.get()
    ev = [{"at": m["at"], "type": m["kind"], "from": m["from"], "to": m["to"], "title": m["title"], "mission": m["mission_title"]}
          for m in list(o.feed)]
    return sorted(ev, key=lambda e: e["at"])[-limit:]


# ---------------------------------------------------------------- B8 JARVIS daily briefing
def briefing() -> dict:
    from app.intel import calendar as bizcal
    from app.intel import orchestra, risk
    from app.intel.jarvis import get as jarvis
    j = jarvis()
    o = orchestra.get()
    top_risk = risk.function_risk(j)[:3]
    ev = [e for e in bizcal.upcoming(horizon_days=14) if e["phase"] in ("live", "prep")][:3]
    done = [m for m in o.missions if m.status == "done"][:5]
    lines = ["# Good day — JARVIS briefing", "",
             f"- **Right now:** {len(o.running())} missions running, {len(done)} completed recently, {len(j.insights)} live signals.",
             "- **Calendar:** " + ("; ".join(f"{e['name']} ({e['phase']}, {e['days_until']}d)" for e in ev) or "nothing big in the next 2 weeks."),
             "- **Biggest code risk:** " + "; ".join(f"`{r['function']}` ₹{r['expected_loss_inr_per_hour']:,}/h" for r in top_risk),
             "- **Top signals:** " + ("; ".join(i["summary"] for i in j.insights[:3]) or "all nominal."), "",
             "## Completed missions"] + [f"- {m.title}" for m in done]
    return {"markdown": "\n".join(lines)}

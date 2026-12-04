"""N09 Swarm Arena (thin slice) — "what happens when 3 agents fix one repo at the same time?"

One shared repo copy holds a bundle of validated bugs at once. Three scripted agents (they apply each task's reference
fix, so skill is equal and only coordination differs) work concurrently under one of three strategies:

* free-for-all    — grab the next task; merge your edit at the end against whatever the repo looks like by then
* lock-by-file    — a task can only start when none of its files are locked by another agent
* planner+workers — a planner first groups tasks that touch the same files and gives each group to one worker

Bolt and Cy are scripted with one common agent habit — writing a note line at the top of each file they fix — which is
what makes concurrent edits to one file collide. Ada makes only the fix.

What is REAL: every merge is a true 3-way merge (`git merge-file`), so hunk collisions are genuine, and the final repo
is judged by running the department's full test suite (failing tests after a "clean" merge = semantic conflicts).
What is SIMULATED (labelled): how long each agent takes — seeded durations from task difficulty × agent speed.
"""
from __future__ import annotations

import random
import subprocess
import tempfile
from pathlib import Path

from app.config import DEPARTMENTS
from app.factory import store
from app.factory.sandbox import run_tests

AGENTS = [("Ada", 1.0), ("Bolt", 1.25), ("Cy", 0.8)]          # name, speed (simulated)
# Scripted habit, common in real coding agents: leave a note at the top of every file you touch. Two agents doing this
# to the same file at the same time produce a genuine git conflict (both insert at line 1). Ada does not.
NOTE_HABIT = {"Bolt", "Cy"}
BASE_UNITS = {"easy": 3.0, "medium": 5.0, "hard": 8.0}
STRATEGIES = ("free-for-all", "lock-by-file", "planner")


def merge3(ours: str, base: str, theirs: str, labels: tuple[str, str, str] | None = None) -> tuple[str, int]:
    """Real 3-way merge. Returns (merged text, number of conflicting hunks). `labels` name the conflict markers."""
    if ours == base:
        return theirs, 0
    if theirs == base or ours == theirs:
        return ours, 0
    with tempfile.TemporaryDirectory() as d:
        p = [Path(d) / n for n in ("ours", "base", "theirs")]
        for f, s in zip(p, (ours, base, theirs)):
            f.write_text(s, encoding="utf-8", newline="\n")
        lab = [x for name in (labels or ()) for x in ("-L", name)]
        r = subprocess.run(["git", "merge-file", "-p", *lab, *map(str, p)], capture_output=True, text=True, timeout=20, encoding="utf-8", errors="replace")
    if r.returncode < 0 or r.returncode > 127:
        raise RuntimeError("git merge-file failed")
    return r.stdout, r.returncode


def _base(department: str, path: str) -> str:
    return (DEPARTMENTS[department].root / path).read_text(encoding="utf-8")


def bundle(department: str, size: int = 6, seed: int = 42) -> tuple[list[dict], dict[str, str]]:
    """Pick `size` tasks that can coexist as bugs in one repo; return them and the combined broken files."""
    if department not in DEPARTMENTS:
        raise ValueError(f"unknown department {department}")
    pool = [t for t in store.load_all() if t["department"] == department and t["line"] in ("mutation", "excavation")
            and all(v is not None and not k.startswith("tests/") for k, v in t["starter_files"].items())]
    pool.sort(key=lambda t: t["id"])
    random.Random(f"{seed}:{department}").shuffle(pool)
    chosen, broken = [], {}
    for t in pool:
        trial = dict(broken)
        ok = True
        for f, starter in t["starter_files"].items():
            base = _base(department, f)
            merged, conflicts = merge3(trial.get(f, base), base, starter)
            if conflicts:
                ok = False
                break
            trial[f] = merged
        if ok:
            chosen.append(t)
            broken = trial
        if len(chosen) == size:
            break
    return chosen, broken


def _duration(t: dict, rng: random.Random) -> float:
    return round(BASE_UNITS.get(t["difficulty"]["bucket"], 5.0) * rng.uniform(0.8, 1.25), 2)


def simulate(department: str, tasks: list[dict], broken: dict[str, str], strategy: str, seed: int = 42) -> dict:
    if strategy not in STRATEGIES:
        raise ValueError(f"strategy must be one of {STRATEGIES}")
    rng = random.Random(f"{seed}:{department}:durations")
    work = {t["id"]: _duration(t, rng) for t in tasks}
    files = {t["id"]: sorted(t["starter_files"]) for t in tasks}
    shared = dict(broken)
    version = {f: 0 for f in shared}
    events: list[dict] = []
    stats = {"collisions": 0, "auto_merged": 0, "retries": 0, "wait": 0.0}
    agents = [{"name": n, "speed": s, "queue": [], "busy": None, "waiting_since": None} for n, s in AGENTS]
    pending = [t["id"] for t in tasks]
    by_id = {t["id"]: t for t in tasks}
    locked: dict[str, str] = {}
    now = 0.0

    if strategy == "planner":
        groups: list[set[str]] = []           # union tasks that share any file
        for tid in pending:
            hit = [g for g in groups if any(set(files[x]) & set(files[tid]) for x in g)]
            merged = {tid}.union(*hit) if hit else {tid}
            groups = [g for g in groups if g not in hit] + [merged]
        groups.sort(key=lambda g: (-sum(work[x] for x in g), sorted(g)))
        for g in groups:                        # longest-processing-time first onto the least-loaded worker
            a = min(agents, key=lambda a: (sum(work[x] for x in a["queue"]) / a["speed"], a["name"]))
            a["queue"].extend(sorted(g))
        now = 1.0
        events.append({"t": 0.0, "agent": "Planner", "kind": "plan", "detail": f"{len(groups)} file-groups → {sum(1 for a in agents if a['queue'])} workers"})
        pending = []

    def start(a, tid, factor=1.0):
        snap = {f: shared[f] for f in files[tid]}
        a["busy"] = {"task": tid, "end": round(now + work[tid] * factor / a["speed"], 2), "snap": snap,
                     "ver": {f: version[f] for f in files[tid]}}
        if a["waiting_since"] is not None:
            stats["wait"] += now - a["waiting_since"]
            a["waiting_since"] = None
        events.append({"t": now, "agent": a["name"], "kind": "start", "task": tid, "files": files[tid], "end": a["busy"]["end"]})

    guard = 0
    while guard < 500:
        guard += 1
        for a in agents:                        # hand out work to idle agents (fixed order → deterministic)
            if a["busy"]:
                continue
            tid = None
            if strategy == "planner":
                tid = a["queue"].pop(0) if a["queue"] else None
            elif strategy == "free-for-all":
                tid = pending.pop(0) if pending else None
            else:
                for cand in pending:
                    if all(locked.get(f) in (None, a["name"]) for f in files[cand]):
                        tid = cand
                        break
                if tid:
                    pending.remove(tid)
                    for f in files[tid]:
                        locked[f] = a["name"]
                elif pending and a["waiting_since"] is None:
                    a["waiting_since"] = now
                    events.append({"t": now, "agent": a["name"], "kind": "wait", "detail": "every remaining task touches a locked file"})
            if tid:
                start(a, tid)
        running = [a for a in agents if a["busy"]]
        if not running:
            break
        a = min(running, key=lambda a: (a["busy"]["end"], a["name"]))
        now = a["busy"]["end"]
        job = a["busy"]
        t = by_id[job["task"]]
        result, conflicts, touched = {}, 0, []
        for f in files[job["task"]]:
            mine, c1 = merge3(job["snap"][f], t["starter_files"][f], t["solution_files"][f])   # agent's own edit on its snapshot
            if a["name"] in NOTE_HABIT:
                mine = f"# {a['name']}: fixed {t.get('target_symbol') or 'bug'} ({job['task']})\n" + mine
            merged, c2 = merge3(shared[f], job["snap"][f], mine)                                # land it on the live repo
            conflicts += c1 + c2
            result[f] = merged
            if version[f] != job["ver"][f]:
                touched.append(f)
        if conflicts:
            stats["collisions"] += 1
            stats["retries"] += 1
            events.append({"t": now, "agent": a["name"], "kind": "collision", "task": job["task"], "files": files[job["task"]],
                           "detail": f"{conflicts} conflicting hunk(s) — edit rejected, redo on the fresh repo"})
            a["busy"] = None
            start(a, job["task"], factor=0.5)
            continue
        for f, s in result.items():
            shared[f] = s
            version[f] += 1
            if locked.get(f) == a["name"]:
                del locked[f]
        if touched:
            stats["auto_merged"] += 1
        events.append({"t": now, "agent": a["name"], "kind": "merge", "task": job["task"], "files": files[job["task"]],
                       "detail": f"merged cleanly over {len(touched)} file(s) another agent changed meanwhile" if touched else "merged"})
        a["busy"] = None

    for a in agents:                            # agents still waiting at the end waited until the last merge
        if a["waiting_since"] is not None:
            stats["wait"] += now - a["waiting_since"]
            a["waiting_since"] = None
    run = run_tests(department, shared)
    failing = sorted(set(run.failed) | set(run.errors))
    solved = [t["id"] for t in tasks if all(x in run.passed for x in t["tests"]["fail_to_pass"])]
    single = round(sum(work.values()), 2)
    makespan = round(max([e.get("end", e["t"]) for e in events if e["kind"] in ("merge", "collision")] + [now]), 2)
    return {"strategy": strategy, "makespan": makespan, "single_agent": single, "speedup": round(single / makespan, 2) if makespan else 0,
            "collisions": stats["collisions"], "auto_merged": stats["auto_merged"], "retries": stats["retries"], "wait": round(stats["wait"], 2),
            "solved": len(solved), "total": len(tasks), "semantic_conflicts": failing, "tests_passed": len(run.passed),
            "events": events, "simulated": ["durations", "agent speeds"]}


def run(department: str = "finance", size: int = 6, seed: int = 42, strategies: tuple[str, ...] = STRATEGIES) -> dict:
    tasks, broken = bundle(department, size, seed)
    if not tasks:
        raise ValueError(f"no coexisting tasks found for {department}")
    before = run_tests(department, broken)
    out = {"department": department, "seed": seed, "agents": [{"name": n, "speed": s} for n, s in AGENTS],
           "tasks": [{"id": t["id"], "title": t["title"], "files": sorted(t["starter_files"]), "difficulty": t["difficulty"]["bucket"]} for t in tasks],
           "files": sorted(broken), "failing_before": len(set(before.failed) | set(before.errors)),
           "results": [simulate(department, tasks, broken, s, seed) for s in strategies]}
    try:
        from app import bus
        best = max(out["results"], key=lambda r: (r["solved"], -len(r["semantic_conflicts"]), r["speedup"]))
        bus.emit("swarm.run", f"Swarm Arena: best strategy {best['strategy']} ×{best['speedup']} on {department}", "info",
                 seed=seed, data={r["strategy"]: r["collisions"] for r in out["results"]})
    except Exception:  # noqa: BLE001
        pass
    return out

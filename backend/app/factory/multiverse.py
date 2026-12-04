"""N11 Multiverse Replay — branch an agent's timeline at any step.

A deterministic step-by-step repair agent (same search space as the Reverter solvers) records a trajectory: at every
step it proposes one single-token edit, applies it, runs the task's tests in the sandbox and keeps the edit only if more
tests pass. The state after each step is snapshotted (the agent only ever changes the target file, so the snapshot is
that file's full text — equivalent to a tar of the sandbox, much smaller).

Fork at step k with either a HINT ("look near line N" → reorder the remaining search) or an EDITED ACTION (your own
replacement for that step's line). The new branch resumes from the exact snapshot at step k. All branches of a task form
a tree in data/multiverse/<task>.json.
"""
from __future__ import annotations

import difflib
import hashlib
import json
import time

from app.config import DATA_DIR
from app.factory import store
from app.factory.lines.mutation import CMP_SWAP, apply_edit, find_edits
from app.factory.sandbox import run_tests
from app.factory.scanner import codebase_files

DIR = DATA_DIR / "multiverse"
BUDGET = 12


def _task(task_id: str) -> dict:
    for t in store.load_all():
        if t["id"] == task_id:
            if t["line"] not in ("mutation", "excavation") or len(t["target_files"]) != 1:
                raise ValueError("Multiverse needs a single-file bug-fix task")
            return t
    raise KeyError(task_id)


def _score(task: dict, src: str) -> dict:
    target = task["target_files"][0]
    run = run_tests(task["department"], {**task["starter_files"], target: src})
    need = task["tests"]["fail_to_pass"] + task["tests"]["pass_to_pass"]
    ok = sum(t in run.passed for t in need)
    return {"passed": ok, "total": len(need), "solved": ok == len(need), "failing": [t.split("::")[-1] for t in need if t not in run.passed][:4]}


def _candidates(src: str, near: int | None = None) -> list[dict]:
    inverse = {v[0]: v[1] for v in CMP_SWAP.values()}
    out = []
    for e in find_edits(src, 1, len(src.splitlines())):
        if e.operator == "const_shift":
            try:
                v = float(e.original)
                e.replacement = repr(int(v) - 1) if e.original.lstrip("-").isdigit() else repr(round(v / 1.1, 4))
            except ValueError:
                continue
        elif e.operator == "cmp_flip":
            e.replacement = inverse.get(e.original, e.replacement)
        out.append({"line": e.line, "col": e.col, "end_col": e.end_col, "operator": e.operator, "original": e.original, "replacement": e.replacement})
    if near is None:
        out.sort(key=lambda e: (e["operator"] != "cmp_flip", e["operator"] == "const_shift", e["line"], e["col"]))
    else:
        out.sort(key=lambda e: (abs(e["line"] - near), e["operator"] != "cmp_flip", e["col"]))
    return out


def _apply(src: str, a: dict) -> str:
    from app.factory.lines.mutation import Edit
    return apply_edit(src, Edit(a["operator"], a["line"], a["col"], a["end_col"], a["replacement"], a["original"]))


def _run(task: dict, src: str, start_step: int, budget: int, near: int | None, first_action: dict | None, tried: set[str]) -> list[dict]:
    steps, cur = [], src
    base = _score(task, cur)
    queue = _candidates(cur, near)
    pending_first = first_action
    for n in range(start_step + 1, start_step + budget + 1):
        if base["solved"]:
            break
        if pending_first:
            a, pending_first = pending_first, None
        else:
            a = next((c for c in queue if json.dumps(c, sort_keys=True) not in tried), None)
            if a is None:
                break
        tried.add(json.dumps(a, sort_keys=True))
        try:
            cand = _apply(cur, a) if a.get("operator") != "manual" else a["new_source"]
        except (IndexError, KeyError):
            continue
        sc = _score(task, cand)
        kept = sc["passed"] > base["passed"]
        if kept:
            cur, base = cand, sc
            queue = _candidates(cur, near)
        steps.append({"step": n, "action": {k: v for k, v in a.items() if k != "new_source"}, "passed": sc["passed"], "total": sc["total"],
                      "kept": kept, "solved": sc["solved"] and kept, "failing": sc["failing"], "snapshot": cur, "state_passed": base["passed"],
                      "snapshot_hash": hashlib.sha256(cur.encode()).hexdigest()[:12]})
    return steps


def _load(task_id: str) -> dict | None:
    p = DIR / f"{task_id}.json"
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else None


def _save(tree: dict) -> None:
    DIR.mkdir(parents=True, exist_ok=True)
    (DIR / f"{tree['task_id']}.json").write_text(json.dumps(tree), encoding="utf-8", newline="\n")


def _branch_summary(b: dict) -> dict:
    """A reverted step leaves the file as it was, so the branch ends with the tests of the last KEPT state, not the
    last attempted edit. `state_passed` is filled in for trees recorded before it was stored per step."""
    last = b["steps"][-1] if b["steps"] else None
    state = b.get("start_passed")
    for st in b["steps"]:
        if st["kept"]:
            state = st["passed"]
        st.setdefault("state_passed", state)
    return {**{k: v for k, v in b.items() if k != "steps"}, "outcome": "solved" if last and last["solved"] else "stuck",
            "final_passed": state, "steps": b["steps"]}


def record(task_id: str, budget: int = BUDGET, reset: bool = False) -> dict:
    """Root trajectory for a task (cached unless reset)."""
    t = _task(task_id)
    tree = None if reset else _load(task_id)
    if tree:
        return view(tree)
    target = t["target_files"][0]
    src = {**codebase_files(t["department"]), **t["starter_files"]}[target]
    start = _score(t, src)
    steps = _run(t, src, 0, budget, None, None, set())
    root = {"id": "root", "parent": None, "fork_step": 0, "how": "original run", "start_passed": start["passed"], "created": int(time.time()), "steps": steps}
    sol = t["solution_files"][target]
    bug_line = next((i + 1 for i, (a, b) in enumerate(zip(src.splitlines(), sol.splitlines())) if a != b), None)
    tree = {"task_id": task_id, "title": t["title"], "target": target, "start_source": src, "total": start["total"], "budget": budget,
            "teacher_hint_line": bug_line, "branches": [root]}
    _save(tree)
    return view(tree)


def fork(task_id: str, branch_id: str, step: int, hint_line: int | None = None, action: dict | None = None, budget: int = BUDGET) -> dict:
    t = _task(task_id)
    tree = _load(task_id) or {}
    if not tree:
        raise ValueError("record the root trajectory first")
    parent = next((b for b in tree["branches"] if b["id"] == branch_id), None)
    if parent is None:
        raise KeyError(branch_id)
    if not 0 <= step <= len(parent["steps"]):
        raise ValueError(f"step must be between 0 and {len(parent['steps'])}")
    state = tree["start_source"] if step == 0 else parent["steps"][step - 1]["snapshot"]
    tried = {json.dumps(s["action"], sort_keys=True) for s in parent["steps"][:step]}
    first = None
    how = []
    if action:
        if "line" in action and "new_text" in action:     # user rewrites one line by hand
            lines = state.splitlines()
            ln = int(action["line"])
            if not 1 <= ln <= len(lines):
                raise ValueError("line out of range")
            old = lines[ln - 1]
            lines[ln - 1] = action["new_text"]
            first = {"operator": "manual", "line": ln, "original": old.strip(), "replacement": action["new_text"].strip(), "new_source": "\n".join(lines) + "\n"}
            how.append(f"edited line {ln} by hand")
        else:
            raise ValueError("action needs `line` and `new_text`")
    if hint_line:
        how.append(f"hint: look near line {hint_line}")
    steps = _run(t, state, step, budget, hint_line, first, tried)
    bid = hashlib.sha256(f"{branch_id}:{step}:{hint_line}:{json.dumps(action, sort_keys=True)}".encode()).hexdigest()[:8]
    tree["branches"] = [b for b in tree["branches"] if b["id"] != bid] + [{
        "id": bid, "parent": branch_id, "fork_step": step, "how": " + ".join(how) or "replay", "created": int(time.time()),
        "start_passed": (parent["steps"][step - 1]["passed"] if step else next(b for b in tree["branches"] if b["id"] == "root")["start_passed"]), "steps": steps}]
    _save(tree)
    try:
        from app import bus
        last = steps[-1] if steps else None
        bus.emit("multiverse.fork", f"Multiverse: fork of {task_id} at step {step} ({' + '.join(how) or 'replay'}) → {'solved' if last and last['solved'] else 'stuck'}",
                 "success" if last and last["solved"] else "info", data={"branch": bid})
    except Exception:  # noqa: BLE001
        pass
    return view(tree)


def view(tree: dict) -> dict:
    out = {k: v for k, v in tree.items() if k != "branches"}
    out["branches"] = [_branch_summary(b) for b in tree["branches"]]
    raw = {b["id"]: b for b in tree["branches"]}
    for b in out["branches"]:
        par = raw.get(b["parent"]) if b["parent"] else None
        prev = tree["start_source"] if not par or b["fork_step"] == 0 else par["steps"][b["fork_step"] - 1]["snapshot"]
        for s in b["steps"]:
            s["diff"] = "".join(difflib.unified_diff(prev.splitlines(True), s["snapshot"].splitlines(True), "before", "after", n=1))
            prev = s["snapshot"]
    return out


def candidates(limit: int = 30) -> list[dict]:
    out = []
    for t in store.load_all():
        if t["line"] == "mutation" and len(t["target_files"]) == 1:
            out.append({"id": t["id"], "title": t["title"], "department": t["department"], "recorded": (DIR / f"{t['id']}.json").exists()})
    out.sort(key=lambda x: (not x["recorded"], x["id"]))
    return out[:limit]

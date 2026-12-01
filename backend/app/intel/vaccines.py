"""N27 Regression Vaccines — every fixed incident leaves a permanent antibody test.

vaccinate(task): for a fixed single-function incident (a task whose starter is the buggy code and whose solution is the
fix), run old vs new on test-derived + fuzzed inputs in the sandbox (Behaviour Diff probe), pick a witness input where
they differ, render a pytest that asserts the FIXED behaviour, and keep it only if it passes on the fix and fails on
the bug (verified in the sandbox). The antibody stores its signature: function, mistake kind, symptom.

check(code): run all antibodies for a module against new code — names every antibody that catches it (“immune”).
immunity(module): pathogens = fresh single-token mutants of the vaccinated functions; compare how many the existing
suite kills vs. the suite + antibodies. That ring is the immunity score.
"""
from __future__ import annotations

import hashlib
import json
import time

from app.config import DATA_DIR, DEPARTMENTS
from app.factory import behaviordiff, store
from app.factory.lines.mutation import apply_edit, find_edits
from app.factory.sandbox import run_python, run_tests
from app.factory.scanner import codebase_files, scan_department

DB = DATA_DIR / "antibodies.json"


def _load() -> list[dict]:
    try:
        return json.loads(DB.read_text())
    except (OSError, ValueError):
        return []


def _save(items: list[dict]) -> None:
    DB.write_text(json.dumps(items, indent=1))


def _render(func: str, module: str, args_src: list[str], outcome: list, name: str) -> str:
    mod = module[:-3].replace("/", ".")
    call = f"{func}({', '.join(args_src)})"
    body = (f"    with pytest.raises({outcome[1]}):\n        {call}" if outcome[0] == "raise" else f"    assert {call} == {outcome[1]}")
    return (f"import pytest  # noqa: F401\nfrom datetime import date, datetime, timedelta  # noqa: F401\n\nfrom {mod} import {func}\n\n\n"
            f"def {name}():\n    \"\"\"Antibody: recorded by TaskForge after an incident was fixed.\"\"\"\n{body}\n")


def vaccinate(task_id: str, seed: int = 42) -> dict:
    t = store.load(task_id)
    if not t:
        raise KeyError(task_id)
    if t["line"] not in ("mutation", "higher-order") or len(t["target_files"]) != 1 or "." in (t.get("target_symbol") or "."):
        raise ValueError("vaccines need a fixed single-function incident (mutation task)")
    existing = next((a for a in _load() if a["task_id"] == task_id or task_id in a.get("also_from", [])), None)
    if existing:
        return existing
    dept, module, func = t["department"], t["target_files"][0], t["target_symbol"]
    files = {**codebase_files(dept), **t["starter_files"]}
    bug, fix = files[module], t["solution_files"][module]
    inputs = behaviordiff.build_inputs(dept, func, seed)
    overlay = {"_tf_old.py": bug, "_tf_new.py": fix, "_tf_inputs.json": json.dumps({"func": func, "inputs": [[repr(a) for a in x] for x in inputs]})}
    res = run_python(dept, overlay, behaviordiff.PROBE)
    if not res.get("ok"):
        raise ValueError(res.get("error", "probe failed")[:200])
    witness = next(((x, o, n) for x, (o, n) in zip(inputs, res["results"]) if o != n), None)
    if not witness:
        raise ValueError("no input separates the bug from the fix")
    args, o, n = witness
    witness_src = f"{func}({', '.join(repr(a) for a in args)})"
    same = next((a for a in _load() if a["module"] == module and a["witness"] == witness_src and a["fixed_output"] == n), None)
    if same:   # the same antibody already protects against this incident — record the extra source, don't duplicate
        items = _load()
        for a in items:
            if a["id"] == same["id"]:
                a.setdefault("also_from", [])
                if task_id not in a["also_from"]:
                    a["also_from"].append(task_id)
                same = a
        _save(items)
        return same
    aid = hashlib.sha256(f"{task_id}:{args!r}".encode()).hexdigest()[:8]
    name = f"test_antibody_{func}_{aid}"
    path = f"tests/antibodies/test_ab_{aid}.py"
    src = _render(func, module, [repr(a) for a in args], n, name)
    on_fix = run_tests(dept, {**t["starter_files"], module: fix, path: src})
    on_bug = run_tests(dept, {**t["starter_files"], path: src})
    nid = f"{path}::{name}"
    if not (nid in on_fix.passed and nid not in on_bug.passed):
        raise ValueError("antibody did not verify (must pass on the fix and fail on the bug)")
    sym = sorted(((t.get("validation") or {}).get("symptoms") or {}).values())
    ab = {"id": aid, "task_id": task_id, "department": dept, "module": module, "function": func, "path": path, "test": src, "test_id": nid,
          "witness": f"{func}({', '.join(repr(a) for a in args)})", "bug_output": o, "fixed_output": n,
          "signature": {"function": func, "kind": t["kind"], "symptom": (sym[0].splitlines()[0][:120] if sym else "")}, "created": int(time.time())}
    items = _load() + [ab]
    _save(items)
    try:
        from app import bus
        bus.emit("vaccine.antibody", f"Antibody for {func} recorded ({ab['witness']} → {n[1] if n[0] == 'ok' else 'raises ' + n[1]})", "success",
                 hashes=[aid], data={"task": task_id})
    except Exception:  # noqa: BLE001
        pass
    return ab


def _overlay(department: str, module: str | None = None) -> dict[str, str]:
    return {a["path"]: a["test"] for a in _load() if a["department"] == department and (module is None or a["module"] == module)}


def check(department: str, files: dict[str, str]) -> dict:
    """Which antibodies catch this code? (run in the sandbox)"""
    abs_ = [a for a in _load() if a["department"] == department]
    if not abs_:
        return {"caught_by": [], "antibodies": 0}
    run = run_tests(department, {**files, **_overlay(department)})
    caught = [a for a in abs_ if a["test_id"] not in run.passed]
    return {"caught_by": [{"id": a["id"], "function": a["function"], "witness": a["witness"], "from_task": a["task_id"]} for a in caught], "antibodies": len(abs_)}


def check_incident(task_id: str) -> dict:
    """Would an existing antibody have caught this incident before it shipped?"""
    t = store.load(task_id)
    if not t:
        raise KeyError(task_id)
    r = check(t["department"], t["starter_files"])
    return {"task_id": task_id, "immune": bool(r["caught_by"]), **r}


def immunity(department: str, module: str, limit: int = 24, seed: int = 42) -> dict:
    """Pathogens = fresh mutants of the vaccinated functions. Killed by existing tests vs. existing + antibodies."""
    import random
    abs_ = [a for a in _load() if a["department"] == department and a["module"] == module]
    if not abs_:
        raise ValueError("no antibodies for this module yet")
    src = (DEPARTMENTS[department].root / module).read_text()
    funcs = {f.name: f for f in scan_department(department) if f.module == module}
    edits = []
    for fname in sorted({a["function"] for a in abs_}):
        f = funcs.get(fname)
        if f:
            edits += [(fname, e) for e in find_edits(src, f.lineno + 1, f.end_lineno)]
    random.Random(f"{seed}:{module}").shuffle(edits)
    ab_ids = {a["test_id"]: a for a in abs_}
    pathogens = []
    for fname, e in edits[:limit]:
        try:
            mut = apply_edit(src, e)
        except (IndexError, ValueError):
            continue
        run = run_tests(department, {module: mut, **_overlay(department, module)})
        failed = set(run.failed) | set(run.errors)
        by_suite = any(x not in ab_ids for x in failed) or run.collection_error
        by_ab = [ab_ids[x]["id"] for x in failed if x in ab_ids]
        pathogens.append({"function": fname, "line": e.line, "mutation": f"{e.original} → {e.replacement}", "operator": e.operator,
                          "caught_by_suite": bool(by_suite), "caught_by_antibodies": by_ab})
    n = max(1, len(pathogens))
    base = sum(p["caught_by_suite"] for p in pathogens)
    total = sum(p["caught_by_suite"] or bool(p["caught_by_antibodies"]) for p in pathogens)
    return {"department": department, "module": module, "antibodies": len(abs_), "pathogens": pathogens,
            "immunity_before": round(base / n, 3), "immunity_after": round(total / n, 3), "seed": seed}


def listing() -> dict:
    items = _load()
    mods = sorted({(a["department"], a["module"]) for a in items})
    return {"antibodies": items, "modules": [{"department": d, "module": m, "count": sum(1 for a in items if a["module"] == m and a["department"] == d)} for d, m in mods]}


def candidates(limit: int = 40) -> list[dict]:
    have = {a["task_id"] for a in _load()}
    out = [{"id": t["id"], "title": t["title"], "department": t["department"], "module": t["target_files"][0], "vaccinated": t["id"] in have}
           for t in store.load_all() if t["line"] == "mutation" and t["department"] in DEPARTMENTS and len(t["target_files"]) == 1]
    out.sort(key=lambda x: (x["module"], x["id"]))
    return out[:limit]

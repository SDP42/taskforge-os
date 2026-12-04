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
        return json.loads(DB.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []


def _save(items: list[dict]) -> None:
    DB.write_text(json.dumps(items, indent=1), encoding="utf-8", newline="\n")


def _render(func: str, module: str, cases: list[tuple[list[str], list]], name: str) -> str:
    """One test: the witness assertion first, then the boundary assertions (all outputs taken from the FIXED code)."""
    mod = module[:-3].replace("/", ".")
    body = []
    for args_src, outcome in cases:
        call = f"{func}({', '.join(args_src)})"
        body.append(f"    with pytest.raises({outcome[1]}):\n        {call}" if outcome[0] == "raise" else f"    assert {call} == {outcome[1]}")
    return (f"import pytest  # noqa: F401\nfrom datetime import date, datetime, timedelta  # noqa: F401\n\nfrom {mod} import {func}\n\n\n"
            f"def {name}():\n    \"\"\"Antibody: recorded by TaskForge after an incident was fixed (witness + boundary checks).\"\"\"\n"
            + "\n".join(body) + "\n")


def _num(v) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def boundary_inputs(fix_src: str, func: str, args: tuple, limit: int = 10) -> list[tuple]:
    """Inputs just below / at / just above every number the fixed function compares against, at each numeric argument.
    Derived only from the fixed source — never from mutants — so immunity measured on fresh mutants stays held-out."""
    import ast
    fn = next((n for n in ast.walk(ast.parse(fix_src)) if isinstance(n, ast.FunctionDef) and n.name == func), None)
    if fn is None:
        return []
    tree = ast.parse(fix_src)
    named = {t.id: n.value.value for n in tree.body if isinstance(n, ast.Assign) and isinstance(n.value, ast.Constant) and _num(n.value.value)
             for t in n.targets if isinstance(t, ast.Name)}
    consts = sorted({c.value if isinstance(c, ast.Constant) else named[c.id] for n in ast.walk(fn) if isinstance(n, ast.Compare)
                     for c in [n.left, *n.comparators]
                     if (isinstance(c, ast.Constant) and _num(c.value)) or (isinstance(c, ast.Name) and c.id in named)})
    out: list[tuple] = []
    for i, a in enumerate(args):
        if not _num(a):
            continue
        for c in consts:
            vals = (c - 1, c, c + 1) if isinstance(a, int) and float(c).is_integer() else (round(c - 0.01, 4), c, round(c + 0.01, 4))
            for v in vals:
                v = int(v) if isinstance(a, int) else float(v)
                cand = args[:i] + (v,) + args[i + 1:]
                if cand != args and cand not in out:
                    out.append(cand)
    return out[:limit]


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
    cases = [([repr(a) for a in args], n)]
    probes = boundary_inputs(fix, func, tuple(args))
    if probes:   # pin the FIXED behaviour at the function's boundaries (outputs from running the fix in the sandbox)
        pr = run_python(dept, {"_tf_old.py": fix, "_tf_new.py": fix,
                               "_tf_inputs.json": json.dumps({"func": func, "inputs": [[repr(a) for a in x] for x in probes]})}, behaviordiff.PROBE)
        if pr.get("ok"):
            cases += [([repr(a) for a in x], r[1]) for x, r in zip(probes, pr["results"]) if r[1][0] == "ok" or r[1][1].isidentifier()]
    src = _render(func, module, cases, name)
    on_fix = run_tests(dept, {**t["starter_files"], module: fix, path: src})
    on_bug = run_tests(dept, {**t["starter_files"], path: src})
    nid = f"{path}::{name}"
    if not (nid in on_fix.passed and nid not in on_bug.passed):
        raise ValueError("antibody did not verify (must pass on the fix and fail on the bug)")
    sym = sorted(((t.get("validation") or {}).get("symptoms") or {}).values())
    ab = {"id": aid, "task_id": task_id, "department": dept, "module": module, "function": func, "path": path, "test": src, "test_id": nid,
          "witness": f"{func}({', '.join(repr(a) for a in args)})", "bug_output": o, "fixed_output": n, "boundary_checks": len(cases) - 1,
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
    src = (DEPARTMENTS[department].root / module).read_text(encoding="utf-8")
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
    have = {x for a in _load() for x in [a["task_id"], *a.get("also_from", [])]}
    out = [{"id": t["id"], "title": t["title"], "department": t["department"], "module": t["target_files"][0], "vaccinated": t["id"] in have}
           for t in store.load_all() if t["line"] == "mutation" and t["department"] in DEPARTMENTS and len(t["target_files"]) == 1]
    out.sort(key=lambda x: (x["module"], x["id"]))
    return out[:limit]


def auto_vaccinate(task_id: str | None, source: str = "mission") -> None:
    """Called when a mission finishes after approval: vaccinate its incident in the background (never blocks the mission)."""
    if not task_id:
        return
    import threading

    def run():
        try:
            ab = vaccinate(task_id)
            items = _load()
            for a in items:
                if a["id"] == ab["id"]:
                    a.setdefault("auto", source)
            _save(items)
        except (KeyError, ValueError):
            pass
    threading.Thread(target=run, daemon=True).start()


def vaccinate_all(log=print, limit: int = 60) -> dict:
    """Bulk: every fixed single-function incident in the store that has no antibody yet."""
    done, skipped = 0, 0
    for c in candidates(limit=10_000)[:limit]:
        if c["vaccinated"]:
            continue
        try:
            ab = vaccinate(c["id"])
            done += 1
            log(f"💉 {c['id']} → antibody {ab['id']} ({ab['witness']}, +{ab.get('boundary_checks', 0)} boundary checks)")
        except ValueError as e:
            skipped += 1
            log(f"· {c['id']}: {e}")
    return {"vaccinated": done, "skipped": skipped, "antibodies": len(_load())}

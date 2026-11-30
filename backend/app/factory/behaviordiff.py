"""N02 Behaviour Diff Lens — what did this change actually DO?

Runs the OLD and NEW version of a function side by side on test-derived + seeded fuzz inputs, inside the sandbox
(never in the API process), and reports only the inputs whose output changed, grouped into human-readable clusters.
"""
from __future__ import annotations

import json
import random

from app.config import DEPARTMENTS
from app.factory.gaphunter import _variants, harvest_args
from app.factory.sandbox import run_python

PROBE = r'''
import importlib.util, json, os, sys, datetime
sys.path.insert(0, os.getcwd())
def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path); m = importlib.util.module_from_spec(spec)
    sys.modules[name] = m; spec.loader.exec_module(m); return m
cfg = json.load(open("_tf_inputs.json"))
old = getattr(load("_tf_old", "_tf_old.py"), cfg["func"]); new = getattr(load("_tf_new", "_tf_new.py"), cfg["func"])
EVAL = {"date": datetime.date, "datetime": datetime.datetime, "timedelta": datetime.timedelta}
def call(fn, args):
    try:
        return ["ok", repr(fn(*[eval(a, EVAL) for a in args]))]
    except Exception as e:
        return ["raise", type(e).__name__]
out = [[call(old, a), call(new, a)] for a in cfg["inputs"]]
print(json.dumps({"results": out}))
'''


def _num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def build_inputs(department: str, func: str, seed: int = 42, limit: int = 160) -> list[tuple]:
    """Deterministic input set: real call arguments from the tests, their boundary variants, and seeded numeric sweeps."""
    seeds = harvest_args(department, func)
    rng = random.Random(f"{seed}:{department}:{func}")
    pool: list[tuple] = []
    for args in seeds:
        pool.append(args)
        for i, a in enumerate(args):
            for v in _variants(a):
                pool.append(args[:i] + (v,) + args[i + 1:])
            if _num(a):   # seeded sweep around each numeric argument
                for _ in range(6):
                    scale = rng.choice([0.5, 0.9, 0.99, 1.01, 1.1, 2])
                    v = type(a)(round(a * scale, 2)) if isinstance(a, float) else int(a * scale)
                    pool.append(args[:i] + (v,) + args[i + 1:])
    seen, uniq = set(), []
    for p in pool:
        k = repr(p)
        if k not in seen:
            seen.add(k); uniq.append(p)
    return uniq[:limit]


def _cluster(inputs: list[tuple], changed: list[int]) -> list[dict]:
    """Group changed inputs by which argument they vary in and its numeric band; describe each group in plain words."""
    groups: dict[str, list[int]] = {}
    for i in changed:
        args = inputs[i]
        nums = [(k, a) for k, a in enumerate(args) if _num(a)]
        if nums:
            k, v = nums[0]
            band = "≤ 0" if v <= 0 else "< 10" if v < 10 else "< 100" if v < 100 else "< 1,000" if v < 1000 else "≥ 1,000"
            key = f"arg{k + 1} {band}"
        else:
            key = "non-numeric inputs"
        groups.setdefault(key, []).append(i)
    return [{"label": f"behaviour differs when {k}", "count": len(v), "examples": v[:4]} for k, v in sorted(groups.items(), key=lambda kv: -len(kv[1]))]


def diff(department: str, module: str, func: str, old_source: str, new_source: str, seed: int = 42) -> dict:
    if department not in DEPARTMENTS:
        raise ValueError(f"unknown department {department}")
    if "." in func:
        raise ValueError("methods are not supported yet; pass a top-level function")
    inputs = build_inputs(department, func, seed)
    if not inputs:
        return {"function": func, "inputs": 0, "changed": [], "clusters": [], "note": "no call sites found in tests"}
    overlay = {"_tf_old.py": old_source, "_tf_new.py": new_source,
               "_tf_inputs.json": json.dumps({"func": func, "inputs": [[repr(a) for a in args] for args in inputs]})}
    res = run_python(department, overlay, PROBE)
    if not res.get("ok"):
        return {"function": func, "inputs": len(inputs), "error": res.get("error", "probe failed"), "changed": [], "clusters": []}
    rows = []
    for i, (args, (o, n)) in enumerate(zip(inputs, res["results"])):
        nums = [a for a in args if _num(a)]
        rows.append({"i": i, "args": repr(args), "old": o, "new": n, "changed": o != n,
                     "x": float(nums[0]) if nums else float(i), "y": float(nums[1]) if len(nums) > 1 else 0.0})
    changed = [r["i"] for r in rows if r["changed"]]
    return {"function": func, "module": module, "seed": seed, "inputs": len(rows), "changed_count": len(changed),
            "changed_ratio": round(len(changed) / len(rows), 3), "points": rows, "clusters": _cluster(inputs, changed),
            "changed": [rows[i] for i in changed][:40]}

"""N06 Production Shadow — tests pass, but would real traffic break?

Replays a traffic log through the OLD and NEW implementation of a function side by side (inside the sandbox) and
diffs every response. Traffic is either user-supplied (JSONL of argument lists) or generated: a seeded synthetic log
whose daily volume and basket size follow the digital twin's business calendar (Diwali, Black Friday … spike days).

Real: every response comes from executing both versions. Simulated (labelled): the traffic itself, when generated.
"""
from __future__ import annotations

import ast
import json
import math
import random
from datetime import date, timedelta

from app.config import DEPARTMENTS
from app.factory import behaviordiff, trustcourt
from app.factory.sandbox import run_python
from app.intel.calendar import active_multipliers

HOURLY = [1, 1, 1, 1, 1, 2, 3, 5, 7, 8, 9, 9, 10, 10, 9, 9, 9, 10, 11, 12, 12, 10, 6, 3]   # diurnal shape
MAX_REQUESTS = 900


def _num(v) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def generate(department: str, function: str, start: date, days: int = 7, per_day: int = 60, seed: int = 42) -> list[dict]:
    pool = behaviordiff.build_inputs(department, function, seed)
    pool = [p for p in pool if any(_num(a) for a in p)] or pool
    if not pool:
        raise ValueError(f"no input shapes known for {function}")
    rng = random.Random(f"{seed}:{department}:{function}:{start}")
    reqs = []
    for d in range(days):
        day = start + timedelta(days=d)
        mult, names = active_multipliers(day)
        orders, revenue = mult.get("orders_per_hour", 1.0), mult.get("revenue_per_hour", 1.0)
        basket = revenue / orders if orders else 1.0
        n = int(per_day * orders)
        for _ in range(n):
            tpl = rng.choice(pool)
            args, first = [], True
            for a in tpl:
                if _num(a) and a > 0:
                    f = math.exp(rng.gauss(0, 0.45)) * (basket if first else 1.0)
                    v = a * f
                    if isinstance(a, int):
                        args.append(max(1, round(v)))
                    else:                          # real prices cluster at round numbers and .99 endings
                        u = rng.random()
                        args.append(float(round(v)) if u < 0.35 else math.floor(v) + 0.99 if u < 0.55 else round(v, 2))
                    first = False
                else:
                    args.append(a)
            hour = rng.choices(range(24), weights=HOURLY)[0]
            reqs.append({"day": day.isoformat(), "hour": hour, "event": ", ".join(names), "args": args})
    reqs.sort(key=lambda r: (r["day"], r["hour"]))
    return reqs[:MAX_REQUESTS]


def replay(department: str, module: str, new_source: str, old_source: str | None = None, function: str | None = None,
           traffic: list[dict] | None = None, start: date | None = None, days: int = 7, per_day: int = 60, seed: int = 42) -> dict:
    if department not in DEPARTMENTS:
        raise ValueError(f"unknown department {department}")
    if old_source is None:
        old_source = (DEPARTMENTS[department].root / module).read_text(encoding="utf-8")
    if function is None:
        changed = [f for f in trustcourt.changed_functions(old_source, new_source) if not f["new"]]
        if not changed:
            raise ValueError("no changed existing function to shadow")
        function = changed[0]["name"]
    simulated = traffic is None
    if traffic is None:
        traffic = generate(department, function, start or date(2026, 11, 24), days, per_day, seed)
    else:
        traffic = [{"day": t.get("day", ""), "hour": int(t.get("hour", 0)), "event": t.get("event", ""),
                    "args": [ast.literal_eval(a) if isinstance(a, str) else a for a in t["args"]]} for t in traffic[:MAX_REQUESTS]]
    overlay = {"_tf_old.py": old_source, "_tf_new.py": new_source,
               "_tf_inputs.json": json.dumps({"func": function, "inputs": [[repr(a) for a in r["args"]] for r in traffic]})}
    res = run_python(department, overlay, behaviordiff.PROBE, timeout=120)
    if not res.get("ok"):
        raise ValueError(res.get("error", "replay failed"))
    out, days_sum = [], {}
    inr_delta = 0.0
    for i, (r, (o, n)) in enumerate(zip(traffic, res["results"])):
        diff = o != n
        delta = None
        if diff and o[0] == n[0] == "ok":
            try:
                a, b = ast.literal_eval(o[1]), ast.literal_eval(n[1])
                if _num(a) and _num(b):
                    delta = round(b - a, 2)
                    inr_delta += delta
            except (ValueError, SyntaxError):
                pass
        out.append({"i": i, **r, "args": repr(tuple(r["args"])), "old": o, "new": n, "diff": diff, "delta": delta})
        d = days_sum.setdefault(r["day"], {"day": r["day"], "event": r["event"], "requests": 0, "diffs": 0})
        d["requests"] += 1
        d["diffs"] += diff
    n_diff = sum(x["diff"] for x in out)
    crashes = sum(1 for x in out if x["diff"] and x["new"][0] == "raise" and x["old"][0] == "ok")
    festival_diffs = sum(1 for x in out if x["diff"] and x["event"])
    risk = min(1.0, (n_diff / max(1, len(out))) * 4 + crashes / max(1, len(out)) * 10 + (0.15 if festival_diffs else 0))
    result = {"department": department, "module": module, "function": function, "seed": seed, "simulated_traffic": simulated,
              "requests": len(out), "diffs": n_diff, "crashes": crashes, "festival_diffs": festival_diffs,
              "value_delta": round(inr_delta, 2), "risk": round(risk, 3),
              "level": "high" if risk >= 0.5 else "medium" if risk >= 0.15 else "low", "days": list(days_sum.values()), "log": out}
    try:
        from app import bus
        bus.emit("shadow.replay", f"Production Shadow: {n_diff}/{len(out)} responses differ in {function}", "warn" if n_diff else "success",
                 seed=seed, data={"risk": result["risk"]})
    except Exception:  # noqa: BLE001
        pass
    return result

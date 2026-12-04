"""Revenue-at-risk: put a rupee value on every function and every coding task.

impact ₹/h   = department exposure (live KPIs) × function criticality share × live calendar multiplier
expected ₹/h = impact × slip probability (1 − mutation score, floored at 2%) — the chance a bug escapes the tests
This turns an AI benchmark into a business-weighted one: failing a task on `shipping_cost` during Black Friday
costs more than failing one on `room booking` on a quiet Tuesday.
"""
from __future__ import annotations

import numpy as np

from app.config import DEPARTMENTS
from app.factory import mutscore
from app.factory.scanner import scan_department, test_references
from app.intel import calendar as bizcal

DEPT_KPIS = {"sales": ["orders_per_hour", "revenue_per_hour", "conversion_rate_pct"], "finance": ["cash_in_per_hour"],
             "marketing": ["ad_spend_per_hour", "ad_ctr_pct"], "support": ["tickets_per_hour"], "operations": ["stockouts", "late_deliveries_pct"],
             "hr": ["overtime_hours"], "engineering": ["api_error_rate_pct"], "security": ["failed_logins"],
             "success": ["churn_risk_accounts"], "facilities": ["energy_kwh"]}


def exposure(j) -> dict[str, float]:
    k = {m: float(np.mean(list(v)[-6:])) for m, v in j.metrics.items()}
    rev, aov = k["revenue_per_hour"], k["avg_order_value"]
    return {"sales": rev, "finance": k["cash_in_per_hour"], "marketing": k["ad_spend_per_hour"] * 3.2,
            "support": k["tickets_per_hour"] * 120 + k["churn_risk_accounts"] * 300, "operations": k["stockouts"] * aov * 4,
            "hr": k["overtime_hours"] * 450, "legal": 15000.0, "engineering": rev * 0.35, "data": 6000.0, "procurement": 9000.0,
            "security": rev * 0.2, "success": k["churn_risk_accounts"] * 2500, "product": 7000.0, "facilities": k["energy_kwh"] * 9}


def calendar_multiplier(department: str) -> tuple[float, list[str]]:
    mult, names = bizcal.active_multipliers()
    kp = DEPT_KPIS.get(department, [])
    factors = [mult[m] for m in kp if m in mult]
    return (round(max(factors), 2) if factors else 1.0), names if factors else []


def function_risk(j) -> list[dict]:
    exp = exposure(j)
    matrix = mutscore.load().get("functions", {})
    out = []
    for dept in DEPARTMENTS:
        funcs = scan_department(dept)
        refs = test_references(dept)
        callers = {f.name.split(".")[-1]: 0 for f in funcs}
        for f in funcs:
            for c in f.calls:
                if c in callers:
                    callers[c] += 1
        raw = {f.name: (1 + len(refs.get(f.name.split(".")[-1], []))) * (1 + callers.get(f.name.split(".")[-1], 0)) * (1 + f.complexity / 5)
               for f in funcs}
        total = sum(raw.values()) or 1
        cal, events = calendar_multiplier(dept)
        short = {f.name: f.name.split(".")[-1] for f in funcs}
        calls = {f.name: sorted({g.name for g in funcs if g is not f and short[g.name] in f.calls}) for f in funcs}
        for f in funcs:
            m = matrix.get(f"{dept}:{f.name}", {})
            score = m.get("score", 1.0)
            impact = exp.get(dept, 5000.0) * raw[f.name] / total * cal
            slip = max(1 - score, 0.02)
            out.append({"department": dept, "function": f.name, "module": f.module, "complexity": f.complexity, "loc": f.loc,
                        "mutation_score": score, "survivors": len(m.get("survivors", [])), "guards": len(m.get("guards", [])),
                        "impact_inr_per_hour": round(impact), "slip_probability": round(slip, 3),
                        "expected_loss_inr_per_hour": round(impact * slip), "calendar_multiplier": cal, "events": events,
                        "calls": calls[f.name], "called_by": sorted(k for k, v in calls.items() if f.name in v)})
    return sorted(out, key=lambda r: -r["expected_loss_inr_per_hour"])


def link_task(t: dict, fn_keys: set[str], mod_keys: set[str]) -> tuple[str, str]:
    """Where a coding task attaches in the codebase: its function, else the module its files touch, else its department.

    Returns (level, key) with key `dept:function`, `dept:module` or `dept`. Line-level tasks (data pipelines, Rosetta
    rewrites, multi-bug hunts) name a behaviour, not a symbol, so they attach through the file they edit.
    """
    d = t["department"]
    if f"{d}:{t.get('target_symbol')}" in fn_keys:
        return "function", f"{d}:{t['target_symbol']}"
    for f in t.get("target_files") or []:
        if f"{d}:{f}" in mod_keys:
            return "module", f"{d}:{f}"
    return "department", d


def with_tasks(rows: list[dict], tasks: list[dict]) -> list[dict]:
    """Annotate function-risk rows with the coding tasks that target them, directly or through their module."""
    fn_keys = {f"{r['department']}:{r['function']}" for r in rows}
    mod_keys = {f"{r['department']}:{r['module']}" for r in rows}
    direct: dict[str, list[str]] = {}
    by_mod: dict[str, list[str]] = {}
    for t in tasks:
        lvl, key = link_task(t, fn_keys, mod_keys)
        (direct if lvl == "function" else by_mod if lvl == "module" else {}).setdefault(key, []).append(t["id"])
    for r in rows:
        r["task_ids"] = direct.get(f"{r['department']}:{r['function']}", [])
        r["module_task_ids"] = by_mod.get(f"{r['department']}:{r['module']}", [])
    return rows


def task_weights(j, tasks: list[dict]) -> dict[str, dict]:
    rows = function_risk(j)
    fr = {f"{r['department']}:{r['function']}": r for r in rows}
    mods: dict[str, dict] = {}
    for r in rows:                                    # a file-level task is as risky as the riskiest function it can touch
        k = f"{r['department']}:{r['module']}"
        if k not in mods or r["expected_loss_inr_per_hour"] > mods[k]["expected_loss_inr_per_hour"]:
            mods[k] = r
    out = {}
    for t in tasks:
        lvl, key = link_task(t, set(fr), set(mods))
        r = fr.get(key) if lvl == "function" else mods.get(key) if lvl == "module" else None
        out[t["id"]] = {"impact_inr_per_hour": r["impact_inr_per_hour"] if r else 0,
                        "expected_loss_inr_per_hour": r["expected_loss_inr_per_hour"] if r else 0, "linked_via": lvl}
    return out

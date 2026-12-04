"""ROI (docs/16 §8.3): computed from this install's real ledgers where they exist, plus the user's own inputs.
Every output carries its formula; every input says whether it was *measured* (read from a ledger, with the source) or
*assumed* (typed by the user or a stated default). Nothing here is a marketing number."""
from __future__ import annotations

import json
import threading
import time

from app.config import DATA_DIR

USD_INR = 84.0      # assumption, stated in the response


def _verdicts() -> tuple[int, int]:
    n = rej = 0
    try:
        for line in (DATA_DIR / "bus.jsonl").read_text(encoding="utf-8").splitlines():
            e = json.loads(line)
            if e.get("type") == "trust.verdict":
                n += 1; rej += "REJECT" in e.get("title", "")
    except (OSError, ValueError):
        pass
    return n, rej


_CATCH: dict = {"at": 0.0, "value": None}
_CATCH_LOCK = threading.Lock()
_CATCH_TTL = 900.0   # the immunity run is deterministic (seed 42) and takes ~15 s, so one result serves every slider change


def _catch_rate(call, Call) -> float | None:
    with _CATCH_LOCK:
        if _CATCH["at"] and time.monotonic() - _CATCH["at"] < _CATCH_TTL:
            return _CATCH["value"]
        s, imm = call(Call(method="GET", path="/api/vaccines/immunity?department=sales&module=storefront/pricing.py"))
        _CATCH.update(at=time.monotonic(), value=imm.get("immunity_after") if s == 200 else None)
        return _CATCH["value"]


def measured() -> dict:
    from app.story.conductor import Call, call
    out: dict = {}
    n, rej = _verdicts()
    out["verdicts"] = {"value": n, "source": "Evidence Bus · trust.verdict events"}
    out["block_rate"] = {"value": round(rej / n, 3) if n else None, "source": f"{rej}/{n} Trust Court verdicts were REJECT"}
    out["catch_rate"] = {"value": _catch_rate(call, Call), "source": "Regression Vaccines · share of seeded pathogens caught (storefront/pricing.py)"}
    s, plan = call(Call(method="GET", path="/api/router/plan"))
    if s == 200:
        good = [p for p in plan["policies"] if p["quality"] >= 0.9] or plan["policies"]
        best = min(good, key=lambda p: p["cost_per_task"])
        out["human_cost_per_task"] = {"value": plan["baseline"]["cost_per_task"], "source": f"Cost Router baseline (prices.json, {plan['currency']})"}
        out["agent_cost_per_task"] = {"value": best["cost_per_task"], "source": f"Cost Router cheapest policy with quality ≥ 0.9 ({'→'.join(best['tiers'])}, quality {best['quality']})"}
        out["agent_cost_per_fix"] = {"value": round(best["cost_per_task"] / best["quality"], 2) if best["quality"] else None, "source": "cost per task ÷ solve rate on the Arena ledger"}
    return out


def compute(engineers: int = 20, prs_per_week: int = 60, review_minutes: float = 25, review_share_saved: float = 0.3, hourly_cost_inr: float = 1500,
            incidents_per_month: float = 4, incident_cost_inr: float = 250_000, agent_tasks_per_month: int = 200, currency: str = "INR",
            vaccine_coverage: float = 0.25) -> dict:
    m = measured()
    catch = m["catch_rate"]["value"] if m.get("catch_rate", {}).get("value") is not None else 0.5
    hc = m.get("human_cost_per_task", {}).get("value") or 0; ac = m.get("agent_cost_per_task", {}).get("value") or 0
    inputs = [
        {"name": "engineers", "value": engineers, "source": "assumed", "note": "your team size"},
        {"name": "prs_per_week", "value": prs_per_week, "source": "assumed"},
        {"name": "review_minutes", "value": review_minutes, "source": "assumed", "note": "minutes a reviewer spends per PR"},
        {"name": "review_share_saved", "value": review_share_saved, "source": "assumed", "note": "share of review time replaced by the Trust Court case file"},
        {"name": "hourly_cost_inr", "value": hourly_cost_inr, "source": "assumed"},
        {"name": "incidents_per_month", "value": incidents_per_month, "source": "assumed", "note": "regressions that reach production today"},
        {"name": "incident_cost_inr", "value": incident_cost_inr, "source": "assumed"},
        {"name": "agent_tasks_per_month", "value": agent_tasks_per_month, "source": "assumed"},
        {"name": "vaccine_coverage", "value": vaccine_coverage, "source": "assumed",
         "note": "share of production regressions that land in code a Regression Vaccine covers; catch_rate is measured on seeded bugs only"},
        {"name": "catch_rate", "value": catch, "source": "measured" if m.get("catch_rate", {}).get("value") is not None else "assumed", "note": m.get("catch_rate", {}).get("source", "default 0.5")},
        {"name": "block_rate", "value": m["block_rate"]["value"], "source": "measured" if m["block_rate"]["value"] is not None else "assumed", "note": m["block_rate"]["source"]},
        {"name": "human_cost_per_task", "value": hc, "source": "measured" if hc else "assumed", "note": m.get("human_cost_per_task", {}).get("source", "")},
        {"name": "agent_cost_per_task", "value": ac, "source": "measured" if "agent_cost_per_task" in m else "assumed", "note": m.get("agent_cost_per_task", {}).get("source", "")},
    ]
    review_h = prs_per_week * 52 / 12 * review_minutes / 60 * review_share_saved
    review_v = review_h * hourly_cost_inr
    inc_avoided = incidents_per_month * vaccine_coverage * catch
    inc_v = inc_avoided * incident_cost_inr
    route_v = agent_tasks_per_month * max(hc - ac, 0)
    total = review_v + inc_v + route_v
    k = 1 / USD_INR if currency.upper() == "USD" else 1.0
    cur = "USD" if currency.upper() == "USD" else "INR"
    outputs = [
        {"name": "Review hours saved / month", "value": round(review_h, 1), "unit": "h", "formula": "prs_per_week × 52/12 × review_minutes/60 × review_share_saved"},
        {"name": "Review value / month", "value": round(review_v * k), "unit": cur, "formula": "review hours saved × hourly_cost_inr"},
        {"name": "Incidents avoided / month", "value": round(inc_avoided, 2), "unit": "incidents", "formula": "incidents_per_month × vaccine_coverage × catch_rate (Regression Vaccines)"},
        {"name": "Incident value / month", "value": round(inc_v * k), "unit": cur, "formula": "incidents avoided × incident_cost_inr"},
        {"name": "Agent routing savings / month", "value": round(route_v * k), "unit": cur, "formula": "agent_tasks_per_month × (human_cost_per_task − agent_cost_per_task) (Cost Router)"},
        {"name": "Total value / month", "value": round(total * k), "unit": cur, "formula": "review value + incident value + routing savings"},
        {"name": "Total value / engineer / month", "value": round(total * k / max(engineers, 1)), "unit": cur, "formula": "total ÷ engineers"},
    ]
    return {"currency": cur, "fx": {"usd_inr": USD_INR, "source": "assumed"} if cur == "USD" else None, "inputs": inputs, "outputs": outputs, "measured": m,
            "honesty": "Measured inputs come from this install's ledgers; assumed inputs are yours. Change them and the result changes."}


def markdown(r: dict) -> str:
    L = ["# TaskForge ROI one-pager", "", r["honesty"], "", "## Result", "", "| Output | Value | Formula |", "|---|---|---|"]
    L += [f"| {o['name']} | {o['value']:,} {o['unit']} | {o['formula']} |" for o in r["outputs"]]
    L += ["", "## Inputs", "", "| Input | Value | Source | Note |", "|---|---|---|---|"]
    L += [f"| {i['name']} | {i['value']} | {i['source']} | {i.get('note', '')} |" for i in r["inputs"]]
    return "\n".join(L)

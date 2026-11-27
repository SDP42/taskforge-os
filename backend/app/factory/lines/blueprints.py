"""L3 · Feature Blueprints — parametric, department-specific new-feature recipes.

Each blueprint samples parameters from a seeded RNG, renders a reference module, and renders a pytest file
whose expected values are computed by executing the reference against boundary-focused inputs.
"""
from __future__ import annotations

import random
from dataclasses import dataclass
from typing import Callable

from app.config import DEPARTMENTS
from app.factory.candidate import Candidate


@dataclass
class Rendered:
    module: str
    func: str
    code: str
    cases: list[tuple]            # positional args per case
    raises: list[tuple]           # args that must raise ValueError
    requirements: list[str]       # acceptance criteria bullet points
    story: str
    skills: list[str]


def _discount_codes(rng: random.Random, **ov) -> Rendered:
    kind = ov.get("kind") or rng.choice(["percent", "fixed"])
    value = ov.get("value") or (rng.choice([10, 15, 20, 25]) if kind == "percent" else rng.choice([5, 10, 15, 25]))
    min_order = ov.get("min_order", rng.choice([0, 30, 50, 75, 100]))
    code = ov.get("code") or rng.choice(["WELCOME", "FESTIVE", "SAVEBIG", "FLASH", "LOYAL"]) + str(value)
    expiry = ov.get("expiry") or rng.choice(["2026-12-31", "2027-01-15", "2026-11-30"])
    body = (f"    discount = subtotal * {value} / 100\n" if kind == "percent"
            else f"    discount = min({value}.0, subtotal)\n")
    src = f'''"""Discount code support."""
from __future__ import annotations

from datetime import date

CODE = "{code}"
EXPIRES = date.fromisoformat("{expiry}")
MIN_ORDER = {min_order}.0


def apply_discount(subtotal: float, code: str, today: str) -> float:
    """Return the payable amount after applying `code` (case-insensitive) on ISO date `today`."""
    if subtotal < 0:
        raise ValueError("subtotal must be non-negative")
    if code.strip().upper() != CODE:
        return round(subtotal, 2)
    if date.fromisoformat(today) > EXPIRES or subtotal < MIN_ORDER:
        return round(subtotal, 2)
{body}    return round(subtotal - discount, 2)
'''
    exp = expiry
    cases = [(120.0, code, "2026-11-01"), (120.0, code.lower(), "2026-11-01"), (float(min_order), code, "2026-11-01"),
             (max(min_order - 0.01, 0.0), code, "2026-11-01"), (120.0, code, exp), (120.0, code, "2027-02-01"),
             (120.0, "BOGUS", "2026-11-01"), (3.0, code, "2026-11-01"), (80.0, f" {code} ", "2026-11-01")]
    req = [f"Code `{code}` gives {'%d%% off' % value if kind == 'percent' else 'a flat %d off' % value}",
           "Codes are matched case-insensitively and ignore surrounding whitespace",
           f"Orders below {min_order} are not eligible", f"The code is valid up to and including {expiry}",
           "Unknown codes leave the amount unchanged", "A fixed discount can never make the total negative",
           "Negative subtotals raise `ValueError`", "Results are rounded to 2 decimals"]
    return Rendered("storefront/discounts.py", "apply_discount", src, cases, [(-1.0, code, "2026-11-01")], req,
                    "As a shopper I want to enter a promo code at checkout so that I pay less during campaigns.",
                    ["validation", "date-time", "string-processing", "boundary-conditions"])


def _bulk_tiers(rng: random.Random) -> Rendered:
    b1 = rng.choice([5, 10, 20]); b2 = b1 * rng.choice([3, 5]); r1 = rng.choice([3, 5, 8]); r2 = r1 + rng.choice([4, 7])
    src = f'''"""Tiered bulk pricing."""
from __future__ import annotations

TIERS = [({b2}, {r2}), ({b1}, {r1})]


def tiered_line_total(unit_price: float, quantity: int) -> float:
    """Line total with the highest qualifying tier discount (percent), rounded to 2 decimals."""
    if quantity < 0 or unit_price < 0:
        raise ValueError("negative input")
    rate = 0
    for breakpoint, percent in TIERS:
        if quantity >= breakpoint:
            rate = percent
            break
    return round(unit_price * quantity * (100 - rate) / 100, 2)
'''
    cases = [(10.0, b1 - 1), (10.0, b1), (10.0, b2 - 1), (10.0, b2), (4.99, b2 * 2), (10.0, 0)]
    req = [f"{b1}+ units get {r1}% off the line", f"{b2}+ units get {r2}% off the line", "Only the best tier applies",
           "Negative quantity or price raises `ValueError`", "Totals are rounded to 2 decimals"]
    return Rendered("storefront/tiers.py", "tiered_line_total", src, cases, [(10.0, -1), (-1.0, 3)], req,
                    "As a wholesale buyer I want automatic volume discounts so that large orders are cheaper.",
                    ["boundary-conditions", "arithmetic", "iteration"])


def _utm_validator(rng: random.Random) -> Rendered:
    required = sorted(rng.sample(["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"], rng.choice([2, 3, 4])))
    src = f'''"""UTM link validation."""
from __future__ import annotations

from urllib.parse import parse_qs, urlparse

REQUIRED = {required!r}


def missing_utm_params(url: str) -> list[str]:
    """Required UTM params that are absent or empty in `url`, sorted. Param names are case-insensitive."""
    if not url.startswith(("http://", "https://")):
        raise ValueError("url must be http(s)")
    query = parse_qs(urlparse(url).query, keep_blank_values=True)
    present = {{k.lower() for k, v in query.items() if any(x.strip() for x in v)}}
    return [p for p in REQUIRED if p not in present]
'''
    full = "&".join(f"{p}=x" for p in required)
    cases = [(f"https://a.io/?{full}",), ("https://a.io/",), (f"https://a.io/?{required[0].upper()}=x",),
             (f"https://a.io/?{required[0]}=&{required[-1]}=y",), ("http://a.io/p?utm_source=g&ref=1",)]
    req = [f"Required parameters: {', '.join('`%s`' % r for r in required)}", "Return the missing ones sorted",
           "Parameter names are case-insensitive", "Blank values count as missing", "Non-http(s) URLs raise `ValueError`"]
    return Rendered("campaigns/utm_check.py", "missing_utm_params", src, cases, [("ftp://a.io",)], req,
                    "As a growth marketer I want broken campaign links flagged before launch.",
                    ["string-processing", "validation", "data-structures"])


def _pacing_alert(rng: random.Random) -> Rendered:
    threshold = rng.choice([110, 120, 125, 150]); window = rng.choice([1, 2, 3])
    src = f'''"""Daily budget pacing alerts."""
from __future__ import annotations

THRESHOLD_PERCENT = {threshold}
WINDOW = {window}


def overspend_days(daily_spend: list[float], monthly_budget: float, days_in_month: int = 30) -> list[int]:
    """0-based day indexes where the trailing {window}-day average spend exceeds {threshold}% of the daily budget."""
    if monthly_budget <= 0 or days_in_month <= 0:
        raise ValueError("budget and days must be positive")
    daily_budget = monthly_budget / days_in_month
    alerts = []
    for i in range(len(daily_spend)):
        window = daily_spend[max(0, i - WINDOW + 1): i + 1]
        if sum(window) / len(window) > daily_budget * THRESHOLD_PERCENT / 100:
            alerts.append(i)
    return alerts
'''
    cases = [([100.0] * 5, 3000.0), ([100.0, 200.0, 50.0, 400.0, 100.0], 3000.0),
             ([float(threshold)] * 3, 3000.0), ([], 3000.0), ([90.0, 160.0, 160.0, 10.0], 3000.0)]
    req = [f"Alert when the trailing {window}-day average exceeds {threshold}% of the daily budget",
           "Daily budget = monthly budget / days in month", "Early days use the days available so far",
           "Exactly at the threshold is **not** an alert", "Non-positive budget raises `ValueError`"]
    return Rendered("campaigns/pacing_alerts.py", "overspend_days", src, cases, [([1.0], 0.0)], req,
                    "As a media buyer I want an alert when we are burning budget too fast.",
                    ["statistics", "iteration", "boundary-conditions"])


def _overtime_policy(rng: random.Random) -> Rendered:
    limit = rng.choice([8, 9, 10]); mult = rng.choice([1.5, 1.75, 2.0]); double_after = limit + rng.choice([2, 3, 4])
    src = f'''"""Daily shift overtime policy."""
from __future__ import annotations


def shift_pay(hourly_rate: float, hours: float) -> float:
    """Pay for one shift: regular up to {limit}h, {mult}x up to {double_after}h, 2.5x beyond. 2 decimals."""
    if hours < 0 or hours > 24:
        raise ValueError("hours must be within 0..24")
    regular = min(hours, {limit})
    overtime = max(min(hours, {double_after}) - {limit}, 0)
    premium = max(hours - {double_after}, 0)
    return round(hourly_rate * (regular + overtime * {mult} + premium * 2.5), 2)
'''
    cases = [(20.0, limit - 1), (20.0, limit), (20.0, limit + 1), (20.0, double_after), (20.0, double_after + 1.5), (15.5, 0)]
    req = [f"First {limit} hours paid at the base rate", f"Hours {limit}–{double_after} paid at {mult}x",
           f"Hours beyond {double_after} paid at 2.5x", "Hours outside 0–24 raise `ValueError`", "Round to 2 decimals"]
    return Rendered("people/shift_pay.py", "shift_pay", src, cases, [(20.0, -1), (20.0, 25)], req,
                    "As a payroll officer I want shift pay computed per the new union agreement.",
                    ["arithmetic", "boundary-conditions"])


def _leave_carryover(rng: random.Random) -> Rendered:
    cap = rng.choice([5, 8, 10, 15]); forfeit_pct = rng.choice([0, 50])
    src = f'''"""Year-end leave carry-over."""
from __future__ import annotations


def carry_over(unused_days: int, tenure_years: int) -> int:
    """Days carried into next year: up to {cap} (+1 per 5 full years of tenure); {forfeit_pct}% of the excess is paid out
    instead and is not carried."""
    if unused_days < 0 or tenure_years < 0:
        raise ValueError("negative input")
    cap = {cap} + tenure_years // 5
    return min(unused_days, cap)


def payout_days(unused_days: int, tenure_years: int) -> float:
    """Days paid out: {forfeit_pct}% of the days above the carry-over cap."""
    excess = unused_days - carry_over(unused_days, tenure_years)
    return round(excess * {forfeit_pct} / 100, 1)
'''
    cases = [(0, 0), (cap, 0), (cap + 3, 0), (cap + 3, 5), (cap + 10, 12)]
    req = [f"Carry over at most {cap} days", "The cap grows by 1 day per 5 full years of tenure",
           f"{forfeit_pct}% of the excess above the cap is paid out", "Negative inputs raise `ValueError`"]
    return Rendered("people/carryover.py", "carry_over", src, cases, [(-1, 0)], req,
                    "As an employee I want unused leave carried over fairly at year end.", ["arithmetic", "validation"])


def _late_fee_policy(rng: random.Random) -> Rendered:
    grace = rng.choice([0, 5, 10, 15]); mode = rng.choice(["flat", "percent"]); cap = rng.choice([50, 100, 250])
    rate = rng.choice([2, 5]) if mode == "flat" else rng.choice([0.5, 1.0])
    expr = f"{rate} * days" if mode == "flat" else f"amount * {rate} / 100 * days"
    src = f'''"""Configurable late-fee policy."""
from __future__ import annotations


def policy_late_fee(amount: float, overdue_days: int) -> float:
    """Fee after a {grace}-day grace period, {'%s per day' % rate if mode == 'flat' else '%s%% of amount per day' % rate},
    capped at {cap}. Rounded to 2 decimals."""
    if amount < 0 or overdue_days < 0:
        raise ValueError("negative input")
    days = overdue_days - {grace}
    if days <= 0:
        return 0.0
    return round(min({expr}, {cap}), 2)
'''
    cases = [(1000.0, grace), (1000.0, grace + 1), (1000.0, grace + 30), (1000.0, 999), (0.0, 50), (250.0, grace + 3)]
    req = [f"No fee during the {grace}-day grace period",
           f"Then {'%s per overdue day' % rate if mode == 'flat' else '%s%% of the amount per overdue day' % rate}",
           f"Fee never exceeds {cap}", "Negative input raises `ValueError`", "Round to 2 decimals"]
    return Rendered("ledger/late_policy.py", "policy_late_fee", src, cases, [(-5.0, 3), (5.0, -3)], req,
                    "As a controller I want a configurable late-fee policy for overdue invoices.",
                    ["arithmetic", "boundary-conditions"])


def _installments(rng: random.Random) -> Rendered:
    n = rng.choice([3, 4, 6, 12])
    src = f'''"""Installment plans."""
from __future__ import annotations


def installment_plan(total: float, installments: int = {n}) -> list[float]:
    """Split `total` into equal 2-decimal installments; the last absorbs rounding so the sum equals the total."""
    if total < 0 or installments <= 0:
        raise ValueError("invalid plan")
    base = round(total / installments, 2)
    plan = [base] * (installments - 1)
    plan.append(round(total - base * (installments - 1), 2))
    return plan
'''
    cases = [(100.0,), (1000.0,), (99.99,), (0.0,), (10.0, 3)]
    req = [f"Default to {n} installments", "Each installment is rounded to 2 decimals",
           "The final installment absorbs rounding so the plan sums to the total", "Invalid input raises `ValueError`"]
    return Rendered("ledger/installments.py", "installment_plan", src, cases, [(-1.0,), (10.0, 0)], req,
                    "As a customer I want to pay large invoices in installments.", ["arithmetic", "data-structures"])


def _reorder_report(rng: random.Random) -> Rendered:
    lead = rng.choice([3, 5, 7, 10]); safety = rng.choice([0, 10, 25])
    src = f'''"""Reorder report."""
from __future__ import annotations

import math

LEAD_TIME_DAYS = {lead}
SAFETY_STOCK = {safety}


def reorder_report(on_hand: dict[str, int], daily_demand: dict[str, float]) -> list[tuple[str, int]]:
    """(sku, suggested_qty) for SKUs at/below their reorder point, sorted by SKU.
    reorder point = ceil(demand * lead time) + safety stock; suggested qty = 2 * reorder point - on hand."""
    report = []
    for sku in sorted(daily_demand):
        if daily_demand[sku] < 0:
            raise ValueError(f"negative demand for {{sku}}")
        point = math.ceil(daily_demand[sku] * LEAD_TIME_DAYS) + SAFETY_STOCK
        stock = on_hand.get(sku, 0)
        if stock <= point:
            report.append((sku, 2 * point - stock))
    return report
'''
    p = lambda d: math_ceil(d * lead) + safety  # noqa: E731
    cases = [({"a": 100, "b": 0}, {"a": 1.0, "b": 2.5}), ({"a": p(4.2)}, {"a": 4.2}), ({"a": p(4.2) + 1}, {"a": 4.2}),
             ({}, {"z": 0.5, "y": 1.0})]
    req = [f"Reorder point = ceil(daily demand × {lead}) + {safety}", "Include SKUs at or below their reorder point",
           "Suggested quantity = 2 × reorder point − on hand", "Missing stock counts as 0; output sorted by SKU",
           "Negative demand raises `ValueError`"]
    return Rendered("warehouse/reorder.py", "reorder_report", src, cases, [({}, {"a": -1.0})], req,
                    "As a planner I want a daily list of SKUs to reorder.", ["data-structures", "sorting", "math"])


def math_ceil(x: float) -> int:
    import math
    return math.ceil(x)


def _sla_escalation(rng: random.Random) -> Rendered:
    hours = {"urgent": rng.choice([1, 2, 4]), "high": rng.choice([6, 8, 12]), "normal": rng.choice([24, 48]), "low": 72}
    src = f'''"""SLA escalation ladder."""
from __future__ import annotations

SLA = {hours!r}


def escalation_level(priority: str, hours_open: float) -> int:
    """0 within SLA, 1 once the SLA is exceeded, 2 at 2x SLA, 3 at 4x SLA or more."""
    if priority not in SLA:
        raise ValueError(f"unknown priority {{priority}}")
    if hours_open < 0:
        raise ValueError("hours_open must be non-negative")
    ratio = hours_open / SLA[priority]
    if ratio >= 4:
        return 3
    if ratio >= 2:
        return 2
    if ratio > 1:
        return 1
    return 0
'''
    u = hours["urgent"]; h = hours["high"]
    cases = [("urgent", u), ("urgent", u + 0.1), ("urgent", 2 * u), ("high", 4 * h), ("high", 4 * h - 0.5), ("low", 0)]
    req = [f"SLA hours: {', '.join(f'{k}={v}h' for k, v in hours.items())}", "Level 0 while within SLA (inclusive)",
           "Level 1 once exceeded, level 2 at ≥ 2× SLA, level 3 at ≥ 4× SLA",
           "Unknown priority or negative hours raise `ValueError`"]
    return Rendered("helpdesk/escalation.py", "escalation_level", src, cases, [("vip", 1), ("low", -1)], req,
                    "As a support lead I want aging tickets escalated automatically.", ["control-flow", "boundary-conditions"])


TITLES = {
    "discount_codes": "Add promo-code discounts at checkout", "bulk_tiers": "Add tiered bulk pricing",
    "utm_validator": "Flag campaign links with missing UTM parameters", "pacing_alert": "Alert on ad-budget overspend",
    "overtime_policy": "Implement the new shift overtime policy", "leave_carryover": "Add year-end leave carry-over",
    "late_fee_policy": "Make invoice late fees configurable", "installments": "Split invoices into installment plans",
    "reorder_report": "Generate a daily reorder report", "sla_escalation": "Escalate ageing tickets by SLA",
}

BLUEPRINTS: dict[str, tuple[str, Callable[[random.Random], Rendered]]] = {
    "discount_codes": ("sales", _discount_codes),
    "bulk_tiers": ("sales", _bulk_tiers),
    "utm_validator": ("marketing", _utm_validator),
    "pacing_alert": ("marketing", _pacing_alert),
    "overtime_policy": ("hr", _overtime_policy),
    "leave_carryover": ("hr", _leave_carryover),
    "late_fee_policy": ("finance", _late_fee_policy),
    "installments": ("finance", _installments),
    "reorder_report": ("operations", _reorder_report),
    "sla_escalation": ("support", _sla_escalation),
}


def render_tests(r: Rendered) -> str:
    namespace: dict = {}
    exec(compile(r.code, r.module, "exec"), namespace)  # reference is trusted, template-authored code
    fn = namespace[r.func]
    mod = r.module[:-3].replace("/", ".")
    lines = ["import pytest", "", f"from {mod} import {r.func}", ""]
    for i, args in enumerate(r.cases):
        expected = fn(*args)
        lines += ["", f"def test_{r.func}_case_{i}():", f"    assert {r.func}(*{args!r}) == {expected!r}"]
    for i, args in enumerate(r.raises):
        lines += ["", f"def test_{r.func}_rejects_{i}():", "    with pytest.raises(ValueError):", f"        {r.func}(*{args!r})"]
    return "\n".join(lines) + "\n"


def to_candidate(name: str, r: Rendered, variant: int = 1) -> Candidate:
    dept = BLUEPRINTS[name][0]
    test_path = f"tests/test_bp_{name}.py"
    return Candidate(
        department=dept, line="blueprint", kind=name, target_symbol=r.func, title=f"Feature: {TITLES[name]}",
        target_files=[r.module], starter_files={test_path: render_tests(r)}, solution_files={r.module: r.code},
        skills=r.skills, context={"story": r.story, "acceptance": r.requirements, "module": r.module, "func": r.func,
                                  "test_path": test_path}, params={"variant": variant})


def custom_discount(code: str, value: int, min_order: int, expiry: str, kind: str = "percent") -> Candidate:
    """Render the discount-code blueprint with business-chosen parameters (used by live missions)."""
    r = _discount_codes(random.Random(code), kind=kind, value=value, min_order=min_order, code=code, expiry=expiry)
    return to_candidate("discount_codes", r, variant=0)


def candidates(department: str, seed: int, variants: int = 3) -> list[Candidate]:
    out = []
    for name, (dept, builder) in BLUEPRINTS.items():
        if dept != department:
            continue
        seen = set()
        for v in range(variants * 3):
            if len(seen) >= variants:
                break
            rng = random.Random(f"{seed}:{name}:{v}")
            r = builder(rng)
            if r.code in seen:
                continue
            seen.add(r.code)
            test_path = f"tests/test_bp_{name}.py"
            tests = render_tests(r)
            pkg = DEPARTMENTS[department].package
            assert r.module.startswith(pkg + "/")
            out.append(Candidate(
                department=department, line="blueprint", kind=name, target_symbol=r.func,
                title=f"Feature: {TITLES[name]}",
                target_files=[r.module], starter_files={test_path: tests}, solution_files={r.module: r.code},
                skills=r.skills, context={"story": r.story, "acceptance": r.requirements, "module": r.module,
                                          "func": r.func, "test_path": test_path},
                params={"variant": len(seen)},
            ))
    return out

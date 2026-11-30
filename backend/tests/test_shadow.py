from datetime import date

from app.factory import trustcourt
from app.intel import shadow


def _s(k):
    return {x["id"]: x for x in trustcourt.samples()}[k]["new_source"]


def test_festival_days_carry_more_traffic():
    reqs = shadow.generate("sales", "shipping_cost", date(2026, 11, 24), days=7, per_day=40)
    by_day = {}
    for r in reqs:
        by_day[r["day"]] = by_day.get(r["day"], 0) + 1
    assert by_day["2026-11-27"] > by_day["2026-11-26"]              # Black Friday spike
    assert shadow.generate("sales", "shipping_cost", date(2026, 11, 24), 7, 40) == reqs   # seeded


def test_shadow_finds_boundary_regression_and_clears_refactor():
    bad = shadow.replay("sales", "storefront/pricing.py", _s("pr-shipping"))
    assert bad["function"] == "shipping_cost" and bad["diffs"] > 0 and bad["simulated_traffic"]
    assert all(x["old"][1] == "0.0" and x["new"][1] != "0.0" for x in bad["log"] if x["diff"])
    ok = shadow.replay("sales", "storefront/pricing.py", _s("pr-refactor"))
    assert ok["diffs"] == 0 and ok["level"] == "low"


def test_user_supplied_traffic():
    r = shadow.replay("sales", "storefront/pricing.py", _s("pr-shipping"), traffic=[{"args": [100.0]}, {"args": ["99.5"]}])
    assert r["requests"] == 2 and r["diffs"] == 1 and not r["simulated_traffic"]

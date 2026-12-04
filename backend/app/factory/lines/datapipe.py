"""N18 Data Pipeline Plumber — silent data-corruption bugs caught by data-contract tests.

The data codebase ships analytics/pipes/transforms.py (pure Python + sqlite3 from the standard library — DuckDB is not
needed) and tests/families/test_datapipe_contracts.py: row counts, uniqueness, null rules, IST business-day edges,
window edges and a SQL rollup. Each task plants one classic pipeline bug (seeded choice); nothing crashes — the data is
just wrong, and only the contracts notice.
"""
from __future__ import annotations

import random

from app.config import DEPARTMENTS
from app.factory.candidate import Candidate

LINE = "datapipe"
MODULE = "analytics/pipes/transforms.py"

BUGS = {
    "join-fanout": ('    current = latest_customers(customers)\n    return [{**o, "segment": current.get(o["customer_id"], {}).get("segment", "unknown")} for o in orders]',
                    '    out = []\n    for o in orders:\n        matches = [c for c in customers if c["customer_id"] == o["customer_id"]] or [{}]\n'
                    '        out += [{**o, "segment": c.get("segment", "unknown")} for c in matches]\n    return out',
                    "The orders dashboard shows more orders than were placed, and revenue per segment is inflated for repeat customers."),
    "null-as-zero": ('    return [r for r in rows if r.get("amount") is not None and not (isinstance(r["amount"], float) and math.isnan(r["amount"]))]',
                     '    return [{**r, "amount": r.get("amount") or 0.0} for r in rows]',
                     "Average order value dropped 30% overnight; finance says no prices changed."),
    "utc-day": ('    return datetime.fromisoformat(ts.replace("Z", "+00:00")).astimezone(IST).date()',
                '    return datetime.fromisoformat(ts.replace("Z", "+00:00")).date()',
                "Late-evening orders are booked on the wrong day in the daily revenue report (the business runs on IST)."),
    "window-off-by-one": ("    first = last - timedelta(days=6)", "    first = last - timedelta(days=7)",
                          "The 7-day revenue tile is always slightly higher than the sum of the seven daily tiles beside it."),
    "inner-join": ("FROM regions r LEFT JOIN orders o ON o.region_id = r.id", "FROM regions r JOIN orders o ON o.region_id = r.id",
                   "Regions with no sales this week have vanished from the regional rollup instead of showing ₹0."),
}


def candidates(seed: int = 42, n: int = 4) -> list[Candidate]:
    orig = (DEPARTMENTS["data"].root / MODULE).read_text(encoding="utf-8")
    rng = random.Random(f"datapipe:{seed}")
    kinds = sorted(BUGS)
    rng.shuffle(kinds)
    out = []
    for kind in kinds[:n]:
        good, bad, symptom = BUGS[kind]
        assert good in orig, kind
        body = (f"{symptom}\n\nThe pipeline is `{MODULE}`. Nothing crashes — the numbers are just wrong. The data contracts in "
                "`tests/families/test_datapipe_contracts.py` describe what correct data looks like.")
        out.append(Candidate(department="data", line=LINE, kind=kind, title=f"Data pipeline: {symptom.split(';')[0].split(',')[0][:70]}",
                             target_files=[MODULE], target_symbol=kind, starter_files={MODULE: orig.replace(good, bad, 1)},
                             solution_files={MODULE: orig}, skills=["data-quality", "sql" if kind == "inner-join" else "data-transforms", "edge-cases"],
                             context={"body": body, "acceptance": ["All data-contract tests pass", "One output row per order",
                                                                   "No values are invented for missing data"], "complexity": 3,
                                      "loc": len(orig.splitlines())},
                             params={"seed": seed, "kind": kind}))
    return out


PROBE = r'''
import json, os, sys, sqlite3, importlib.util
sys.path.insert(0, os.getcwd())
spec = importlib.util.spec_from_file_location("c", "tests/families/test_datapipe_contracts.py"); c = importlib.util.module_from_spec(spec); spec.loader.exec_module(c)
from analytics.pipes import transforms as t
joined = t.orders_with_customers(c.ORDERS, c.CUSTOMERS)
clean = t.clean_amounts(c.ORDERS)
daily = t.daily_revenue_ist(c.ORDERS)
conn = sqlite3.connect(":memory:")
conn.executescript("CREATE TABLE regions(id INTEGER PRIMARY KEY, name TEXT); CREATE TABLE orders(id INTEGER PRIMARY KEY, region_id INTEGER, amount REAL);"
                   "INSERT INTO regions VALUES (1,'North'),(2,'South'),(3,'East'); INSERT INTO orders VALUES (1,1,100.0),(2,1,50.5),(3,2,20.0);")
def nn(x):
    if isinstance(x, float) and x != x: return "NaN"
    if isinstance(x, dict): return {k: nn(v) for k, v in x.items()}
    if isinstance(x, (list, tuple)): return [nn(v) for v in x]
    return x
print(json.dumps(nn({"orders_in": len(c.ORDERS), "joined": len(joined), "clean": len(clean), "zero_filled": sum(1 for r in clean if r["amount"] == 0.0),
                  "daily": daily, "window_28": t.rolling_7d(daily, "2026-11-28"), "regions": t.revenue_by_region(conn)}), default=str))
'''


def flow(task: dict, which: str = "starter") -> dict:
    """Run the pipeline on the contract fixtures in the sandbox and return the row counts at each stage."""
    from app.factory.sandbox import run_python
    files = task["starter_files"] if which == "starter" else {**task["starter_files"], **task["solution_files"]}
    r = run_python("data", files, PROBE)
    return r if r.get("ok") else {"error": r.get("error", "")[:300]}

"""Data contracts for analytics/pipes/transforms.py — row counts, uniqueness, null rules, timezone and window edges."""
import math
import sqlite3

from analytics.pipes.transforms import clean_amounts, daily_revenue_ist, orders_with_customers, revenue_by_region, rolling_7d

ORDERS = [
    {"order_id": 1, "customer_id": 10, "amount": 1200.0, "created_at": "2026-11-27T05:00:00Z", "region_id": 1},
    {"order_id": 2, "customer_id": 11, "amount": 499.0, "created_at": "2026-11-27T19:00:00Z", "region_id": 2},   # 00:30 IST on the 28th
    {"order_id": 3, "customer_id": 10, "amount": None, "created_at": "2026-11-28T09:00:00Z", "region_id": 1},
    {"order_id": 4, "customer_id": 12, "amount": float("nan"), "created_at": "2026-11-28T10:00:00Z", "region_id": 2},
    {"order_id": 5, "customer_id": 13, "amount": 300.0, "created_at": "2026-11-21T08:00:00Z", "region_id": 1},
    {"order_id": 6, "customer_id": 11, "amount": 50.0, "created_at": "2026-11-20T08:00:00Z", "region_id": 2},
]
CUSTOMERS = [
    {"customer_id": 10, "segment": "retail", "updated_at": "2026-01-01"},
    {"customer_id": 10, "segment": "wholesale", "updated_at": "2026-06-01"},
    {"customer_id": 11, "segment": "retail", "updated_at": "2026-02-01"},
]


def test_join_keeps_one_row_per_order():
    out = orders_with_customers(ORDERS, CUSTOMERS)
    assert len(out) == len(ORDERS)
    assert len({r["order_id"] for r in out}) == len(out)
    assert {r["order_id"]: r["segment"] for r in out}[1] == "wholesale"
    assert {r["order_id"]: r["segment"] for r in out}[5] == "unknown"


def test_clean_drops_missing_and_nan_but_never_invents_zero():
    out = clean_amounts(ORDERS)
    assert [r["order_id"] for r in out] == [1, 2, 5, 6]
    assert all(r["amount"] is not None and not math.isnan(r["amount"]) for r in out)


def test_daily_revenue_uses_ist_business_day():
    d = daily_revenue_ist(ORDERS)
    assert d["2026-11-27"] == 1200.0
    assert d["2026-11-28"] == 499.0
    assert round(sum(d.values()), 2) == 2049.0


def test_rolling_window_is_seven_days_inclusive():
    d = daily_revenue_ist(ORDERS)
    assert rolling_7d(d, "2026-11-27") == 1500.0          # 21st … 27th
    assert rolling_7d(d, "2026-11-26") == 350.0           # 20th … 26th
    assert rolling_7d(d, "2026-11-28") == 1699.0          # 22nd … 28th: the 21st has just left the window


def test_sql_rollup_keeps_regions_without_orders():
    conn = sqlite3.connect(":memory:")
    conn.executescript("""
        CREATE TABLE regions(id INTEGER PRIMARY KEY, name TEXT);
        CREATE TABLE orders(id INTEGER PRIMARY KEY, region_id INTEGER, amount REAL);
        INSERT INTO regions VALUES (1, 'North'), (2, 'South'), (3, 'East');
        INSERT INTO orders VALUES (1, 1, 100.0), (2, 1, 50.5), (3, 2, 20.0);
    """)
    assert revenue_by_region(conn) == [("East", 0.0), ("North", 150.5), ("South", 20.0)]

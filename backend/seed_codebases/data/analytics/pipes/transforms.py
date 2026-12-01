"""Order pipeline: join, clean, aggregate by IST day, rolling windows, and a SQL rollup (sqlite3, stdlib)."""
from __future__ import annotations

import math
import sqlite3
from datetime import date, datetime, timedelta, timezone

IST = timezone(timedelta(hours=5, minutes=30))


def latest_customers(customers: list[dict]) -> dict[int, dict]:
    """One row per customer_id — the most recently updated wins."""
    out: dict[int, dict] = {}
    for c in sorted(customers, key=lambda c: c["updated_at"]):
        out[c["customer_id"]] = c
    return out


def orders_with_customers(orders: list[dict], customers: list[dict]) -> list[dict]:
    """Left-join orders to their customer's current segment. Exactly one output row per order."""
    current = latest_customers(customers)
    return [{**o, "segment": current.get(o["customer_id"], {}).get("segment", "unknown")} for o in orders]


def clean_amounts(rows: list[dict]) -> list[dict]:
    """Drop rows whose amount is missing or NaN; never invent zeros."""
    return [r for r in rows if r.get("amount") is not None and not (isinstance(r["amount"], float) and math.isnan(r["amount"]))]


def ist_day(ts: str) -> date:
    """Business day in India for an ISO-8601 UTC timestamp like 2026-11-27T20:15:00Z."""
    return datetime.fromisoformat(ts.replace("Z", "+00:00")).astimezone(IST).date()


def daily_revenue_ist(orders: list[dict]) -> dict[str, float]:
    out: dict[str, float] = {}
    for o in clean_amounts(orders):
        d = ist_day(o["created_at"]).isoformat()
        out[d] = round(out.get(d, 0.0) + o["amount"], 2)
    return dict(sorted(out.items()))


def rolling_7d(daily: dict[str, float], end: str) -> float:
    """Revenue over the 7 days ending on `end`, inclusive."""
    last = date.fromisoformat(end)
    first = last - timedelta(days=6)
    return round(sum(v for k, v in daily.items() if first <= date.fromisoformat(k) <= last), 2)


def revenue_by_region(conn: sqlite3.Connection) -> list[tuple[str, float]]:
    """Every region, including those with no orders (0.0), sorted by region name."""
    sql = """
        SELECT r.name, COALESCE(SUM(o.amount), 0.0)
        FROM regions r LEFT JOIN orders o ON o.region_id = r.id
        GROUP BY r.name ORDER BY r.name
    """
    return [(name, round(total, 2)) for name, total in conn.execute(sql).fetchall()]

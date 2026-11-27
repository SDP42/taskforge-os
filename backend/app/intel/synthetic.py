"""Synthetic company telemetry — rich, seeded, labelled.

Every department emits hourly KPIs built from:
  base level × weekly seasonality × daily seasonality × trend × external coupling (weather/news) + noise
plus *injected incidents* (labelled ground truth) so detectors can be scored with precision/recall.
"""
from __future__ import annotations

import math
import zlib
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

import numpy as np

# metric: (department, base, daily_amp, weekly_amp, trend_per_day, noise, rain_coupling, sentiment_coupling, unit, higher_is_bad)
METRICS: dict[str, tuple] = {
    "orders_per_hour":        ("sales", 120, 0.45, 0.20, 0.002, 0.08, -0.10, 0.25, "orders", False),
    "cart_abandon_pct":       ("sales", 68, 0.05, 0.03, 0.0, 0.03, 0.05, -0.08, "%", True),
    "ad_ctr_pct":             ("marketing", 2.4, 0.15, 0.10, 0.0005, 0.06, 0.04, 0.10, "%", False),
    "ad_spend_per_hour":      ("marketing", 900, 0.35, 0.15, 0.001, 0.05, 0.0, 0.0, "₹", True),
    "overtime_hours":         ("hr", 35, 0.10, 0.30, 0.001, 0.10, 0.15, 0.0, "h", True),
    "attrition_signals":      ("hr", 3, 0.0, 0.10, 0.0, 0.25, 0.0, -0.05, "events", True),
    "overdue_invoices":       ("finance", 42, 0.02, 0.10, 0.003, 0.05, 0.0, -0.05, "invoices", True),
    "cash_in_per_hour":       ("finance", 52000, 0.40, 0.25, 0.001, 0.08, -0.05, 0.10, "₹", False),
    "stockouts":              ("operations", 6, 0.10, 0.15, 0.0, 0.20, 0.20, 0.0, "skus", True),
    "late_deliveries_pct":    ("operations", 7, 0.20, 0.10, 0.0, 0.10, 0.60, 0.0, "%", True),
    "tickets_per_hour":       ("support", 48, 0.50, 0.20, 0.002, 0.08, 0.25, -0.15, "tickets", True),
    "sla_breach_pct":         ("support", 4, 0.30, 0.10, 0.0, 0.12, 0.30, 0.0, "%", True),
    "contracts_pending":      ("legal", 18, 0.05, 0.20, 0.0, 0.08, 0.0, 0.0, "contracts", True),
    "deploy_failure_pct":     ("engineering", 3, 0.20, 0.30, 0.0, 0.25, 0.0, 0.0, "%", True),
    "api_error_rate_pct":     ("engineering", 0.6, 0.30, 0.10, 0.0, 0.15, 0.0, 0.0, "%", True),
    "pipeline_freshness_min": ("data", 25, 0.20, 0.05, 0.0, 0.12, 0.0, 0.0, "min", True),
    "po_cycle_days":          ("procurement", 6, 0.0, 0.10, 0.0, 0.06, 0.08, 0.0, "days", True),
    "failed_logins":          ("security", 30, 0.40, 0.10, 0.0, 0.20, 0.0, 0.0, "attempts", True),
    "churn_risk_accounts":    ("success", 14, 0.0, 0.10, 0.001, 0.10, 0.0, -0.20, "accounts", True),
    "feature_adoption_pct":   ("product", 37, 0.10, 0.05, 0.003, 0.03, 0.0, 0.05, "%", False),
    "energy_kwh":             ("facilities", 410, 0.55, 0.30, 0.0, 0.05, -0.08, 0.0, "kWh", True),
    "revenue_per_hour":       ("sales", 186000, 0.45, 0.20, 0.002, 0.08, -0.08, 0.25, "₹", False),
    "conversion_rate_pct":    ("sales", 3.1, 0.20, 0.10, 0.001, 0.05, -0.05, 0.12, "%", False),
    "avg_order_value":        ("sales", 1550, 0.05, 0.08, 0.0, 0.04, 0.0, 0.05, "₹", False),
    "gross_margin_pct":       ("finance", 41, 0.0, 0.02, 0.0, 0.02, 0.0, 0.0, "%", False),
    "social_mentions":        ("marketing", 220, 0.50, 0.25, 0.002, 0.15, 0.05, 0.30, "mentions", False),
    "csat_pct":               ("support", 88, 0.03, 0.02, 0.0, 0.02, -0.04, 0.03, "%", False),
    "open_requisitions":      ("hr", 27, 0.0, 0.05, 0.001, 0.05, 0.0, 0.0, "roles", True),
    "warehouse_util_pct":     ("operations", 71, 0.10, 0.05, 0.001, 0.03, 0.05, 0.0, "%", True),
}

INCIDENT_TYPES = [
    ("spike", 2.2, 4), ("drop", 0.45, 3), ("level_shift", 1.5, 18), ("spike", 3.0, 2),
]


@dataclass
class Series:
    metric: str
    department: str
    unit: str
    higher_is_bad: bool
    timestamps: list[str]
    values: list[float]
    anomalies: list[int]          # ground-truth incident hour indexes
    incidents: list[dict]


def external_drivers(hours: int, seed: int) -> dict[str, np.ndarray]:
    """Synthetic weather (rain mm, temp) and news sentiment (-1..1) used when live APIs are unavailable."""
    rng = np.random.default_rng(seed)
    t = np.arange(hours)
    rain_events = np.zeros(hours)
    for start in rng.choice(hours, size=max(1, hours // 60), replace=False):
        length = rng.integers(3, 14)
        rain_events[start:start + length] += rng.uniform(2, 18)
    temp = 27 + 4 * np.sin(2 * np.pi * (t % 24 - 9) / 24) + rng.normal(0, 0.8, hours)
    sentiment = np.clip(np.cumsum(rng.normal(0, 0.05, hours)) * 0.3, -1, 1)
    return {"rain_mm": rain_events.round(2), "temp_c": temp.round(1), "news_sentiment": sentiment.round(3)}


def generate(hours: int = 24 * 28, seed: int = 7, end: datetime | None = None) -> dict:
    end = (end or datetime.now(timezone.utc)).replace(minute=0, second=0, microsecond=0)
    start = end - timedelta(hours=hours - 1)
    stamps = [(start + timedelta(hours=i)).isoformat() for i in range(hours)]
    drivers = external_drivers(hours, seed)
    rain_norm = np.clip(drivers["rain_mm"] / 10, 0, 2)
    out: dict[str, Series] = {}
    t = np.arange(hours)
    hour_of_day = np.array([(start + timedelta(hours=int(i))).hour for i in t])
    weekday = np.array([(start + timedelta(hours=int(i))).weekday() for i in t])
    for idx, (metric, (dept, base, d_amp, w_amp, trend, noise, rain_c, sent_c, unit, bad)) in enumerate(METRICS.items()):
        rng = np.random.default_rng(seed * 1000 + idx)
        daily = 1 + d_amp * np.sin(2 * np.pi * (hour_of_day - 8) / 24)
        weekly = 1 - w_amp * (weekday >= 5)
        level = base * daily * weekly * (1 + trend * t / 24)
        level *= 1 + rain_c * rain_norm + sent_c * drivers["news_sentiment"]
        values = level * (1 + rng.normal(0, noise, hours))
        anomalies, incidents = [], []
        for _ in range(rng.integers(2, 5)):
            kind, factor, dur = INCIDENT_TYPES[rng.integers(0, len(INCIDENT_TYPES))]
            at = int(rng.integers(48, hours - 6))
            span = range(at, min(at + dur, hours))
            for h in span:
                values[h] *= factor
                anomalies.append(h)
            incidents.append({"type": kind, "start": stamps[at], "hours": len(span), "factor": factor})
        values = np.maximum(values, 0)
        out[metric] = Series(metric, dept, unit, bad, stamps, [round(float(v), 3) for v in values],
                             sorted(set(anomalies)), incidents)
    return {"timestamps": stamps, "series": out, "drivers": {k: v.tolist() for k, v in drivers.items()}}


def live_tick(metric: str, now: datetime, reference: float | None = None, seed: int = 7) -> float:
    """A single 'live' reading. Continuity: anchored to the same hour last week (`reference`) when given.
    Deterministic per minute so replays are repeatable; ~3% of ticks carry a live incident."""
    dept, base, d_amp, w_amp, trend, noise, *_ = METRICS[metric]
    minute_seed = int(now.timestamp() // 60) * 31 + zlib.crc32(metric.encode()) % 997 + seed
    rng = np.random.default_rng(abs(minute_seed))
    if reference is None:
        daily = 1 + d_amp * math.sin(2 * math.pi * (now.hour + now.minute / 60 - 8) / 24)
        weekly = 1 - w_amp * (now.weekday() >= 5)
        reference = base * daily * weekly
    value = reference * (1 + rng.normal(0, noise))
    if rng.random() < 0.03:
        value *= rng.choice([0.4, 2.4])
    return round(max(value, 0.0), 3)

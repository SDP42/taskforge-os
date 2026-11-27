"""Descriptive statistics."""
from __future__ import annotations

import math


def moving_average(values: list[float], window: int) -> list[float]:
    """Simple moving average (2 decimals) for each full window."""
    if window <= 0:
        raise ValueError("window must be positive")
    return [round(sum(values[i - window:i]) / window, 2) for i in range(window, len(values) + 1)]


def percentile(values: list[float], p: float) -> float:
    """Linear-interpolated percentile (0-100) of the values."""
    if not values or not 0 <= p <= 100:
        raise ValueError("bad input")
    data = sorted(values)
    k = (len(data) - 1) * p / 100
    lo = math.floor(k)
    hi = math.ceil(k)
    if lo == hi:
        return float(data[lo])
    return round(data[lo] + (data[hi] - data[lo]) * (k - lo), 4)


def zscore_outliers(values: list[float], threshold: float = 2.0) -> list[int]:
    """Indexes whose |z| exceeds the threshold (population std)."""
    n = len(values)
    if n < 2:
        return []
    mean = sum(values) / n
    std = math.sqrt(sum((v - mean) ** 2 for v in values) / n)
    if std == 0:
        return []
    return [i for i, v in enumerate(values) if abs(v - mean) / std > threshold]


def pct_change(old: float, new: float) -> float | None:
    """Percentage change (1 decimal); None when old is 0."""
    if old == 0:
        return None
    return round((new - old) / abs(old) * 100, 1)

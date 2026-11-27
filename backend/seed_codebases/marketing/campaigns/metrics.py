"""Funnel and spend metrics."""
from __future__ import annotations

import math


def ctr(clicks: int, impressions: int) -> float:
    """Click-through rate as a percentage (2 decimals); 0.0 when there are no impressions."""
    if impressions == 0:
        return 0.0
    return round(clicks / impressions * 100, 2)


def conversion_rate(conversions: int, clicks: int) -> float:
    """Conversions per click as a percentage (2 decimals); 0.0 when there are no clicks."""
    if clicks == 0:
        return 0.0
    return round(conversions / clicks * 100, 2)


def roas(revenue: float, spend: float) -> float:
    """Return on ad spend (revenue / spend), 2 decimals; raises ValueError for zero spend."""
    if spend <= 0:
        raise ValueError("spend must be positive")
    return round(revenue / spend, 2)


def cost_per_acquisition(spend: float, conversions: int) -> float | None:
    """Spend per conversion (2 decimals); None when there are no conversions."""
    if conversions == 0:
        return None
    return round(spend / conversions, 2)


def budget_pacing(spent: float, budget: float, day: int, days_in_period: int) -> str:
    """Compare actual spend with linear pacing.

    expected = budget * day / days_in_period.
    Returns 'over' if spent > expected * 1.1, 'under' if spent < expected * 0.9, else 'on-track'.
    """
    expected = budget * day / days_in_period
    if spent > expected * 1.1:
        return "over"
    if spent < expected * 0.9:
        return "under"
    return "on-track"


def ab_test_z_score(conv_a: int, n_a: int, conv_b: int, n_b: int) -> float:
    """Two-proportion z-score of B vs A using the pooled proportion, rounded to 3 decimals."""
    p_a = conv_a / n_a
    p_b = conv_b / n_b
    pooled = (conv_a + conv_b) / (n_a + n_b)
    se = math.sqrt(pooled * (1 - pooled) * (1 / n_a + 1 / n_b))
    if se == 0:
        return 0.0
    return round((p_b - p_a) / se, 3)


def is_significant(z: float, threshold: float = 1.96) -> bool:
    """True when |z| meets or exceeds the threshold."""
    return abs(z) >= threshold

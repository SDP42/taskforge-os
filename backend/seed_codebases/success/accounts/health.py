"""Customer health and churn risk."""
from __future__ import annotations


def health_score(usage_pct: float, nps: int, open_tickets: int) -> int:
    """0-100: 50% usage, 30% NPS (mapped -100..100 -> 0..100), 20% tickets (100 - 20 per open ticket, floor 0)."""
    nps_part = (nps + 100) / 2
    ticket_part = max(100 - 20 * open_tickets, 0)
    return round(usage_pct * 0.5 + nps_part * 0.3 + ticket_part * 0.2)


def churn_risk(score: int, days_to_renewal: int) -> str:
    """'critical' if score < 40 and renewal within 60 days, 'high' if score < 40, 'watch' if score < 70, else 'healthy'."""
    if score < 40 and days_to_renewal <= 60:
        return "critical"
    if score < 40:
        return "high"
    if score < 70:
        return "watch"
    return "healthy"


def net_revenue_retention(start_mrr: float, expansion: float, contraction: float, churned: float) -> float:
    """NRR % (1 decimal)."""
    if start_mrr <= 0:
        raise ValueError("start MRR must be positive")
    return round((start_mrr + expansion - contraction - churned) / start_mrr * 100, 1)

"""Contract terms and renewals."""
from __future__ import annotations

from datetime import date, timedelta


def renewal_date(start: date, term_months: int) -> date:
    """Start date plus term months; day clamps to the last day of the target month."""
    month = start.month - 1 + term_months
    year = start.year + month // 12
    month = month % 12 + 1
    for day in (start.day, 30, 29, 28):
        try:
            return date(year, month, day)
        except ValueError:
            continue
    raise ValueError("invalid date")


def notice_deadline(renewal: date, notice_days: int) -> date:
    """Last day a cancellation notice can be served."""
    if notice_days < 0:
        raise ValueError("notice must be non-negative")
    return renewal - timedelta(days=notice_days)


def risk_score(clauses: list[str]) -> int:
    """Sum clause weights: unlimited_liability=40, auto_renewal=15, exclusivity=25, no_termination=30; capped at 100."""
    weights = {"unlimited_liability": 40, "auto_renewal": 15, "exclusivity": 25, "no_termination": 30}
    return min(sum(weights.get(c, 0) for c in set(clauses)), 100)


def risk_label(score: int) -> str:
    """'low' below 30, 'medium' below 60, else 'high'."""
    if score < 30:
        return "low"
    if score < 60:
        return "medium"
    return "high"

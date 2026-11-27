"""Leave, tenure and attendance."""
from __future__ import annotations

from datetime import date


def tenure_years(joined: date, today: date) -> int:
    """Full years of service completed on `today`."""
    years = today.year - joined.year
    if (today.month, today.day) < (joined.month, joined.day):
        years -= 1
    return years


def annual_leave_days(joined: date, today: date) -> int:
    """20 base days + 1 per full year of tenure, capped at 30."""
    return min(20 + tenure_years(joined, today), 30)


def leave_balance(entitled: int, taken: list[int]) -> int:
    """Remaining leave; raises ValueError when more leave was taken than entitled."""
    remaining = entitled - sum(taken)
    if remaining < 0:
        raise ValueError("leave overdrawn")
    return remaining


def attendance_rate(present_days: int, working_days: int) -> float:
    """Present / working days as a percentage (1 decimal); 100.0 when there were no working days."""
    if working_days == 0:
        return 100.0
    return round(present_days / working_days * 100, 1)


def in_probation(joined: date, today: date, months: int = 6) -> bool:
    """True while fewer than `months` calendar months have elapsed since joining."""
    elapsed = (today.year - joined.year) * 12 + (today.month - joined.month)
    if today.day < joined.day:
        elapsed -= 1
    return elapsed < months


def pipeline_conversion(stages: list[int]) -> list[float]:
    """Stage-to-stage conversion percentages (1 decimal) for a hiring funnel of candidate counts."""
    rates = []
    for prev, cur in zip(stages, stages[1:]):
        rates.append(round(cur / prev * 100, 1) if prev else 0.0)
    return rates

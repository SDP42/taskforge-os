"""Payroll calculations."""
from __future__ import annotations

WEEKLY_HOURS = 40
OVERTIME_MULTIPLIER = 1.5


def weekly_pay(hourly_rate: float, hours: float) -> float:
    """Regular pay up to 40h plus 1.5x for overtime hours, rounded to 2 decimals."""
    if hours < 0:
        raise ValueError("hours must be non-negative")
    regular = min(hours, WEEKLY_HOURS)
    overtime = max(hours - WEEKLY_HOURS, 0)
    return round(regular * hourly_rate + overtime * hourly_rate * OVERTIME_MULTIPLIER, 2)


def income_tax(annual_income: float) -> float:
    """Progressive tax: 0% up to 10_000, 10% up to 40_000, 20% up to 100_000, 30% above."""
    brackets = [(10_000, 0.0), (40_000, 0.10), (100_000, 0.20)]
    tax = 0.0
    lower = 0.0
    for upper, rate in brackets:
        if annual_income > lower:
            tax += (min(annual_income, upper) - lower) * rate
        lower = upper
    if annual_income > lower:
        tax += (annual_income - lower) * 0.30
    return round(tax, 2)


def net_monthly_salary(annual_income: float) -> float:
    """(annual income - income tax) / 12, rounded to 2 decimals."""
    return round((annual_income - income_tax(annual_income)) / 12, 2)


def bonus(base_salary: float, rating: int) -> float:
    """Performance bonus: rating 5 → 15%, 4 → 10%, 3 → 5%, else 0. Ratings outside 1..5 raise ValueError."""
    if rating < 1 or rating > 5:
        raise ValueError("rating must be between 1 and 5")
    rate = {5: 0.15, 4: 0.10, 3: 0.05}.get(rating, 0.0)
    return round(base_salary * rate, 2)

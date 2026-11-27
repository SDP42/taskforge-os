"""Assets, FX and budgets."""
from __future__ import annotations


def straight_line_depreciation(cost: float, salvage: float, life_years: int) -> list[float]:
    """Book value at the end of each year (2 decimals)."""
    if life_years <= 0:
        raise ValueError("life must be positive")
    annual = (cost - salvage) / life_years
    return [round(cost - annual * year, 2) for year in range(1, life_years + 1)]


def convert(amount: float, rate: float, decimals: int = 2) -> float:
    """Convert an amount with a positive FX rate, rounded to `decimals`."""
    if rate <= 0:
        raise ValueError("rate must be positive")
    return round(amount * rate, decimals)


def budget_variance(actual: float, budget: float) -> tuple[float, str]:
    """(variance percentage with 1 decimal, label). Label: 'over' when actual > budget, 'under' when lower, else 'on-budget'."""
    if budget == 0:
        raise ValueError("budget must be non-zero")
    pct = round((actual - budget) / budget * 100, 1)
    if actual > budget:
        return pct, "over"
    if actual < budget:
        return pct, "under"
    return pct, "on-budget"


def compound_interest(principal: float, annual_rate_percent: float, years: int, periods_per_year: int = 12) -> float:
    """Future value with periodic compounding, rounded to 2 decimals."""
    rate = annual_rate_percent / 100 / periods_per_year
    return round(principal * (1 + rate) ** (periods_per_year * years), 2)

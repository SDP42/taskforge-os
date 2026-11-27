"""Delivery planning."""
from __future__ import annotations

from datetime import date, timedelta


def delivery_eta(ship_date: date, transit_business_days: int) -> date:
    """Add business days (Mon-Fri) to the ship date."""
    current = ship_date
    remaining = transit_business_days
    while remaining > 0:
        current += timedelta(days=1)
        if current.weekday() < 5:
            remaining -= 1
    return current


def pallets_needed(units: int, units_per_pallet: int) -> int:
    """Whole pallets required to hold `units`."""
    return -(-units // units_per_pallet)


def fill_rate(shipped: int, ordered: int) -> float:
    """Shipped / ordered percentage (1 decimal); 100.0 when nothing was ordered."""
    if ordered == 0:
        return 100.0
    return round(shipped / ordered * 100, 1)

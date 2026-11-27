"""Room booking and energy."""
from __future__ import annotations


def overlaps(a: tuple[int, int], b: tuple[int, int]) -> bool:
    """Half-open [start, end) minute intervals overlap."""
    return a[0] < b[1] and b[0] < a[1]


def can_book(existing: list[tuple[int, int]], request: tuple[int, int]) -> bool:
    """A request is bookable when it has positive length and overlaps no existing booking."""
    if request[1] <= request[0]:
        return False
    return not any(overlaps(request, e) for e in existing)


def utilisation(bookings: list[tuple[int, int]], open_minutes: int) -> float:
    """Booked minutes / open minutes as a percentage (1 decimal)."""
    if open_minutes <= 0:
        raise ValueError("open minutes must be positive")
    booked = sum(end - start for start, end in bookings)
    return round(booked / open_minutes * 100, 1)


def energy_cost(kwh: float, peak_kwh: float, rate: float = 0.12, peak_rate: float = 0.30) -> float:
    """Off-peak kWh at `rate` plus peak kWh at `peak_rate`; peak cannot exceed total (2 decimals)."""
    if peak_kwh > kwh:
        raise ValueError("peak exceeds total")
    return round((kwh - peak_kwh) * rate + peak_kwh * peak_rate, 2)

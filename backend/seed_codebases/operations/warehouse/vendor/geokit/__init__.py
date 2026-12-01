"""geokit 1.4.2 (vendored) — tiny geo helpers."""
from __future__ import annotations

import math

__version__ = "1.4.2"


def distance_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance in km (haversine), rounded to 3 decimals."""
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return round(2 * r * math.asin(math.sqrt(a)), 3)


def eta_minutes(distance_km: float, speed_kmph: float = 30) -> int:
    """Whole minutes to cover a distance at a speed, rounded up."""
    return math.ceil(distance_km / speed_kmph * 60)


def nearest(points: list[tuple[str, float, float]], lat: float, lon: float) -> str:
    """Name of the closest point."""
    return min(points, key=lambda p: (distance_km(p[1], p[2], lat, lon), p[0]))[0]

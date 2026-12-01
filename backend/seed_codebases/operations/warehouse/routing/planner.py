"""Delivery planning on top of the vendored geokit library."""
from __future__ import annotations

from warehouse.vendor.geokit import distance_km, eta_minutes, nearest

RIDER_SPEED_KMPH = 25


def route_length(stops: list[tuple[float, float]]) -> float:
    """Total km of a route visiting the stops in order."""
    return round(sum(distance_km(a[0], a[1], b[0], b[1]) for a, b in zip(stops, stops[1:])), 3)


def delivery_eta(warehouse: tuple[float, float], customer: tuple[float, float]) -> int:
    """Promised delivery time in whole minutes for a rider."""
    return eta_minutes(distance_km(*warehouse, *customer), speed_kmph=RIDER_SPEED_KMPH)


def closest_warehouse(warehouses: list[tuple[str, float, float]], lat: float, lon: float) -> str:
    return nearest(warehouses, lat, lon)

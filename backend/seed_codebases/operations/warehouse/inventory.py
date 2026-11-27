"""Inventory planning."""
from __future__ import annotations

import math


def reorder_point(daily_demand: float, lead_time_days: int, safety_stock: int) -> int:
    """daily_demand * lead_time_days + safety_stock, rounded up to a whole unit."""
    return math.ceil(daily_demand * lead_time_days + safety_stock)


def needs_reorder(on_hand: int, on_order: int, reorder_at: int) -> bool:
    """True when stock position (on hand + on order) is at or below the reorder point."""
    return on_hand + on_order <= reorder_at


def economic_order_quantity(annual_demand: float, order_cost: float, holding_cost: float) -> int:
    """EOQ = sqrt(2DS/H), rounded to the nearest unit."""
    if holding_cost <= 0:
        raise ValueError("holding cost must be positive")
    return round(math.sqrt(2 * annual_demand * order_cost / holding_cost))


def abc_classify(annual_value_by_sku: dict[str, float]) -> dict[str, str]:
    """Pareto classification by cumulative share of value (highest first):
    'A' while cumulative share before the item is < 70%, 'B' while < 90%, else 'C'."""
    total = sum(annual_value_by_sku.values())
    result: dict[str, str] = {}
    cumulative = 0.0
    for sku, value in sorted(annual_value_by_sku.items(), key=lambda kv: (-kv[1], kv[0])):
        share = cumulative / total * 100 if total else 0.0
        if share < 70:
            result[sku] = "A"
        elif share < 90:
            result[sku] = "B"
        else:
            result[sku] = "C"
        cumulative += value
    return result


def apply_moves(stock: dict[str, int], moves: list[tuple[str, int]]) -> dict[str, int]:
    """Apply (sku, delta) moves to a copy of stock; negative resulting stock raises ValueError."""
    updated = dict(stock)
    for sku, delta in moves:
        updated[sku] = updated.get(sku, 0) + delta
        if updated[sku] < 0:
            raise ValueError(f"negative stock for {sku}")
    return updated

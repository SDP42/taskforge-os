"""Tax, shipping and loyalty rules."""
from __future__ import annotations

FREE_SHIPPING_THRESHOLD = 100.0
FLAT_SHIPPING = 7.5


def sales_tax(amount: float, rate_percent: float) -> float:
    """Tax on an amount for a percentage rate, rounded to 2 decimals."""
    if rate_percent < 0:
        raise ValueError("rate must be non-negative")
    return round(amount * rate_percent / 100, 2)


def shipping_cost(subtotal: float, express: bool = False) -> float:
    """Shipping fee: free at or above the threshold, flat otherwise; express adds 12.0."""
    base = 0.0 if subtotal >= FREE_SHIPPING_THRESHOLD else FLAT_SHIPPING
    if express:
        base += 12.0
    return base


def loyalty_points(amount: float, tier: str) -> int:
    """Points earned: 1 per whole currency unit, doubled for 'gold', tripled for 'platinum'."""
    multiplier = {"standard": 1, "gold": 2, "platinum": 3}.get(tier)
    if multiplier is None:
        raise ValueError(f"unknown tier: {tier}")
    return int(amount) * multiplier


def bulk_unit_price(unit_price: float, quantity: int) -> float:
    """5% off for 10+ units, 10% off for 50+ units; rounded to 2 decimals."""
    if quantity >= 50:
        return round(unit_price * 0.90, 2)
    if quantity >= 10:
        return round(unit_price * 0.95, 2)
    return unit_price


def order_total(subtotal: float, tax_rate_percent: float, express: bool = False) -> float:
    """Subtotal + tax + shipping, rounded to 2 decimals."""
    return round(subtotal + sales_tax(subtotal, tax_rate_percent) + shipping_cost(subtotal, express), 2)

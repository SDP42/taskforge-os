"""Cart arithmetic for the storefront."""
from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class LineItem:
    sku: str
    unit_price: float
    quantity: int


@dataclass
class Cart:
    items: list[LineItem] = field(default_factory=list)

    def add(self, sku: str, unit_price: float, quantity: int = 1) -> None:
        """Add an item, merging quantities when the SKU is already in the cart."""
        if quantity <= 0:
            raise ValueError("quantity must be positive")
        for item in self.items:
            if item.sku == sku:
                item.quantity += quantity
                return
        self.items.append(LineItem(sku, unit_price, quantity))

    def remove(self, sku: str) -> None:
        """Remove a SKU from the cart; unknown SKUs raise KeyError."""
        for index, item in enumerate(self.items):
            if item.sku == sku:
                del self.items[index]
                return
        raise KeyError(sku)


def subtotal(cart: Cart) -> float:
    """Sum of unit_price * quantity across all line items, rounded to 2 decimals."""
    total = 0.0
    for item in cart.items:
        total += item.unit_price * item.quantity
    return round(total, 2)


def item_count(cart: Cart) -> int:
    """Total number of units in the cart."""
    return sum(item.quantity for item in cart.items)


def most_expensive_item(cart: Cart) -> str | None:
    """SKU of the line with the highest line total; None for an empty cart."""
    if not cart.items:
        return None
    best = cart.items[0]
    for item in cart.items[1:]:
        if item.unit_price * item.quantity > best.unit_price * best.quantity:
            best = item
    return best.sku

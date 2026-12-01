"""Shopping cart."""
from __future__ import annotations


class Cart:
    def __init__(self) -> None:
        self.items: dict[str, tuple[float, int]] = {}

    def add(self, sku: str, price: float, qty: int = 1) -> None:
        old = self.items.get(sku, (price, 0))
        self.items[sku] = (price, old[1] + qty)

    def total(self) -> float:
        return round(sum(p * q for p, q in self.items.values()), 2)

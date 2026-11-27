"""Vendor scoring and purchase-order approvals."""
from __future__ import annotations


def vendor_score(price: float, quality: float, delivery: float) -> float:
    """Weighted score: 40% price, 35% quality, 25% delivery (inputs 0-10), 2 decimals."""
    for v in (price, quality, delivery):
        if not 0 <= v <= 10:
            raise ValueError("scores must be within 0..10")
    return round(price * 0.40 + quality * 0.35 + delivery * 0.25, 2)


def best_vendor(scores: dict[str, float]) -> str | None:
    """Highest score wins; ties go to the alphabetically first vendor."""
    if not scores:
        return None
    return sorted(scores.items(), key=lambda kv: (-kv[1], kv[0]))[0][0]


def approver_for(amount: float) -> str:
    """'auto' below 1_000, 'manager' up to 10_000, 'director' up to 50_000, else 'cfo'."""
    if amount < 1_000:
        return "auto"
    if amount <= 10_000:
        return "manager"
    if amount <= 50_000:
        return "director"
    return "cfo"


def three_way_match(po_qty: int, received_qty: int, invoiced_qty: int, tolerance: int = 0) -> bool:
    """PO, receipt and invoice quantities agree within `tolerance` units."""
    return abs(po_qty - received_qty) <= tolerance and abs(received_qty - invoiced_qty) <= tolerance

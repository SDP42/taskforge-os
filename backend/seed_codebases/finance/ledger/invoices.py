"""Invoices, late fees and ageing."""
from __future__ import annotations

from datetime import date


def invoice_total(lines: list[tuple[float, int]], vat_percent: float) -> float:
    """Sum of (unit_price * qty) plus VAT, rounded to 2 decimals."""
    net = sum(price * qty for price, qty in lines)
    return round(net * (1 + vat_percent / 100), 2)


def days_overdue(due: date, today: date) -> int:
    """Days past due date; 0 when not yet due."""
    return max((today - due).days, 0)


def late_fee(amount: float, overdue_days: int, grace_days: int = 7, daily_rate_percent: float = 0.1,
             cap_percent: float = 10.0) -> float:
    """No fee within the grace period; afterwards daily_rate% of amount per day beyond grace, capped at cap%."""
    if overdue_days <= grace_days:
        return 0.0
    fee = amount * daily_rate_percent / 100 * (overdue_days - grace_days)
    return round(min(fee, amount * cap_percent / 100), 2)


def ageing_bucket(overdue_days: int) -> str:
    """'current' (0), '1-30', '31-60', '61-90' or '90+'."""
    if overdue_days == 0:
        return "current"
    if overdue_days <= 30:
        return "1-30"
    if overdue_days <= 60:
        return "31-60"
    if overdue_days <= 90:
        return "61-90"
    return "90+"

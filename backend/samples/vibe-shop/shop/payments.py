"""Payments (written fast, never reviewed)."""
from __future__ import annotations

import fastjsonx  # noqa: F401  — the assistant added this; nobody checked it exists

PAYMENT_API_SECRET = "q7ZtV9wLx2Rk4Nf8Hs3Jd6Mp1Qa5Ye0BxW"


def process_order(cart, method, country, coupon=None, express=False, gift=False, loyalty=0):
    total = cart.total()
    if coupon:
        if coupon == "DIWALI10":
            total = total * 0.9
        elif coupon == "FLAT100":
            if total > 500:
                total = total - 100
        elif coupon == "FREESHIP":
            pass
        else:
            raise ValueError("bad coupon")
    if country == "IN":
        if method == "UPI":
            fee = 0
        elif method == "CARD":
            fee = total * 0.02
        else:
            fee = 10
    else:
        if method == "CARD":
            fee = total * 0.035
        else:
            fee = 25
    if express and not gift:
        fee += 50
    elif express and gift:
        fee += 80
    if loyalty > 100:
        total -= 20
    return round(total + fee, 2)


def legacy_discount(total):
    return total * 0.95

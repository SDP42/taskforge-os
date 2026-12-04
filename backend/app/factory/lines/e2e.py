"""End-to-end feature blueprint — the problem statement's own example, done properly:
"add discount codes to a shopping app" → requirements + a two-file reference implementation that integrates with the
existing Cart, tax and shipping code + integration tests that drive complete orders through checkout."""
from __future__ import annotations

import importlib
import random
import shutil
import sys
import tempfile
from pathlib import Path

from app.config import DEPARTMENTS
from app.factory.candidate import Candidate

DISCOUNTS = '''"""Discount codes (generated feature)."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date


@dataclass(frozen=True)
class DiscountCode:
    code: str
    kind: str            # "percent" | "fixed"
    value: float
    min_subtotal: float
    expires: date


CODES = {{
    "{code}": DiscountCode("{code}", "{kind}", {value}, {min_order}, date.fromisoformat("{expiry}")),
}}


def find_code(code: str) -> DiscountCode | None:
    """Look up a code case-insensitively, ignoring surrounding whitespace."""
    return CODES.get(code.strip().upper())


def discount_amount(code: DiscountCode, subtotal: float, today: date) -> float:
    """Money taken off the subtotal (2 decimals); 0 when expired or below the minimum. Never exceeds the subtotal."""
    if today > code.expires or subtotal < code.min_subtotal:
        return 0.0
    raw = subtotal * code.value / 100 if code.kind == "percent" else code.value
    return round(min(raw, subtotal), 2)
'''

CHECKOUT = '''"""Checkout with discount codes — integrates cart, discounts, tax and shipping (generated feature)."""
from __future__ import annotations

from datetime import date

from storefront.cart import Cart, subtotal
from storefront.discounts import discount_amount, find_code
from storefront.pricing import sales_tax, shipping_cost


def checkout(cart: Cart, code: str | None, today: date, tax_rate_percent: float, express: bool = False) -> dict:
    """Price an order. Discount applies before tax; shipping uses the *discounted* subtotal.
    Unknown codes raise ValueError("unknown code"). Returns subtotal, discount, tax, shipping, total (2 decimals)."""
    sub = subtotal(cart)
    disc = 0.0
    if code:
        dc = find_code(code)
        if dc is None:
            raise ValueError("unknown code")
        disc = discount_amount(dc, sub, today)
    net = round(sub - disc, 2)
    tax = sales_tax(net, tax_rate_percent)
    ship = shipping_cost(net, express)
    return {"subtotal": sub, "discount": disc, "tax": tax, "shipping": ship, "total": round(net + tax + ship, 2)}
'''


def _expected(files: dict[str, str], cases: list[dict]) -> list[dict]:
    """Run the reference in an isolated copy of the storefront to compute expected receipts."""
    tmp = Path(tempfile.mkdtemp(prefix="tf-e2e-"))
    try:
        shutil.copytree(DEPARTMENTS["sales"].root, tmp / "sales")
        for rel, src in files.items():
            (tmp / "sales" / rel).write_text(src, encoding="utf-8", newline="\n")
        sys.path.insert(0, str(tmp / "sales"))
        for m in [k for k in sys.modules if k == "storefront" or k.startswith("storefront.")]:
            del sys.modules[m]
        co = importlib.import_module("storefront.checkout"); cart_mod = importlib.import_module("storefront.cart")
        from datetime import date
        out = []
        for c in cases:
            cart = cart_mod.Cart()
            for sku, price, qty in c["items"]:
                cart.add(sku, price, qty)
            try:
                out.append({"ok": co.checkout(cart, c["code"], date.fromisoformat(c["today"]), c["tax"], c.get("express", False))})
            except ValueError as e:
                out.append({"raises": str(e)})
        return out
    finally:
        sys.path.remove(str(tmp / "sales"))
        for m in [k for k in sys.modules if k == "storefront" or k.startswith("storefront.")]:
            del sys.modules[m]
        shutil.rmtree(tmp, ignore_errors=True)


def discount_checkout(code: str, value: float, min_order: float, expiry: str, kind: str = "percent", seed: int = 0) -> Candidate:
    files = {"storefront/discounts.py": DISCOUNTS.format(code=code.upper(), kind=kind, value=float(value), min_order=float(min_order), expiry=expiry),
             "storefront/checkout.py": CHECKOUT}
    rng = random.Random(f"{seed}:{code}")
    big = round(max(min_order + 40, 120) + rng.randint(0, 30), 2)
    cases = [
        {"name": "applies_code", "items": [("TEE", big / 2, 2)], "code": code, "today": "2026-11-01", "tax": 18},
        {"name": "case_insensitive_and_spaces", "items": [("TEE", big, 1)], "code": f"  {code.lower()} ", "today": "2026-11-01", "tax": 18},
        {"name": "below_minimum_no_discount", "items": [("MUG", max(min_order - 1, 1), 1)], "code": code, "today": "2026-11-01", "tax": 18},
        {"name": "expired_code_no_discount", "items": [("TEE", big, 1)], "code": code, "today": "2030-01-01", "tax": 18},
        {"name": "no_code", "items": [("TEE", big, 1)], "code": None, "today": "2026-11-01", "tax": 18},
        {"name": "shipping_uses_discounted_subtotal", "items": [("LAMP", 105.0, 1)], "code": code, "today": "2026-11-01", "tax": 5},
        {"name": "express_shipping", "items": [("TEE", big, 1)], "code": code, "today": "2026-11-01", "tax": 18, "express": True},
        {"name": "unknown_code_rejected", "items": [("TEE", 50.0, 1)], "code": "NOPE123", "today": "2026-11-01", "tax": 18},
    ]
    exp = _expected(files, cases)
    lines = ["from datetime import date", "", "import pytest", "", "from storefront.cart import Cart", "from storefront.checkout import checkout", ""]
    for c, e in zip(cases, exp):
        lines += ["", f"def test_checkout_{c['name']}():", "    cart = Cart()"]
        lines += [f"    cart.add({sku!r}, {price!r}, {qty!r})" for sku, price, qty in c["items"]]
        call = f"checkout(cart, {c['code']!r}, date.fromisoformat({c['today']!r}), {c['tax']!r}, {c.get('express', False)!r})"
        if "raises" in e:
            lines += ["    with pytest.raises(ValueError):", f"        {call}"]
        else:
            lines += [f"    assert {call} == {e['ok']!r}"]
    tests = "\n".join(lines) + "\n"
    story = "As a shopper I want to enter a promo code at checkout so that the discount is reflected in tax, shipping and my final total."
    acceptance = [f"Code `{code.upper()}` gives {value:g}{'%' if kind == 'percent' else ' off'} on orders of at least {min_order:g}, until {expiry}",
                  "Codes are case-insensitive and ignore surrounding spaces; unknown codes raise `ValueError`",
                  "The discount is applied **before** tax; shipping is based on the discounted subtotal",
                  "A fixed discount never exceeds the subtotal; expired or below-minimum codes give no discount",
                  "`checkout()` returns subtotal, discount, tax, shipping and total (2 decimals) using the existing `Cart`, `sales_tax` and `shipping_cost`"]
    return Candidate(department="sales", line="blueprint", kind="discount_checkout_e2e", target_symbol="checkout",
                     title=f"Feature: Discount codes at checkout ({code.upper()}) — end to end",
                     target_files=["storefront/checkout.py", "storefront/discounts.py"],
                     starter_files={"tests/test_bp_discount_checkout.py": tests}, solution_files=files,
                     skills=["multi-file feature", "integration", "money & rounding", "date-time", "validation"],
                     context={"story": story, "acceptance": acceptance, "module": "storefront/checkout.py", "func": "checkout",
                              "test_path": "tests/test_bp_discount_checkout.py"},
                     params={"code": code.upper(), "value": value, "min_order": min_order, "expiry": expiry, "kind": kind})

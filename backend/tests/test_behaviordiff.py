import pytest

from app.config import DEPARTMENTS
from app.factory import behaviordiff


def _src():
    return (DEPARTMENTS["sales"].root / "storefront/pricing.py").read_text(encoding="utf-8")


def test_detects_boundary_change_and_clusters_it():
    old = _src()
    new = old.replace("0.0 if subtotal >= FREE_SHIPPING_THRESHOLD", "0.0 if subtotal > FREE_SHIPPING_THRESHOLD")
    r = behaviordiff.diff("sales", "storefront/pricing.py", "shipping_cost", old, new)
    assert r["changed_count"] >= 1 and r["clusters"]
    assert any("100.0" in c["args"] for c in r["changed"])


def test_identical_code_has_no_behaviour_change():
    r = behaviordiff.diff("sales", "storefront/pricing.py", "shipping_cost", _src(), _src())
    assert r["changed_count"] == 0


def test_rejects_unknown_department():
    with pytest.raises(ValueError):
        behaviordiff.diff("nope", "x.py", "f", "", "")

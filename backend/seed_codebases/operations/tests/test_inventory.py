import pytest

from warehouse.inventory import abc_classify, apply_moves, economic_order_quantity, needs_reorder, reorder_point


def test_reorder_point():
    assert reorder_point(12.5, 4, 10) == 60
    assert reorder_point(3.3, 3, 0) == 10


def test_needs_reorder():
    assert needs_reorder(30, 20, 50)
    assert needs_reorder(10, 0, 50)
    assert not needs_reorder(40, 11, 50)


def test_eoq():
    assert economic_order_quantity(1200, 100, 6) == 200
    with pytest.raises(ValueError):
        economic_order_quantity(1, 1, 0)


def test_abc_classify():
    values = {"a": 700.0, "b": 200.0, "c": 60.0, "d": 40.0}
    assert abc_classify(values) == {"a": "A", "b": "B", "c": "C", "d": "C"}
    assert abc_classify({"x": 50.0, "y": 50.0}) == {"x": "A", "y": "A"}


def test_apply_moves():
    stock = {"bolt": 10}
    assert apply_moves(stock, [("bolt", -4), ("nut", 5)]) == {"bolt": 6, "nut": 5}
    assert stock == {"bolt": 10}
    assert apply_moves(stock, [("bolt", -10)]) == {"bolt": 0}
    with pytest.raises(ValueError):
        apply_moves(stock, [("bolt", -11)])

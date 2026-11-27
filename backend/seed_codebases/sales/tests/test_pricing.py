import pytest

from storefront.pricing import bulk_unit_price, loyalty_points, order_total, sales_tax, shipping_cost


def test_sales_tax():
    assert sales_tax(200.0, 8.25) == 16.5
    assert sales_tax(0.0, 5) == 0.0
    with pytest.raises(ValueError):
        sales_tax(10.0, -1)


def test_shipping_threshold_boundaries():
    assert shipping_cost(99.99) == 7.5
    assert shipping_cost(100.0) == 0.0
    assert shipping_cost(150.0) == 0.0


def test_express_shipping():
    assert shipping_cost(50.0, express=True) == 19.5
    assert shipping_cost(120.0, express=True) == 12.0


def test_loyalty_points():
    assert loyalty_points(99.9, "standard") == 99
    assert loyalty_points(10, "gold") == 20
    assert loyalty_points(10, "platinum") == 30
    with pytest.raises(ValueError):
        loyalty_points(10, "bronze")


def test_bulk_unit_price_tiers():
    assert bulk_unit_price(10.0, 9) == 10.0
    assert bulk_unit_price(10.0, 10) == 9.5
    assert bulk_unit_price(10.0, 49) == 9.5
    assert bulk_unit_price(10.0, 50) == 9.0


def test_order_total():
    assert order_total(50.0, 10) == 62.5
    assert order_total(100.0, 10) == 110.0

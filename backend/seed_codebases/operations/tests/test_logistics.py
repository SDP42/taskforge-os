from datetime import date

from warehouse.logistics import delivery_eta, fill_rate, pallets_needed


def test_delivery_eta_skips_weekend():
    assert delivery_eta(date(2026, 11, 27), 1) == date(2026, 11, 30)
    assert delivery_eta(date(2026, 11, 23), 3) == date(2026, 11, 26)
    assert delivery_eta(date(2026, 11, 23), 0) == date(2026, 11, 23)


def test_pallets_needed():
    assert pallets_needed(100, 40) == 3
    assert pallets_needed(80, 40) == 2
    assert pallets_needed(0, 40) == 0


def test_fill_rate():
    assert fill_rate(95, 100) == 95.0
    assert fill_rate(0, 0) == 100.0

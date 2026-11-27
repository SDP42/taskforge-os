from datetime import date

from ledger.invoices import ageing_bucket, days_overdue, invoice_total, late_fee


def test_invoice_total():
    assert invoice_total([(100.0, 2), (50.0, 1)], 20) == 300.0
    assert invoice_total([], 20) == 0.0


def test_days_overdue():
    assert days_overdue(date(2026, 3, 1), date(2026, 3, 11)) == 10
    assert days_overdue(date(2026, 3, 1), date(2026, 2, 20)) == 0


def test_late_fee():
    assert late_fee(1000, 7) == 0.0
    assert late_fee(1000, 8) == 1.0
    assert late_fee(1000, 17) == 10.0
    assert late_fee(1000, 500) == 100.0
    assert late_fee(1000, 10, grace_days=0, daily_rate_percent=1) == 100.0


def test_ageing_bucket():
    assert ageing_bucket(0) == "current"
    assert ageing_bucket(1) == "1-30"
    assert ageing_bucket(30) == "1-30"
    assert ageing_bucket(31) == "31-60"
    assert ageing_bucket(60) == "31-60"
    assert ageing_bucket(90) == "61-90"
    assert ageing_bucket(91) == "90+"

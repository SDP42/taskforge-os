import pytest

from people.payroll import bonus, income_tax, net_monthly_salary, weekly_pay


def test_weekly_pay():
    assert weekly_pay(20, 38) == 760.0
    assert weekly_pay(20, 40) == 800.0
    assert weekly_pay(20, 45) == 950.0
    with pytest.raises(ValueError):
        weekly_pay(20, -1)


def test_income_tax_brackets():
    assert income_tax(8_000) == 0.0
    assert income_tax(10_000) == 0.0
    assert income_tax(25_000) == 1_500.0
    assert income_tax(40_000) == 3_000.0
    assert income_tax(70_000) == 9_000.0
    assert income_tax(150_000) == 30_000.0


def test_net_monthly_salary():
    assert net_monthly_salary(70_000) == 5_083.33


def test_bonus():
    assert bonus(50_000, 5) == 7_500.0
    assert bonus(50_000, 4) == 5_000.0
    assert bonus(50_000, 3) == 2_500.0
    assert bonus(50_000, 2) == 0.0
    assert bonus(50_000, 1) == 0.0
    with pytest.raises(ValueError):
        bonus(50_000, 6)
    with pytest.raises(ValueError):
        bonus(50_000, 0)

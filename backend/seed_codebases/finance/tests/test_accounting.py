import pytest

from ledger.accounting import budget_variance, compound_interest, convert, straight_line_depreciation


def test_depreciation():
    assert straight_line_depreciation(10_000, 1_000, 3) == [7_000.0, 4_000.0, 1_000.0]
    with pytest.raises(ValueError):
        straight_line_depreciation(1, 0, 0)


def test_convert():
    assert convert(100, 0.92) == 92.0
    assert convert(1, 83.12345, 3) == 83.123
    with pytest.raises(ValueError):
        convert(1, 0)


def test_budget_variance():
    assert budget_variance(1100, 1000) == (10.0, "over")
    assert budget_variance(900, 1000) == (-10.0, "under")
    assert budget_variance(1000, 1000) == (0.0, "on-budget")
    with pytest.raises(ValueError):
        budget_variance(1, 0)


def test_compound_interest():
    assert compound_interest(1000, 12, 1) == 1126.83
    assert compound_interest(1000, 10, 2, periods_per_year=1) == 1210.0

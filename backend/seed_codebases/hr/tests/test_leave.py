from datetime import date

import pytest

from people.leave import (annual_leave_days, attendance_rate, in_probation, leave_balance, pipeline_conversion,
                          tenure_years)


def test_tenure_years():
    assert tenure_years(date(2020, 6, 15), date(2026, 6, 14)) == 5
    assert tenure_years(date(2020, 6, 15), date(2026, 6, 15)) == 6


def test_annual_leave_days():
    assert annual_leave_days(date(2024, 1, 1), date(2026, 1, 1)) == 22
    assert annual_leave_days(date(2000, 1, 1), date(2026, 1, 1)) == 30
    assert annual_leave_days(date(2016, 1, 1), date(2026, 1, 1)) == 30
    assert annual_leave_days(date(2017, 1, 1), date(2026, 1, 1)) == 29


def test_leave_balance():
    assert leave_balance(20, [2, 3]) == 15
    assert leave_balance(5, [5]) == 0
    with pytest.raises(ValueError):
        leave_balance(5, [3, 3])


def test_attendance_rate():
    assert attendance_rate(19, 20) == 95.0
    assert attendance_rate(0, 0) == 100.0


def test_in_probation():
    assert in_probation(date(2026, 1, 10), date(2026, 7, 9))
    assert not in_probation(date(2026, 1, 10), date(2026, 7, 10))
    assert not in_probation(date(2026, 1, 10), date(2026, 9, 1), months=6)
    assert in_probation(date(2026, 1, 10), date(2026, 9, 1), months=12)


def test_pipeline_conversion():
    assert pipeline_conversion([200, 50, 10, 2]) == [25.0, 20.0, 20.0]
    assert pipeline_conversion([0, 0]) == [0.0]

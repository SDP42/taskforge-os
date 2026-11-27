from datetime import date

import pytest

from contracts.terms import notice_deadline, renewal_date, risk_label, risk_score


def test_renewal_date():
    assert renewal_date(date(2026, 1, 15), 12) == date(2027, 1, 15)
    assert renewal_date(date(2026, 1, 31), 1) == date(2026, 2, 28)
    assert renewal_date(date(2026, 11, 30), 3) == date(2027, 2, 28)
    assert renewal_date(date(2026, 3, 10), 0) == date(2026, 3, 10)


def test_notice_deadline():
    assert notice_deadline(date(2027, 1, 15), 30) == date(2026, 12, 16)
    with pytest.raises(ValueError):
        notice_deadline(date(2027, 1, 1), -1)


def test_risk_score():
    assert risk_score([]) == 0
    assert risk_score(["auto_renewal", "auto_renewal"]) == 15
    assert risk_score(["unlimited_liability", "exclusivity"]) == 65
    assert risk_score(["unlimited_liability", "exclusivity", "no_termination", "auto_renewal"]) == 100
    assert risk_score(["unknown"]) == 0


def test_risk_label():
    assert risk_label(29) == "low"
    assert risk_label(30) == "medium"
    assert risk_label(59) == "medium"
    assert risk_label(60) == "high"

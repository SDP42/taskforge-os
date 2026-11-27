import pytest

from sourcing.vendors import approver_for, best_vendor, three_way_match, vendor_score


def test_vendor_score():
    assert vendor_score(10, 10, 10) == 10.0
    assert vendor_score(8, 6, 4) == 6.3
    with pytest.raises(ValueError):
        vendor_score(11, 1, 1)
    with pytest.raises(ValueError):
        vendor_score(1, -1, 1)


def test_best_vendor():
    assert best_vendor({"acme": 7.1, "zeta": 8.0, "beta": 8.0}) == "beta"
    assert best_vendor({}) is None


def test_approver_for():
    assert approver_for(999.99) == "auto"
    assert approver_for(1_000) == "manager"
    assert approver_for(10_000) == "manager"
    assert approver_for(10_000.01) == "director"
    assert approver_for(50_000) == "director"
    assert approver_for(50_001) == "cfo"


def test_three_way_match():
    assert three_way_match(10, 10, 10)
    assert not three_way_match(10, 9, 9)
    assert three_way_match(10, 9, 10, tolerance=1)
    assert not three_way_match(10, 10, 12, tolerance=1)

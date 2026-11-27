import pytest

from campaigns.metrics import (ab_test_z_score, budget_pacing, conversion_rate, cost_per_acquisition, ctr,
                               is_significant, roas)


def test_ctr():
    assert ctr(25, 1000) == 2.5
    assert ctr(0, 0) == 0.0


def test_conversion_rate():
    assert conversion_rate(3, 40) == 7.5
    assert conversion_rate(5, 0) == 0.0


def test_roas():
    assert roas(500, 125) == 4.0
    with pytest.raises(ValueError):
        roas(100, 0)


def test_cpa():
    assert cost_per_acquisition(300, 4) == 75.0
    assert cost_per_acquisition(300, 0) is None


def test_budget_pacing():
    assert budget_pacing(500, 3000, 15, 30) == "under"
    assert budget_pacing(1500, 3000, 15, 30) == "on-track"
    assert budget_pacing(1700, 3000, 15, 30) == "over"
    assert budget_pacing(1650, 3000, 15, 30) == "on-track"
    assert budget_pacing(1350, 3000, 15, 30) == "on-track"


def test_ab_z_score():
    z = ab_test_z_score(100, 1000, 130, 1000)
    assert z == 2.103
    assert ab_test_z_score(0, 10, 0, 10) == 0.0
    assert ab_test_z_score(130, 1000, 100, 1000) == -2.103


def test_is_significant():
    assert is_significant(2.1)
    assert is_significant(-1.96)
    assert not is_significant(1.5)

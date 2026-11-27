import pytest

from accounts.health import churn_risk, health_score, net_revenue_retention


def test_health_score():
    assert health_score(100, 100, 0) == 100
    assert health_score(0, -100, 5) == 0
    assert health_score(60, 20, 2) == 60
    assert health_score(80, 0, 1) == 71


def test_churn_risk():
    assert churn_risk(39, 60) == "critical"
    assert churn_risk(39, 61) == "high"
    assert churn_risk(40, 10) == "watch"
    assert churn_risk(69, 10) == "watch"
    assert churn_risk(70, 10) == "healthy"


def test_nrr():
    assert net_revenue_retention(10_000, 2_000, 500, 500) == 110.0
    assert net_revenue_retention(10_000, 0, 1_000, 1_000) == 80.0
    with pytest.raises(ValueError):
        net_revenue_retention(0, 1, 0, 0)

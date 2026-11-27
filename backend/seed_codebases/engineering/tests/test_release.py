import pytest

from devops.release import bump, can_deploy, error_budget_remaining, parse_semver


def test_parse_semver():
    assert parse_semver("v1.2.3") == (1, 2, 3)
    assert parse_semver("10.0.1") == (10, 0, 1)
    for bad in ["1.2", "1.2.x", "1.2.3.4"]:
        with pytest.raises(ValueError):
            parse_semver(bad)


def test_bump():
    assert bump("1.4.7", "major") == "2.0.0"
    assert bump("1.4.7", "minor") == "1.5.0"
    assert bump("1.4.7", "patch") == "1.4.8"
    with pytest.raises(ValueError):
        bump("1.0.0", "huge")


def test_error_budget():
    assert error_budget_remaining(99.9, 100_000, 50) == 50.0
    assert error_budget_remaining(99.0, 1_000, 15) == -50.0
    assert error_budget_remaining(100.0, 1_000, 0) == 0.0


def test_can_deploy():
    assert can_deploy(9, 0, 10)
    assert can_deploy(16, 3, 0.1)
    assert not can_deploy(17, 0, 10)
    assert not can_deploy(8, 0, 10)
    assert not can_deploy(10, 4, 10)
    assert not can_deploy(10, 1, 0)

import pytest

from roadmap.prioritize import adoption_rate, in_rollout, rank_features, rice


def test_rice():
    assert rice(1000, 2, 80, 4) == 400.0
    assert rice(500, 0.5, 50, 0.5) == 250.0
    with pytest.raises(ValueError):
        rice(1, 1, 1, 0)


def test_rank_features():
    assert rank_features({"dark-mode": 50, "sso": 90, "api": 90, "csv": 10}) == ["api", "sso", "dark-mode"]
    assert rank_features({"a": 1}, top=5) == ["a"]


def test_in_rollout():
    users = [f"u{i}" for i in range(1000)]
    share = sum(in_rollout(u, "new-checkout", 30) for u in users) / 1000
    assert 0.25 < share < 0.35
    assert not any(in_rollout(u, "x", 0) for u in users[:50])
    assert all(in_rollout(u, "x", 100) for u in users[:50])
    assert in_rollout("u7", "beta", 50) == in_rollout("u7", "beta", 50)
    with pytest.raises(ValueError):
        in_rollout("u", "f", 101)


def test_adoption_rate():
    assert adoption_rate(45, 60) == 75.0
    assert adoption_rate(0, 0) == 0.0

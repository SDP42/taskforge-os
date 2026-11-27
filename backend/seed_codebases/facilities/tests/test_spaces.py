import pytest

from workplace.spaces import can_book, energy_cost, overlaps, utilisation


def test_overlaps():
    assert overlaps((540, 600), (570, 630))
    assert not overlaps((540, 600), (600, 660))
    assert not overlaps((600, 660), (540, 600))
    assert overlaps((500, 700), (540, 600))


def test_can_book():
    existing = [(540, 600), (660, 720)]
    assert can_book(existing, (600, 660))
    assert not can_book(existing, (590, 610))
    assert not can_book(existing, (700, 700))
    assert not can_book([], (10, 5))


def test_utilisation():
    assert utilisation([(540, 600), (660, 720)], 480) == 25.0
    with pytest.raises(ValueError):
        utilisation([], 0)


def test_energy_cost():
    assert energy_cost(100, 20) == 15.6
    assert energy_cost(100, 100) == 30.0
    with pytest.raises(ValueError):
        energy_cost(10, 11)

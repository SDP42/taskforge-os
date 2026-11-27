import pytest

from analytics.stats import moving_average, pct_change, percentile, zscore_outliers


def test_moving_average():
    assert moving_average([1, 2, 3, 4], 2) == [1.5, 2.5, 3.5]
    assert moving_average([1, 2], 3) == []
    assert moving_average([5], 1) == [5.0]
    with pytest.raises(ValueError):
        moving_average([1], 0)


def test_percentile():
    assert percentile([1, 2, 3, 4, 5], 50) == 3.0
    assert percentile([1, 2, 3, 4], 50) == 2.5
    assert percentile([10, 20], 0) == 10.0
    assert percentile([10, 20], 100) == 20.0
    assert percentile([1, 2, 3, 4], 90) == 3.7
    with pytest.raises(ValueError):
        percentile([], 50)
    with pytest.raises(ValueError):
        percentile([1], 101)


def test_zscore_outliers():
    assert zscore_outliers([10, 10, 10, 10, 10, 10, 50]) == [6]
    assert zscore_outliers([1, 1, 1]) == []
    assert zscore_outliers([1]) == []
    assert zscore_outliers([0, 0, 0, 0, 10], threshold=1.9) == [4]
    assert zscore_outliers([0, 0, 0, 0, 10], threshold=2.0) == []


def test_pct_change():
    assert pct_change(200, 250) == 25.0
    assert pct_change(-50, -25) == 50.0
    assert pct_change(0, 10) is None

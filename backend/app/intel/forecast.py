"""Forecasting: Holt-Winters (additive, hand-rolled), gradient-boosted lag model, seasonal-naive baseline."""
from __future__ import annotations

import numpy as np
from sklearn.ensemble import HistGradientBoostingRegressor


def seasonal_naive(train: np.ndarray, horizon: int, period: int = 24) -> np.ndarray:
    return np.array([train[-period + (h % period)] for h in range(horizon)])


def holt_winters(train: np.ndarray, horizon: int, period: int = 24, alpha=0.3, beta=0.01, gamma=0.2) -> np.ndarray:
    level = train[:period].mean()
    trend = (train[period:2 * period].mean() - train[:period].mean()) / period
    season = list(train[:period] - level)
    for i, y in enumerate(train):
        s = season[i % period]
        prev = level
        level = alpha * (y - s) + (1 - alpha) * (level + trend)
        trend = beta * (level - prev) + (1 - beta) * trend
        season[i % period] = gamma * (y - level) + (1 - gamma) * s
    n = len(train)
    return np.array([level + (h + 1) * trend + season[(n + h) % period] for h in range(horizon)])


def _features(series: np.ndarray, idx: int, period: int = 24) -> list[float]:
    return [series[idx - 1], series[idx - 2], series[idx - period], series[idx - 2 * period],
            series[idx - period:idx].mean(), idx % period, (idx // period) % 7]


def gbm_forecast(train: np.ndarray, horizon: int, period: int = 24) -> np.ndarray:
    X = [_features(train, i) for i in range(2 * period, len(train))]
    y = train[2 * period:]
    model = HistGradientBoostingRegressor(max_iter=200, learning_rate=0.06, max_leaf_nodes=15, random_state=0)
    model.fit(X, y)
    hist = list(train)
    out = []
    for _ in range(horizon):
        arr = np.asarray(hist)
        pred = float(model.predict([_features(arr, len(arr))])[0])
        out.append(pred); hist.append(pred)
    return np.array(out)


def mape(actual: np.ndarray, pred: np.ndarray) -> float:
    mask = actual != 0
    return round(float(np.mean(np.abs((actual[mask] - pred[mask]) / actual[mask])) * 100), 2)


MODELS = {"seasonal_naive": seasonal_naive, "holt_winters": holt_winters, "gbm_lags": gbm_forecast}


def backtest(values: list[float], horizon: int = 24) -> dict:
    x = np.asarray(values, float)
    train, test = x[:-horizon], x[-horizon:]
    scores = {name: mape(test, fn(train, horizon)) for name, fn in MODELS.items()}
    return {"mape": scores, "best": min(scores, key=scores.get)}


def forecast(values: list[float], horizon: int = 24, model: str | None = None) -> dict:
    bt = backtest(values, horizon) if model is None else {"mape": {}, "best": model}
    chosen = model or bt["best"]
    pred = MODELS[chosen](np.asarray(values, float), horizon)
    resid_std = float(np.std(np.diff(values[-72:]))) if len(values) > 72 else 0.0
    return {"model": chosen, "backtest_mape": bt["mape"], "values": [round(float(v), 3) for v in pred],
            "lower": [round(float(v - 1.64 * resid_std), 3) for v in pred],
            "upper": [round(float(v + 1.64 * resid_std), 3) for v in pred]}

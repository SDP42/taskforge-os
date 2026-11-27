"""Pattern detection: robust z-score (MAD), CUSUM level-shift, IsolationForest, lagged driver correlation."""
from __future__ import annotations

import numpy as np
from sklearn.ensemble import IsolationForest


def seasonal_residual(values: np.ndarray, period: int = 24) -> np.ndarray:
    """Remove hour-of-cycle median profile so seasonality isn't flagged."""
    resid = values.astype(float).copy()
    for phase in range(period):
        idx = np.arange(phase, len(values), period)
        resid[idx] = values[idx] - np.median(values[idx])
    return resid


def robust_z(values: list[float], period: int = 24, threshold: float = 3.5) -> tuple[list[int], np.ndarray]:
    x = np.asarray(values, dtype=float)
    r = seasonal_residual(x / (np.median(x) or 1), period)
    mad = np.median(np.abs(r - np.median(r))) or 1e-9
    z = 0.6745 * (r - np.median(r)) / mad
    return [int(i) for i in np.where(np.abs(z) > threshold)[0]], z


def cusum_shift(values: list[float], k: float = 0.5, h: float = 8.0) -> list[int]:
    """Two-sided CUSUM on standardised seasonal residuals; returns change-point indexes."""
    x = np.asarray(values, dtype=float)
    r = seasonal_residual(x / (np.median(x) or 1))
    r = (r - r.mean()) / (r.std() or 1)
    pos = neg = 0.0
    points = []
    for i, v in enumerate(r):
        pos = max(0.0, pos + v - k)
        neg = max(0.0, neg - v - k)
        if pos > h or neg > h:
            points.append(i); pos = neg = 0.0
    return points


def isolation_forest(matrix: np.ndarray, contamination: float = 0.02, seed: int = 0) -> list[int]:
    """Multivariate anomalies across all KPIs at once (rows = hours)."""
    m = (matrix - matrix.mean(0)) / (matrix.std(0) + 1e-9)
    labels = IsolationForest(n_estimators=200, contamination=contamination, random_state=seed).fit_predict(m)
    return [int(i) for i in np.where(labels == -1)[0]]


def lagged_correlation(metric: list[float], driver: list[float], max_lag: int = 6) -> dict:
    x = seasonal_residual(np.asarray(metric, float))
    d = np.asarray(driver, float)
    best = {"lag": 0, "r": 0.0}
    for lag in range(0, max_lag + 1):
        a, b = (x[lag:], d[:len(d) - lag]) if lag else (x, d)
        if np.std(a) == 0 or np.std(b) == 0:
            continue
        r = float(np.corrcoef(a, b)[0, 1])
        if abs(r) > abs(best["r"]):
            best = {"lag": lag, "r": round(r, 3)}
    return best


def score_detection(predicted: list[int], truth: list[int], tolerance: int = 1) -> dict:
    """Event-tolerant precision/recall/F1 against injected ground-truth hours."""
    truth_set = set(truth)
    tp_pred = sum(1 for p in predicted if any(abs(p - t) <= tolerance for t in truth_set))
    tp_truth = sum(1 for t in truth_set if any(abs(p - t) <= tolerance for p in predicted))
    precision = tp_pred / len(predicted) if predicted else 0.0
    recall = tp_truth / len(truth_set) if truth_set else 0.0
    f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
    return {"precision": round(precision, 3), "recall": round(recall, 3), "f1": round(f1, 3)}

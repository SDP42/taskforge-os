"""Difficulty estimation.

v1 is a transparent weighted model over structural features (documented in docs/models/difficulty.md).
`calibrate()` fits a logistic model on observed solver outcomes (data/runs/*.json) when enough exist,
replacing the hand weights with learned ones.
"""
from __future__ import annotations

import difflib
import json
import math

from app.config import DATA_DIR, RUNS_DIR

LINE_BASE = {"excavation": 0.35, "mutation": 0.25, "blueprint": 0.45, "higher-order": 0.6,
             # Phase 3 task families
             "merge-conflict": 0.5, "flaky": 0.45, "pipeline": 0.3, "legacy": 0.4, "datapipe": 0.4, "a11y": 0.3, "bharat": 0.35, "upgrade": 0.5}
OPERATOR_SUBTLETY = {"cmp_flip": 0.25, "const_shift": 0.15, "logic_swap": 0.2, "arith_swap": 0.1,
                     "bool_negate": 0.05, "return_none": 0.0}
FEATURES = ["line_base", "diff_lines", "complexity", "f2p", "subtlety", "loc"]
WEIGHTS_FILE = DATA_DIR / "difficulty_weights.json"
DEFAULT_WEIGHTS = {"bias": -2.4, "line_base": 2.2, "diff_lines": 0.08, "complexity": 0.28, "f2p": -0.12,
                   "subtlety": 2.5, "loc": 0.03}


def diff_size(a: str, b: str) -> int:
    return sum(1 for ln in difflib.unified_diff(a.splitlines(), b.splitlines(), lineterm="", n=0)
               if ln.startswith(("+", "-")) and not ln.startswith(("+++", "---")))


def features(line: str, kind: str, starter: str, solution: str, complexity: int, loc: int, f2p: int) -> dict:
    return {"line_base": LINE_BASE[line], "diff_lines": diff_size(starter, solution), "complexity": complexity,
            "f2p": f2p, "subtlety": OPERATOR_SUBTLETY.get(kind, 0.1), "loc": loc}


def _weights() -> dict:
    if WEIGHTS_FILE.exists():
        return json.loads(WEIGHTS_FILE.read_text(encoding="utf-8"))["weights"]
    return DEFAULT_WEIGHTS


def score(feats: dict) -> dict:
    w = _weights()
    z = w["bias"] + sum(w[k] * feats[k] for k in FEATURES)
    s = 1 / (1 + math.exp(-z))
    bucket = "easy" if s < 0.33 else "medium" if s < 0.66 else "hard"
    return {"score": round(s, 3), "bucket": bucket, "features": feats}


def calibrate(min_samples: int = 30) -> dict:
    """Fit P(solver fails | features) with logistic regression on recorded solver outcomes."""
    from sklearn.linear_model import LogisticRegression
    from sklearn.model_selection import cross_val_score

    X, y = [], []
    for path in RUNS_DIR.glob("*.json"):
        run = json.loads(path.read_text(encoding="utf-8"))
        for r in run.get("results", []):
            if "features" in r:
                X.append([r["features"][k] for k in FEATURES]); y.append(0 if r["solved"] else 1)
    if len(X) < min_samples or len(set(y)) < 2:
        return {"calibrated": False, "samples": len(X), "reason": "not enough labelled outcomes"}
    model = LogisticRegression(max_iter=1000)
    acc = cross_val_score(model, X, y, cv=min(5, len(X) // 5 or 2)).mean()
    model.fit(X, y)
    weights = {"bias": float(model.intercept_[0]), **{k: float(v) for k, v in zip(FEATURES, model.coef_[0])}}
    WEIGHTS_FILE.write_text(json.dumps({"weights": weights, "cv_accuracy": acc, "samples": len(X)}, indent=2), encoding="utf-8", newline="\n")
    return {"calibrated": True, "samples": len(X), "cv_accuracy": round(float(acc), 3), "weights": weights}

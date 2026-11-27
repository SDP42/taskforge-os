"""Data for the visual evidence suite (backlog F1, F7, F12, F13, F14)."""
from __future__ import annotations

import hashlib
import json
import math

import numpy as np

from app.config import DATA_DIR
from app.factory import store
from app.factory.sandbox import run_tests

GALAXY = DATA_DIR / "galaxy.json"


# ---------------------------------------------------------------- F12 Test LED wall
def led_wall(task_id: str) -> dict:
    t = store.load(task_id)
    starter = run_tests(t["department"], t["starter_files"])
    oracle = run_tests(t["department"], {**t["starter_files"], **t["solution_files"]})
    tests = sorted(set(oracle.passed) | set(oracle.failed) | set(starter.passed) | set(starter.failed))
    f2p = set(t["tests"]["fail_to_pass"])
    return {"task_id": task_id, "title": t["title"],
            "tests": [{"id": x, "name": x.split("::")[-1], "file": x.split("::")[0], "f2p": x in f2p,
                       "starter": x in starter.passed, "oracle": x in oracle.passed,
                       "message": (starter.messages.get(x) or "").splitlines()[0] if starter.messages.get(x) else ""} for x in tests],
            "starter_ms": starter.duration_ms, "oracle_ms": oracle.duration_ms}


# ---------------------------------------------------------------- F13 Repeatability proof (two real runs)
def _tree(hashes: list[str]) -> list[list[str]]:
    levels = [hashes[:]]
    while len(levels[-1]) > 1:
        cur = levels[-1] + ([levels[-1][-1]] if len(levels[-1]) % 2 else [])
        levels.append([hashlib.sha256((cur[i] + cur[i + 1]).encode()).hexdigest() for i in range(0, len(cur), 2)])
    return levels


def repeatability_runs(seed: int = 42, log=print) -> dict:
    from app.factory.pipeline import generate
    depts = ["sales", "hr", "finance", "support"]
    runs = []
    for k in (1, 2):
        log(f"run {k}: generating seed={seed} …")
        out = generate(seed, 8, depts, log=lambda _: None)
        ts = sorted(out["tasks"], key=lambda t: t["id"])
        runs.append({"ids": [t["id"] for t in ts], "levels": _tree([t["content_hash"] for t in ts]),
                     "elapsed_s": out["manifest"]["elapsed_s"]})
        log(f"run {k}: root {runs[-1]['levels'][-1][0][:16]}… ({len(ts)} tasks)")
    other = generate(seed + 1, 8, depts, log=lambda _: None)
    ots = sorted(other["tasks"], key=lambda t: t["id"])
    diff = {"ids": [t["id"] for t in ots], "levels": _tree([t["content_hash"] for t in ots])}
    log(f"control seed {seed + 1}: root {diff['levels'][-1][0][:16]}…")
    return {"seed": seed, "run1": runs[0], "run2": runs[1], "control": diff,
            "identical": runs[0]["levels"][-1] == runs[1]["levels"][-1],
            "control_differs": diff["levels"][-1] != runs[0]["levels"][-1]}


# ---------------------------------------------------------------- F14 Diversity galaxy
def galaxy(refresh: bool = False) -> dict:
    tasks = sorted(store.load_all(), key=lambda t: t["id"])
    key = hashlib.sha256("".join(t["content_hash"] for t in tasks).encode()).hexdigest()
    if GALAXY.exists() and not refresh:
        cached = json.loads(GALAXY.read_text())
        if cached.get("key") == key:
            return cached
    from sklearn.cluster import KMeans
    from sklearn.decomposition import PCA
    from app.ml.models import embed
    texts = [f"{t['title']}. {t['requirements']['markdown'][:600]}" for t in tasks]
    X = embed(texts)
    method = "bge-small-en-v1.5 + PCA(3)"
    if X is None:
        from sklearn.feature_extraction.text import TfidfVectorizer
        X = TfidfVectorizer(sublinear_tf=True).fit_transform(texts).toarray()
        method = "tfidf + PCA(3)"
    P = PCA(n_components=3, random_state=0).fit_transform(X)
    P = (P - P.mean(0)) / (P.std(0) + 1e-9)
    labels = KMeans(n_clusters=min(8, len(tasks)), n_init=10, random_state=0).fit_predict(X)
    sims = X @ X.T if isinstance(X, np.ndarray) else None
    pairs = []
    if sims is not None:
        n = len(tasks)
        for i in range(n):
            for j in range(i + 1, n):
                if sims[i, j] > 0.965:
                    pairs.append([tasks[i]["id"], tasks[j]["id"], round(float(sims[i, j]), 3)])
        iu = np.triu_indices(n, 1)
        mean_sim = round(float(sims[iu].mean()), 3)
    else:
        mean_sim = None
    out = {"key": key, "method": method, "mean_cosine": mean_sim, "binaries": pairs[:40],
           "stars": [{"id": t["id"], "title": t["title"], "department": t["department"], "line": t["line"],
                      "difficulty": t["difficulty"]["score"], "bucket": t["difficulty"]["bucket"], "cluster": int(c),
                      "pos": [round(float(v), 3) for v in p], "skills": t["skills"]} for t, p, c in zip(tasks, P, labels)]}
    GALAXY.write_text(json.dumps(out))
    return out


# ---------------------------------------------------------------- F1 Capability frontier (1-PL IRT view)
def frontier() -> dict:
    """Terrain: x/y from the galaxy's first two axes, height = difficulty b (logit of difficulty score).
    Ability θ for each known solver from arena runs (1-PL Rasch fit by grid search)."""
    g = galaxy()
    from app.extras import _runs
    b = {s["id"]: math.log((s["difficulty"] + 1e-3) / (1 - s["difficulty"] + 1e-3)) for s in g["stars"]}
    thetas = {}
    for run in _runs():
        res = [(b[r["task_id"]], r["solved"]) for r in run["results"] if r["task_id"] in b]
        if not res:
            continue
        best, ll_best = 0.0, -1e18
        for th in np.linspace(-6, 6, 241):
            ll = sum(math.log(1 / (1 + math.exp(-(th - bb))) if s else 1 - 1 / (1 + math.exp(-(th - bb))) + 1e-12) for bb, s in res)
            if ll > ll_best:
                best, ll_best = th, ll
        thetas[run["solver"]] = round(float(best), 2)
    return {"tasks": [{"id": s["id"], "x": s["pos"][0], "y": s["pos"][1], "b": round(b[s["id"]], 3), "department": s["department"],
                       "title": s["title"], "skills": s["skills"]} for s in g["stars"]],
            "solvers": thetas, "b_range": [round(min(b.values()), 2), round(max(b.values()), 2)]}

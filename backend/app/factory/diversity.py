"""Diversity analytics: embeddings, similarity, near-duplicate rejection, clustering, 3D projection."""
from __future__ import annotations

import numpy as np
from sklearn.cluster import KMeans
from sklearn.decomposition import TruncatedSVD
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity


def _text(task: dict) -> str:
    return f"{task['title']} {task['requirements']['markdown']} {' '.join(task['skills'])} {task['department']}"


def embed(tasks: list[dict]):
    vec = TfidfVectorizer(sublinear_tf=True, ngram_range=(1, 2), min_df=1, stop_words="english")
    return vec.fit_transform([_text(t) for t in tasks])


def near_duplicates(tasks: list[dict], threshold: float = 0.9) -> set[int]:
    """Indexes to drop so no remaining pair exceeds `threshold` cosine similarity (keeps earliest)."""
    if len(tasks) < 2:
        return set()
    sim = cosine_similarity(embed(tasks))
    drop: set[int] = set()
    for i in range(len(tasks)):
        if i in drop:
            continue
        for j in range(i + 1, len(tasks)):
            if j not in drop and sim[i, j] > threshold:
                drop.add(j)
    return drop


def report(tasks: list[dict], clusters: int = 8) -> dict:
    if len(tasks) < 3:
        return {"count": len(tasks)}
    X = embed(tasks)
    sim = cosine_similarity(X)
    iu = np.triu_indices(len(tasks), 1)
    pair = sim[iu]
    k = min(clusters, len(tasks) - 1)
    labels = KMeans(n_clusters=k, n_init=10, random_state=0).fit_predict(X)
    coords = TruncatedSVD(n_components=3, random_state=0).fit_transform(X)
    coords = (coords - coords.mean(0)) / (coords.std(0) + 1e-9)
    hist, edges = np.histogram(pair, bins=10, range=(0, 1))
    top = np.argsort(-pair)[:5]
    return {
        "count": len(tasks), "mean_similarity": round(float(pair.mean()), 4), "max_similarity": round(float(pair.max()), 4),
        "p95_similarity": round(float(np.percentile(pair, 95)), 4),
        "histogram": {"counts": hist.tolist(), "edges": [round(e, 2) for e in edges.tolist()]},
        "most_similar_pairs": [{"a": tasks[iu[0][i]]["id"], "b": tasks[iu[1][i]]["id"], "similarity": round(float(pair[i]), 3)} for i in top],
        "clusters": {t["id"]: int(l) for t, l in zip(tasks, labels)},
        "projection": {t["id"]: [round(float(v), 3) for v in c] for t, c in zip(tasks, coords)},
        "unique_skills": sorted({s for t in tasks for s in t["skills"]}),
    }

"""Retrieval-augmented context: a TF-IDF index over function-level code chunks.

Used to (a) enrich task requirements with related code and (b) build solver prompts.
Pluggable: swap `_vectorizer` for a sentence-transformers / code embedding model when available.
"""
from __future__ import annotations

from functools import lru_cache

from sklearn.feature_extraction.text import TfidfVectorizer

from app.config import BUILTIN_DEPARTMENTS
from app.factory.scanner import scan_department


@lru_cache(maxsize=8)
def _index(depts: tuple[str, ...] = BUILTIN_DEPARTMENTS):
    """One index over the seed departments (what generated tasks use — so importing a repo never changes their
    "related" field or the batch hash), and a separate small index per imported repo."""
    chunks = []
    for dept in depts:
        for f in scan_department(dept):
            chunks.append({"department": dept, "module": f.module, "name": f.name, "text": f.source,
                           "doc": f.docstring})
    vec = TfidfVectorizer(token_pattern=r"[A-Za-z_][A-Za-z0-9_]+", sublinear_tf=True, ngram_range=(1, 2))
    matrix = vec.fit_transform([c["name"].replace("_", " ") + " " + c["doc"] + " " + c["text"] for c in chunks])
    return chunks, vec, matrix


def retrieve(query: str, k: int = 3, department: str | None = None, exclude: str | None = None) -> list[dict]:
    chunks, vec, matrix = _index(BUILTIN_DEPARTMENTS if department is None or department in BUILTIN_DEPARTMENTS else (department,))
    scores = (matrix @ vec.transform([query]).T).toarray().ravel()
    # Rank by score rounded to 6 places, ties broken by module then name. numpy argsort (quicksort) resolved ties and
    # 1e-12 float noise differently across platforms/BLAS builds, which changed the "related" field and with it
    # the content hash of the same seeded task on Windows vs Linux.
    order = sorted(range(len(chunks)), key=lambda i: (-round(float(scores[i]), 6), chunks[i]["module"], chunks[i]["name"]))
    out = []
    for i in order:
        c = chunks[i]
        if department and c["department"] != department:
            continue
        if exclude and c["name"] == exclude:
            continue
        out.append({**c, "score": round(float(scores[i]), 4)})
        if len(out) >= k:
            break
    return out

"""Pre-trained model hub with graceful fallbacks.

* Embeddings: BAAI/bge-small-en-v1.5 via fastembed (ONNX, CPU, ~67 MB) — intent routing + semantic RAG.
* Sentiment:  VADER (rule-based model pre-trained on social-media lexicon) — news / headline sentiment.
If a model cannot load (offline, no wheel), callers fall back to TF-IDF / lexicon methods.
"""
from __future__ import annotations

import os
import threading
from functools import lru_cache

import numpy as np

_lock = threading.Lock()
DISABLED = os.getenv("TASKFORGE_NO_PRETRAINED", "0") == "1"
EMBED_THREADS = int(os.getenv("TASKFORGE_EMBED_THREADS", "2"))


@lru_cache(maxsize=1)
def embedder():
    if DISABLED:
        return None
    try:
        from fastembed import TextEmbedding
        with _lock:
            # cap ONNX runtime threads: by default it takes every core and the laptop stalls during embedding
            return TextEmbedding("BAAI/bge-small-en-v1.5", threads=EMBED_THREADS)
    except Exception:  # noqa: BLE001
        return None


def embed(texts: list[str]) -> np.ndarray | None:
    model = embedder()
    if model is None:
        return None
    vecs = np.array(list(model.embed(texts)), dtype=np.float32)
    return vecs / (np.linalg.norm(vecs, axis=1, keepdims=True) + 1e-9)


@lru_cache(maxsize=1)
def _vader():
    if DISABLED:
        return None
    try:
        from vaderSentiment.vaderSentiment import SentimentIntensityAnalyzer
        return SentimentIntensityAnalyzer()
    except Exception:  # noqa: BLE001
        return None


def sentiment(text: str) -> float | None:
    v = _vader()
    return None if v is None else round(v.polarity_scores(text)["compound"], 3)


def status() -> dict:
    return {"embeddings": "BAAI/bge-small-en-v1.5" if embedder() is not None else "tfidf-fallback",
            "sentiment": "vader" if _vader() is not None else "lexicon-fallback"}

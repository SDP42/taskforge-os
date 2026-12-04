"""Evidence Bus — one typed event stream every feature reports to (Beyond the Factory, Phase 0).

Event = {id, type, severity, title, seed, hashes, data, at}. Kept in memory (last 500) and mirrored to
data/bus.jsonl so the Command Center timeline survives restarts. Streamed to the UI via /api/stream.
"""
from __future__ import annotations

import hashlib
import json
import threading
import time
from collections import deque

from app.config import DATA_DIR

LOG = DATA_DIR / "bus.jsonl"
SEVERITIES = ("info", "success", "warn", "error")
_lock = threading.Lock()
_events: deque = deque(maxlen=500)


def _load() -> None:
    if LOG.exists():
        for line in LOG.read_text(encoding="utf-8").splitlines()[-500:]:
            try:
                _events.append(json.loads(line))
            except json.JSONDecodeError:
                continue


_load()


def emit(type_: str, title: str, severity: str = "info", seed: int | str | None = None,
         hashes: list[str] | None = None, data: dict | None = None) -> dict:
    if severity not in SEVERITIES:
        raise ValueError(f"severity must be one of {SEVERITIES}")
    if not type_ or not title:
        raise ValueError("type and title are required")
    at = time.time()
    ev = {"id": hashlib.sha1(f"{type_}:{title}:{at}".encode()).hexdigest()[:12], "type": type_, "severity": severity,
          "title": title, "seed": seed, "hashes": hashes or [], "data": data or {}, "at": at}
    with _lock:
        _events.append(ev)
        with LOG.open("a") as f:
            f.write(json.dumps(ev) + "\n")
    return ev


def recent(limit: int = 50, type_: str | None = None) -> list[dict]:
    with _lock:
        evs = [e for e in _events if not type_ or e["type"] == type_]
    return list(reversed(evs))[:limit]

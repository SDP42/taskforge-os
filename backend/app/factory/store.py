"""JSON task store."""
from __future__ import annotations

import json
from pathlib import Path

from app.config import DATA_DIR, TASKS_DIR

MANIFEST = DATA_DIR / "manifest.json"


def save_batch(tasks: list[dict], manifest: dict) -> None:
    for old in TASKS_DIR.glob("*.json"):
        old.unlink()
    for t in tasks:
        (TASKS_DIR / f"{t['id']}.json").write_text(json.dumps(t, indent=2, sort_keys=True))
    MANIFEST.write_text(json.dumps(manifest, indent=2, sort_keys=True))


def load_all() -> list[dict]:
    return [json.loads(p.read_text()) for p in sorted(TASKS_DIR.glob("*.json"))]


def load(task_id: str) -> dict | None:
    p: Path = TASKS_DIR / f"{task_id}.json"
    return json.loads(p.read_text()) if p.exists() else None


def manifest() -> dict:
    return json.loads(MANIFEST.read_text()) if MANIFEST.exists() else {}


def add(task: dict) -> None:
    """Persist a single task produced outside a batch (e.g. by a live mission)."""
    (TASKS_DIR / f"{task['id']}.json").write_text(json.dumps(task, indent=2, sort_keys=True))

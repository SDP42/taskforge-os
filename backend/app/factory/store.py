"""JSON task store."""
from __future__ import annotations

import json
from pathlib import Path

from app.config import DATA_DIR, TASKS_DIR

MANIFEST = DATA_DIR / "manifest.json"


BATCH_LINES = ("mutation", "excavation", "blueprint")


def save_batch(tasks: list[dict], manifest: dict) -> None:
    """Replace the seeded batch. Only tasks the batch owns are removed — the three batch lines in the batch's
    departments; tasks from other lines, imported repos and live missions stay in the store."""
    depts = set(manifest.get("departments") or {t["department"] for t in tasks})
    for old in TASKS_DIR.glob("*.json"):
        try:
            t = json.loads(old.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        if t.get("department") in depts and t.get("line") in BATCH_LINES:
            old.unlink()
    for t in tasks:
        (TASKS_DIR / f"{t['id']}.json").write_text(json.dumps(t, indent=2, sort_keys=True), encoding="utf-8", newline="\n")
    MANIFEST.write_text(json.dumps(manifest, indent=2, sort_keys=True), encoding="utf-8", newline="\n")


def load_all() -> list[dict]:
    return [json.loads(p.read_text(encoding="utf-8")) for p in sorted(TASKS_DIR.glob("*.json"))]


def load(task_id: str) -> dict | None:
    p: Path = TASKS_DIR / f"{task_id}.json"
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else None


def manifest() -> dict:
    return json.loads(MANIFEST.read_text(encoding="utf-8")) if MANIFEST.exists() else {}


_NOT_CONTENT = {"validation", "generated_at", "id", "content_hash", "mission"}


def fingerprint(task: dict) -> str:
    """What the task *is*, ignoring who produced it and when (mission id, validation timings, id/hash)."""
    import hashlib
    body = {k: v for k, v in task.items() if k not in _NOT_CONTENT}
    req = body.get("requirements")
    if isinstance(req, dict) and isinstance(req.get("related"), list):   # retrieval scores drift with the index; the links do not
        body["requirements"] = {**req, "related": [{k: v for k, v in r.items() if k != "score"} if isinstance(r, dict) else r for r in req["related"]]}
    return hashlib.sha256(json.dumps(body, sort_keys=True).encode()).hexdigest()


def duplicates(tasks: list[dict] | None = None) -> list[list[str]]:
    """Groups of task ids that are the same task under different ids (e.g. one mutant mined by several missions)."""
    groups: dict[str, list[str]] = {}
    for t in tasks if tasks is not None else load_all():
        groups.setdefault(fingerprint(t), []).append(t["id"])
    return [ids for ids in groups.values() if len(ids) > 1]


def add(task: dict) -> str:
    """Persist a single task produced outside a batch (e.g. by a live mission). If the same task is already in the
    store (a mission re-mining the same mutant), nothing is written and `task` takes the existing id and hash, so
    callers that read task["id"] afterwards point at the stored copy. Returns the stored id."""
    fp = fingerprint(task)
    for p in sorted(TASKS_DIR.glob("*.json")):
        try:
            old = json.loads(p.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        if old.get("id") != task.get("id") and fingerprint(old) == fp:
            task["id"], task["content_hash"] = old["id"], old.get("content_hash", task.get("content_hash"))
            return old["id"]
    (TASKS_DIR / f"{task['id']}.json").write_text(json.dumps(task, indent=2, sort_keys=True), encoding="utf-8", newline="\n")
    return task["id"]

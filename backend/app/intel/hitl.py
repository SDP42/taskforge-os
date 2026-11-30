"""Human-in-the-loop approval queue with an append-only audit log."""
from __future__ import annotations

import json
import threading
import time

from app.config import DATA_DIR

AUDIT = DATA_DIR / "audit.log"
_lock = threading.Lock()
QUEUE: dict[str, dict] = {}


def audit(event: str, **data) -> None:
    with _lock, AUDIT.open("a") as f:
        f.write(json.dumps({"at": time.time(), "event": event, **data}) + "\n")


def enqueue(item: dict) -> None:
    with _lock:
        if item["id"] in QUEUE and QUEUE[item["id"]]["status"] != "pending":
            return
        QUEUE.setdefault(item["id"], {**item, "status": "pending", "queued_at": time.time()})
    audit("queued", id=item["id"], title=item["title"])


def decide(item_id: str, approve: bool, actor: str = "operator", note: str = "") -> dict | None:
    with _lock:
        item = QUEUE.get(item_id)
        if not item or item["status"] != "pending":
            return item
        item.update(status="approved" if approve else "rejected", decided_at=time.time(), actor=actor, note=note)
    audit("decided", id=item_id, approve=approve, actor=actor, note=note)
    try:
        from app import bus
        bus.emit("hitl.decision", f"{'Approved' if approve else 'Rejected'}: {item['title']}", "success" if approve else "warn",
                 data={"actor": actor, "mission": item.get("mission")})
    except Exception:  # noqa: BLE001
        pass
    return item


def pending() -> list[dict]:
    return sorted((i for i in QUEUE.values() if i["status"] == "pending"), key=lambda i: -i["priority"])


def history(limit: int = 50) -> list[dict]:
    return sorted((i for i in QUEUE.values() if i["status"] != "pending"), key=lambda i: -i.get("decided_at", 0))[:limit]

"""In-process job runner for long factory/evaluation jobs with streaming logs."""
from __future__ import annotations

import threading
import time
import uuid
from typing import Callable

JOBS: dict[str, dict] = {}


def submit(kind: str, fn: Callable[[Callable[[str], None]], dict]) -> dict:
    job_id = uuid.uuid4().hex[:10]
    job = {"id": job_id, "kind": kind, "status": "running", "logs": [], "result": None, "started": time.time()}
    JOBS[job_id] = job

    def log(line: str) -> None:
        job["logs"].append(line)

    def run() -> None:
        try:
            job["result"] = fn(log)
            job["status"] = "done"
        except Exception as exc:  # noqa: BLE001
            job["status"] = "error"
            log(f"✗ {exc}")
        job["finished"] = time.time()

    threading.Thread(target=run, daemon=True).start()
    return job

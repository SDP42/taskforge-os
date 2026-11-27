"""Solvers under evaluation: oracle (upper bound), null (lower bound) and an optional LLM agent."""
from __future__ import annotations

import difflib
import re

import httpx

from app.config import ANTHROPIC_API_KEY, ANTHROPIC_MODEL
from app.factory.rag import retrieve
from app.factory.sandbox import run_tests
from app.factory.scanner import codebase_files


def oracle(task: dict) -> dict[str, str | None]:
    return task["solution_files"]


def null(task: dict) -> dict[str, str | None]:
    return {}


def llm(task: dict) -> dict[str, str | None]:
    """Single-shot LLM solver with RAG context. Returns full replacement file contents."""
    if not ANTHROPIC_API_KEY:
        raise RuntimeError("ANTHROPIC_API_KEY not set")
    files = {**codebase_files(task["department"]), **task["starter_files"]}
    target = task["target_files"][0]
    ctx = retrieve(task["title"] + " " + task["requirements"]["markdown"], k=3, department=task["department"])
    visible_tests = {k: v for k, v in files.items() if k.startswith("tests/") and k not in task["starter_files"]}
    prompt = (
        f"You are fixing a Python codebase.\n\nTASK:\n{task['requirements']['markdown']}\n\n"
        f"TARGET FILE `{target}` (current content):\n```python\n{files.get(target, '')}\n```\n\n"
        + "RELATED CODE:\n" + "\n".join(f"```python\n{c['text']}\n```" for c in ctx)
        + "\n\nRespond with ONLY the complete new content of the target file in one ```python block."
    )
    resp = httpx.post("https://api.anthropic.com/v1/messages", timeout=120, headers={
        "x-api-key": ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json"},
        json={"model": ANTHROPIC_MODEL, "max_tokens": 4000, "messages": [{"role": "user", "content": prompt}]})
    resp.raise_for_status()
    text = "".join(b.get("text", "") for b in resp.json()["content"])
    m = re.search(r"```python\n(.*?)```", text, re.S)
    _ = visible_tests
    return {target: (m.group(1) if m else text)}


SOLVERS = {"oracle": oracle, "null": null, "llm": llm}


def evaluate(task: dict, solver: str) -> dict:
    try:
        patch = SOLVERS[solver](task)
    except Exception as exc:  # noqa: BLE001
        return {"task_id": task["id"], "solver": solver, "solved": False, "error": str(exc)[:300],
                "features": task["difficulty"]["features"]}
    run = run_tests(task["department"], {**task["starter_files"], **patch})
    passed = set(run.passed)
    f2p = task["tests"]["fail_to_pass"]; p2p = task["tests"]["pass_to_pass"]
    f2p_ok = sum(t in passed for t in f2p); p2p_ok = sum(t in passed for t in p2p)
    target = task["target_files"][0]
    sim = difflib.SequenceMatcher(None, (patch.get(target) or task["starter_files"].get(target) or ""),
                                  task["solution_files"].get(target) or "").ratio()
    return {"task_id": task["id"], "solver": solver, "solved": f2p_ok == len(f2p) and p2p_ok == len(p2p),
            "hybrid_score": round(0.8 * (f2p_ok / max(len(f2p), 1)) + 0.2 * sim, 3), "oracle_similarity": round(sim, 3),
            "f2p": f"{f2p_ok}/{len(f2p)}", "p2p": f"{p2p_ok}/{len(p2p)}", "duration_ms": run.duration_ms,
            "features": task["difficulty"]["features"], "department": task["department"], "line": task["line"]}

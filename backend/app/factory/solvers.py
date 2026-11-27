"""Solvers under evaluation: oracle (upper bound), null (lower bound) and an optional LLM agent."""
from __future__ import annotations

import difflib
import re
import threading
import time

import httpx

from app.config import ANTHROPIC_API_KEY, ANTHROPIC_MODEL
from app.factory.rag import retrieve
from app.factory.sandbox import run_tests
from app.factory.scanner import codebase_files


_usage = threading.local()


def _record_usage(prompt_tokens: int, completion_tokens: int, usd: float = 0.0) -> None:
    _usage.v = {"prompt_tokens": prompt_tokens, "completion_tokens": completion_tokens, "usd": usd}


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
    js = resp.json()
    u = js.get("usage", {})
    _record_usage(u.get("input_tokens", 0), u.get("output_tokens", 0), u.get("input_tokens", 0) * 3e-6 + u.get("output_tokens", 0) * 15e-6)
    text = "".join(b.get("text", "") for b in js["content"])
    m = re.search(r"```python\n(.*?)```", text, re.S)
    _ = visible_tests
    return {target: (m.group(1) if m else text)}


# ---------------------------------------------------------------- B40 Local Model Hub (OpenAI-compatible)
import os  # noqa: E402

LOCAL_BASE = os.getenv("LOCAL_LLM_BASE_URL", "http://localhost:11434/v1")
LOCAL_MODEL = os.getenv("LOCAL_LLM_MODEL", "qwen2.5-coder:7b")


def local_status() -> dict:
    try:
        r = httpx.get(LOCAL_BASE.replace("/v1", "") + "/api/tags", timeout=2)
        models = [m["name"] for m in r.json().get("models", [])]
        return {"available": True, "base_url": LOCAL_BASE, "models": models, "selected": LOCAL_MODEL}
    except Exception as exc:  # noqa: BLE001
        return {"available": False, "base_url": LOCAL_BASE, "selected": LOCAL_MODEL,
                "hint": "Install Ollama (MIT) and run `ollama pull qwen2.5-coder:7b` (Apache-2.0) to benchmark a local model offline.",
                "error": str(exc)[:80]}


def local_llm(task: dict) -> dict[str, str | None]:
    """Any OpenAI-compatible endpoint (Ollama, LM Studio, vLLM). Zero API spend, no data leaves the machine."""
    files = {**codebase_files(task["department"]), **task["starter_files"]}
    target = task["target_files"][0]
    prompt = (f"Fix this Python file so the task is solved.\n\nTASK:\n{task['requirements']['markdown']}\n\n"
              f"FILE `{target}`:\n```python\n{files.get(target, '')}\n```\nReturn ONLY the full corrected file in one ```python block.")
    st = local_status()
    model = LOCAL_MODEL if LOCAL_MODEL in st.get("models", []) else (st.get("models") or [LOCAL_MODEL])[0]
    r = httpx.post(f"{LOCAL_BASE}/chat/completions", timeout=300,
                   json={"model": model, "temperature": 0.2, "messages": [{"role": "user", "content": prompt}]})
    r.raise_for_status()
    js = r.json(); u = js.get("usage", {})
    _record_usage(u.get("prompt_tokens", 0), u.get("completion_tokens", 0), 0.0)
    text = js["choices"][0]["message"]["content"]
    m = re.search(r"```python\n(.*?)```", text, re.S)
    return {target: (m.group(1) if m else text)}


# ---------------------------------------------------------------- heuristic repair agents (no LLM, deterministic)
def _reverter(budget: int):
    """Search-based repair agent: tries single-token operator/constant edits on the target file (nearest lines first)
    and keeps the first patch that makes the repo's own test-suite pass. Like an agent that can run tests,
    but with a fixed search budget — so different budgets give genuinely different abilities."""
    def solve(task: dict) -> dict[str, str | None]:
        from app.factory.lines.mutation import CMP_SWAP, apply_edit, find_edits
        target = task["target_files"][0]
        src = {**codebase_files(task["department"]), **task["starter_files"]}.get(target)
        if not src or task["line"] == "blueprint":
            return {}
        edits = find_edits(src, 1, len(src.splitlines()))
        inverse = {v[0]: v[1] for v in CMP_SWAP.values()}
        ordered = sorted(edits, key=lambda e: (e.operator != "cmp_flip", e.operator == "const_shift", e.line))
        tried = 0
        for e in ordered:
            if tried >= budget:
                break
            if e.operator == "const_shift":   # inverse of +1 is −1
                try:
                    v = float(e.original)
                    e.replacement = repr(int(v) - 1) if e.original.lstrip("-").isdigit() else repr(round(v / 1.1, 4))
                except ValueError:
                    continue
            elif e.operator == "cmp_flip":
                e.replacement = inverse.get(e.original, e.replacement)
            tried += 1
            cand = apply_edit(src, e)
            run = run_tests(task["department"], {**task["starter_files"], target: cand})
            if run.ok:
                return {target: cand}
        return {}
    solve.__name__ = f"reverter{budget}"
    return solve


# ---------------------------------------------------------------- agentic solver with test feedback (deep-dive #20)
_traj = threading.local()


def local_agent(task: dict, max_steps: int = 3) -> dict[str, str | None]:
    """Propose → run tests → read failures → revise. Records a trajectory of every step."""
    files = {**codebase_files(task["department"]), **task["starter_files"]}
    target = task["target_files"][0]
    st = local_status()
    model = LOCAL_MODEL if LOCAL_MODEL in st.get("models", []) else (st.get("models") or [LOCAL_MODEL])[0]
    current = files.get(target, "")
    history = [{"role": "user", "content": (f"You are fixing a Python file. TASK:\n{task['requirements']['markdown']}\n\nFILE `{target}`:\n```python\n{current}\n```\n"
                                             "Reply with ONLY the full corrected file in one ```python block.")}]
    traj, tokens = [], [0, 0]
    for step in range(max_steps):
        r = httpx.post(f"{LOCAL_BASE}/chat/completions", timeout=300, json={"model": model, "temperature": 0.2, "messages": history})
        r.raise_for_status()
        js = r.json(); u = js.get("usage", {}); tokens[0] += u.get("prompt_tokens", 0); tokens[1] += u.get("completion_tokens", 0)
        text = js["choices"][0]["message"]["content"]
        m = re.search(r"```python\n(.*?)```", text, re.S)
        cand = m.group(1) if m else text
        run = run_tests(task["department"], {**task["starter_files"], target: cand})
        failing = run.failed + run.errors
        traj.append({"step": step + 1, "action": "edit+run_tests", "passed": len(run.passed), "failing": failing[:5],
                     "feedback": "; ".join((run.messages.get(t) or "").splitlines()[0] for t in failing[:3] if run.messages.get(t))[:400]})
        current = cand
        if run.ok:
            break
        history += [{"role": "assistant", "content": f"```python\n{cand}\n```"},
                    {"role": "user", "content": f"Tests still fail: {traj[-1]['feedback'] or failing[:3]}. Fix the file. Reply with ONLY the full file."}]
    _record_usage(tokens[0], tokens[1], 0.0)
    _traj.v = traj
    return {target: current}


SOLVERS = {"oracle": oracle, "local_agent": local_agent, "null": null, "llm": llm, "local": local_llm,
           "reverter3": _reverter(3), "reverter10": _reverter(10), "reverter30": _reverter(30)}


def evaluate(task: dict, solver: str) -> dict:
    _usage.v = {"prompt_tokens": 0, "completion_tokens": 0, "usd": 0.0}
    _traj.v = None
    t0 = time.perf_counter()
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
    solved = f2p_ok == len(f2p) and p2p_ok == len(p2p)
    return {"task_id": task["id"], "solver": solver, "solved": solved, "wall_ms": int((time.perf_counter() - t0) * 1000),
            **getattr(_usage, "v", {}), "trajectory": getattr(_traj, "v", None),
            "patch": {k: v for k, v in patch.items() if solved and solver != "oracle"} or None,
            "hybrid_score": round(0.8 * (f2p_ok / max(len(f2p), 1)) + 0.2 * sim, 3), "oracle_similarity": round(sim, 3),
            "f2p": f"{f2p_ok}/{len(f2p)}", "p2p": f"{p2p_ok}/{len(p2p)}", "duration_ms": run.duration_ms,
            "features": task["difficulty"]["features"], "department": task["department"], "line": task["line"]}


def pass_at_k(n: int, c: int, k: int) -> float:
    """Unbiased pass@k estimator (Chen et al., 2021): 1 − C(n−c, k) / C(n, k)."""
    import math
    if n - c < k:
        return 1.0
    return 1.0 - math.comb(n - c, k) / math.comb(n, k)

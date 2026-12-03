"""Evaluate an AI coding agent on the generated task packages — the purpose of the factory.

`python -m taskfactory evaluate --agent terminus-2 --model ollama_chat/qwen2.5-coder:1.5b --api-base http://localhost:11434`

Runs `harbor run -a <agent> -m <model>` on every package (same hardened verifier as nop/oracle: the agent's changes are
collected from its container and graded in a clean one, library source only). Per task it records the reward, how many
hidden feature tests passed, how many regression tests broke, and the time taken; results go to
submission/evidence/agent-eval/<agent>__<model>.json and into EVIDENCE.md.

Any Harbor agent works (terminus-2, claude-code, codex, aider, openhands, mini-swe-agent …). Model API keys are read by
Harbor from environment variables (e.g. ANTHROPIC_API_KEY); nothing is stored in the repository. A local Ollama model
needs no key and no internet.
"""
from __future__ import annotations

import json
import re
import time
from pathlib import Path

from . import pipeline


def _slug(s: str) -> str:
    return re.sub(r"[^A-Za-z0-9._-]+", "-", s).strip("-")


def _error(out: Path) -> tuple[str, str] | None:
    """The exception Harbor recorded for the trial, if any (e.g. AgentTimeoutError, RuntimeError from docker)."""
    for f in sorted(out.rglob("result.json"), key=lambda p: p.stat().st_mtime, reverse=True):
        try:
            e = json.loads(f.read_text()).get("exception_info") or {}
        except ValueError:
            continue
        if e.get("exception_type"):
            return e["exception_type"], e.get("exception_message") or ""
    return None


def run(tasks: Path, agent: str, model: str | None, api_base: str | None, timeout_mult: float, only: list[str] | None, log=print) -> dict:
    t0 = time.time()
    ev = tasks.parent / "evidence"
    label = f"{agent}__{_slug(model or 'default')}"
    out_root = ev / "agent-eval" / label
    rows = []
    for task in sorted(p for p in tasks.iterdir() if (p / "task.toml").exists()):
        if only and task.name not in only:
            continue
        extra = ["--agent-timeout-multiplier", str(timeout_mult)]
        if model:
            extra += ["-m", model]
        if api_base:
            extra += ["--ak", f"api_base={api_base}"]
        out = out_root / task.name
        log(f"evaluate {task.name} with {agent} {model or ''}")
        for attempt in (1, 2):
            r = pipeline.harbor_run(task, agent, out, extra, timeout=int(3600 * max(timeout_mult, 0.5)) + 1800)
            err = _error(out)
            if r.get("reward") is not None or not err or err[0] == "AgentTimeoutError" or attempt == 2:
                break
            log(f"  environment error ({err[0]}) — retrying once")
        grading = sorted(out.rglob("grading.json"), key=lambda p: p.stat().st_mtime)
        g = json.loads(grading[-1].read_text()) if grading else {}
        row = {"task_id": task.name, "reward": r.get("reward"), "ran": r.get("ran"), "seconds": r.get("seconds"),
               "feature_passed": (g.get("fail_to_pass") or {}).get("passed"), "feature_total": (g.get("fail_to_pass") or {}).get("total"),
               "regression_failures": len((g.get("pass_to_pass") or {}).get("failing", [])) if g else None,
               "agent_patch_bytes": next((p.stat().st_size for p in out.rglob("agent.patch")), 0)}
        if not r.get("ran"):
            row["reason"] = r.get("reason")
        elif r.get("reward") is None:
            err = _error(out) or ("unknown", "")
            row["error"] = err[0]
            row["note"] = ("agent ran out of time; Harbor does not grade a timed-out trial" if err[0] == "AgentTimeoutError"
                           else f"environment error: {err[1][:300]}")
        log(f"  → reward {row['reward']} · feature {row['feature_passed']}/{row['feature_total']} · regressions {row['regression_failures']} · {row['seconds']}s")
        rows.append(row)
    prev = ev / "agent-eval" / f"{label}.json"
    if only and prev.exists():   # re-running some tasks: keep the others from the previous run
        kept = [t for t in json.loads(prev.read_text())["tasks"] if t["task_id"] not in {r["task_id"] for r in rows}]
        rows = sorted(kept + rows, key=lambda t: t["task_id"])
    scored = [r["reward"] for r in rows if r["reward"] is not None]
    result = {"at": time.strftime("%Y-%m-%dT%H:%M:%S"), "agent": agent, "model": model, "api_base": api_base,
              "timeout_multiplier": timeout_mult, "tasks": rows, "mean_reward": round(sum(scored) / len(scored), 3) if scored else None,
              "solved": sum(1 for r in scored if r == 1.0), "graded": len(scored),
              "errors": {r["task_id"]: r.get("error") for r in rows if r.get("reward") is None}, "seconds": round(time.time() - t0, 1)}
    out_root.mkdir(parents=True, exist_ok=True)
    (ev / "agent-eval" / f"{label}.json").write_text(json.dumps(result, indent=1))
    log(f"{label}: mean reward {result['mean_reward']}, solved {result['solved']}/{len(rows)}")
    return result

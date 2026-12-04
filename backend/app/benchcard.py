"""Benchmark Card + reproducibility manifest — the one-page evidence a judge reads first."""
from __future__ import annotations

import json
import platform
import subprocess
import sys
import time
from collections import Counter

from app.config import BACKEND_DIR, RUNS_DIR
from app.factory import store


def _git_commit() -> str:
    try:
        return subprocess.run(["git", "rev-parse", "HEAD"], cwd=BACKEND_DIR, capture_output=True, text=True, timeout=5, encoding="utf-8", errors="replace").stdout.strip()
    except Exception:  # noqa: BLE001
        return "unknown"


def runs_ledger() -> list[dict]:
    latest: dict[str, dict] = {}
    for p in sorted(RUNS_DIR.glob("*.json")):
        try:
            latest[json.loads(p.read_text(encoding="utf-8"))["solver"]] = json.loads(p.read_text(encoding="utf-8"))
        except Exception:  # noqa: BLE001
            continue
    out = []
    for solver, run in latest.items():
        res = run["results"]
        out.append({"solver": solver, "tasks": len(res), "solved": sum(r["solved"] for r in res),
                    "pass@1": round(sum(r["solved"] for r in res) / max(len(res), 1), 3),
                    "median_wall_s": round(sorted(r.get("wall_ms", r.get("duration_ms", 0)) for r in res)[len(res) // 2] / 1000, 2) if res else 0,
                    "tokens": sum(r.get("prompt_tokens", 0) + r.get("completion_tokens", 0) for r in res),
                    "usd": round(sum(r.get("usd", 0.0) for r in res), 4)})
    return sorted(out, key=lambda r: -r["pass@1"])


def repro_manifest() -> dict:
    from app import evidence
    m = store.manifest()
    try:
        import numpy, sklearn, fastapi  # noqa: E401
        versions = {"numpy": numpy.__version__, "scikit-learn": sklearn.__version__, "fastapi": fastapi.__version__}
    except Exception:  # noqa: BLE001
        versions = {}
    return {"generated_at": time.strftime("%Y-%m-%dT%H:%M:%S"), "git_commit": _git_commit(), "python": sys.version.split()[0],
            "platform": platform.platform(), "packages": versions, "seed": m.get("seed"), "limit": m.get("limit"),
            "batch_hash": m.get("batch_hash"), "merkle_root": evidence.merkle()["root"], "tasks": len(store.load_all()),
            "regenerate": "cd backend && python -m app.cli generate --seed {seed} --limit {limit} && python -m app.cli repeatability".format(
                seed=m.get("seed"), limit=m.get("limit"))}


def card_markdown() -> str:
    from app import evidence
    h = evidence.health_card()
    tasks = store.load_all()
    m = store.manifest()
    lines = Counter(t["line"] for t in tasks); depts = Counter(t["department"] for t in tasks); diff = Counter(t["difficulty"]["bucket"] for t in tasks)
    rep = repro_manifest()
    led = runs_ledger()
    out = ["# TaskForge Benchmark Card", "",
           f"**Version:** commit `{rep['git_commit'][:10]}` · seed {rep['seed']} · generated {rep['generated_at']}",
           f"**Health grade:** **{h['grade']}** ({h['score']}) · Merkle root `{h['merkle_root'][:24]}…`", "",
           "## What it is",
           "- Coding tasks generated from 14 real department codebases (Python), each with requirements, a reference solution and hidden tests.",
           "- Every task passes the gate: hidden tests FAIL on the starter code and PASS with the reference; all other tests stay green.", "",
           "## Composition", "",
           "| dimension | breakdown |", "|---|---|",
           f"| tasks | {len(tasks)} |",
           f"| factory line | {', '.join(f'{k} {v}' for k, v in lines.most_common())} |",
           f"| difficulty | {', '.join(f'{k} {v}' for k, v in diff.most_common())} |",
           f"| departments | {len(depts)} ({', '.join(f'{k} {v}' for k, v in depts.most_common(5))} …) |", "",
           "## Quality checks", "", "| check | score |", "|---|---|"] + \
          [f"| {k} | {v if v is not None else 'n/a'} |" for k, v in h["checks"].items()] + \
          ["", "## Solver results (latest run each)", "", "| solver | pass@1 | solved | median wall s | tokens | USD |", "|---|---|---|---|---|---|"] + \
          [f"| {r['solver']} | {r['pass@1']} | {r['solved']}/{r['tasks']} | {r['median_wall_s']} | {r['tokens']} | {r['usd']} |" for r in led] + \
          ["", "## Reproduce", "", f"- `{rep['regenerate']}`", f"- expected batch hash `{(m.get('batch_hash') or '')[:24]}…`",
           "", "## Known limitations", "- Python/pytest codebases only; subprocess sandbox (not containers).",
           "- Requirements of mutation tasks name the target function (location hint).",
           "- LLM solvers are single-shot; pass@k uses one sample for deterministic solvers."]
    return "\n".join(out)

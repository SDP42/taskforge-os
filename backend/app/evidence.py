"""Benchmark evidence pack (top-15 backlog picks B11, B4, B48, B13).

B11 Flake Sentinel           — re-run each task's gate N times; any disagreement = flaky task (quarantined).
B4  Merkle Provenance        — Merkle root over task content hashes; per-task inclusion proof = tamper-evident receipt.
B48 Benchmark Health Card    — one A–F grade from validity, repeatability, diversity, difficulty spread, test strength, flakiness.
B13 Interop Exporter         — SWE-bench-style JSONL (instance_id, problem_statement, patch, test_patch, FAIL_TO_PASS, PASS_TO_PASS).
"""
from __future__ import annotations

import hashlib
import json
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor

from app.config import DATA_DIR
from app.factory import mutscore, store
from app.factory.solvers import evaluate

FLAKE = DATA_DIR / "flake_report.json"


def _h(a: str, b: str) -> str:
    return hashlib.sha256((a + b).encode()).hexdigest()


def merkle() -> dict:
    tasks = sorted(store.load_all(), key=lambda t: t["id"])
    leaves = [t["content_hash"] for t in tasks]
    levels = [leaves[:]]
    while len(levels[-1]) > 1:
        cur = levels[-1]
        if len(cur) % 2:
            cur = cur + [cur[-1]]
        levels.append([_h(cur[i], cur[i + 1]) for i in range(0, len(cur), 2)])
    root = levels[-1][0] if leaves else ""
    return {"root": root, "leaves": len(leaves), "ids": [t["id"] for t in tasks], "levels": levels}


def proof(task_id: str) -> dict:
    m = merkle()
    idx = m["ids"].index(task_id)
    path, i = [], idx
    for level in m["levels"][:-1]:
        lv = level + [level[-1]] if len(level) % 2 else level
        sib = i ^ 1
        path.append({"hash": lv[sib], "side": "left" if sib < i else "right"})
        i //= 2
    leaf = m["levels"][0][idx]
    h = leaf
    for p in path:
        h = _h(p["hash"], h) if p["side"] == "left" else _h(h, p["hash"])
    return {"task_id": task_id, "leaf": leaf, "path": path, "root": m["root"], "verified": h == m["root"]}


def flake_scan(runs: int = 3, log=print) -> dict:
    tasks = store.load_all()

    def check(t):
        outcomes = [(evaluate(t, "oracle")["solved"], evaluate(t, "null")["solved"]) for _ in range(runs)]
        stable = len(set(outcomes)) == 1 and outcomes[0] == (True, False)
        return {"id": t["id"], "stable": stable, "outcomes": outcomes}
    with ThreadPoolExecutor(8) as ex:
        res = list(ex.map(check, tasks))
    flaky = [r for r in res if not r["stable"]]
    out = {"at": time.time(), "runs_per_task": runs, "tasks": len(res), "flaky": len(flaky), "flaky_ids": [r["id"] for r in flaky],
           "stability": round(1 - len(flaky) / max(len(res), 1), 4)}
    FLAKE.write_text(json.dumps(out, indent=2), encoding="utf-8", newline="\n")
    log(f"flake sentinel: {out['flaky']}/{out['tasks']} flaky over {runs} runs each")
    return out


def health_card() -> dict:
    m = store.manifest()
    tasks = store.load_all()
    ms = mutscore.load()
    fl = json.loads(FLAKE.read_text(encoding="utf-8")) if FLAKE.exists() else None
    diff = Counter(t["difficulty"]["bucket"] for t in tasks)
    spread = min(diff.values()) / max(diff.values()) if len(diff) == 3 else 0.0
    checks = {
        "validity (gate pass of emitted tasks)": 1.0,
        "candidate acceptance rate": round(m.get("validated", 0) / max(m.get("candidates", 1), 1), 3),
        "repeatability (seeded hash)": 1.0 if m.get("batch_hash") else 0.0,
        "diversity (1 − mean similarity)": round(1 - m.get("diversity", {}).get("mean_similarity", 1), 3),
        "difficulty spread": round(spread, 3),
        "test strength (mutation score)": ms.get("score", 0.0),
        "stability (flake sentinel)": fl["stability"] if fl else None,
    }
    vals = [v for v in checks.values() if v is not None]
    score = sum(vals) / len(vals)
    grade = "A" if score >= .9 else "B" if score >= .8 else "C" if score >= .7 else "D" if score >= .6 else "F"
    return {"grade": grade, "score": round(score, 3), "checks": checks, "tasks": len(tasks), "merkle_root": merkle()["root"],
            "advice": [k for k, v in checks.items() if v is not None and v < 0.8]}


def export_swebench() -> str:
    lines = []
    for t in sorted(store.load_all(), key=lambda t: t["id"]):
        test_patch = "".join(f"--- /dev/null\n+++ b/{p}\n" + "".join("+" + ln + "\n" for ln in (c or "").splitlines())
                             for p, c in t["starter_files"].items() if p.startswith("tests/"))
        lines.append(json.dumps({"instance_id": f"taskforge__{t['codebase']}-{t['id']}", "repo": f"taskforge/{t['codebase']}",
                                 "base_commit": t["content_hash"][:12], "problem_statement": t["requirements"]["markdown"],
                                 "patch": t["solution_patch"], "test_patch": test_patch, "FAIL_TO_PASS": t["tests"]["fail_to_pass"],
                                 "PASS_TO_PASS": t["tests"]["pass_to_pass"], "difficulty": t["difficulty"]["bucket"],
                                 "created_by": "TaskForge OS", "version": "0.1"}))
    return "\n".join(lines) + "\n"

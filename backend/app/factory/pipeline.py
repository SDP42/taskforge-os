"""Seeded generation pipeline: candidates → validation gate → scoring → dedupe → selection → bundle."""
from __future__ import annotations

import difflib
import hashlib
import json
import random
import time
from concurrent.futures import ThreadPoolExecutor
from typing import Callable

from app.config import DEPARTMENTS
from app.factory import difficulty, diversity
from app.factory.candidate import Candidate
from app.factory.lines import blueprints, excavation, mutation
from app.factory.requirements import render
from app.factory.scanner import codebase_files
from app.factory.validator import gate

VOLATILE = {"validation", "generated_at"}
BASE_LINES = {"mutation", "excavation", "blueprint", "higher-order"}
Log = Callable[[str], None]


def content_hash(task: dict) -> str:
    stable = {k: v for k, v in task.items() if k not in VOLATILE and k != "content_hash" and k != "id"}
    return hashlib.sha256(json.dumps(stable, sort_keys=True).encode()).hexdigest()


def _udiff(a: dict[str, str | None], b: dict[str, str | None], files: list[str]) -> str:
    out = []
    for f in sorted(files):
        x = (a.get(f) or "").splitlines(keepends=True)
        y = (b.get(f) or "").splitlines(keepends=True)
        out += difflib.unified_diff(x, y, f"a/{f}", f"b/{f}")
    return "".join(out)


def candidate_pool(seed: int, departments: list[str], per_dept: int) -> list[Candidate]:
    """Deterministically pick ~per_dept*1.6 candidates per department with a line mix (validation drops some)."""
    pool: list[Candidate] = []
    for dept in departments:
        rng = random.Random(f"{seed}:{dept}:pool")
        exc = excavation.candidates(dept)
        mut = mutation.candidates(dept)
        bps = blueprints.candidates(dept, seed)
        rng.shuffle(exc); rng.shuffle(mut)
        # spread mutation picks across functions and operators for diversity
        seen_fn, mut_pick = set(), []
        for c in mut:
            key = (c.target_symbol, c.kind)
            if key not in seen_fn:
                seen_fn.add(key); mut_pick.append(c)
        want = int(per_dept * 1.6) + 2
        n_bp = min(len(bps), max(1, want // 4))
        n_exc = min(len(exc), max(1, want // 3))
        n_mut = want - n_bp - n_exc
        pool += bps[:n_bp] + exc[:n_exc] + mut_pick[:n_mut]
    return pool


def build_task(c: Candidate, seed: int, log: Log) -> dict | None:
    g = gate(c.department, c.starter_files, c.solution_files)
    if not g.valid:
        log(f"  ✗ reject {c.department}/{c.line}/{c.target_symbol} ({c.kind}): {g.reason}")
        return None
    # Phase 3 family tests (tests/families/) are independent of the original lines; keeping them out of those tasks'
    # pass-to-pass lists keeps the published seed-42 batch byte-identical.
    p2p = g.pass_to_pass if c.line not in BASE_LINES else [t for t in g.pass_to_pass if "/families/" not in t]
    rng = random.Random(f"{seed}:{c.key}")
    req = render(c, rng, g.symptoms)
    original = codebase_files(c.department)
    starter_view = {**original, **c.starter_files}
    solved_view = {**starter_view, **c.solution_files}
    files = sorted(set(c.starter_files) | set(c.solution_files))
    main = c.target_files[0]
    feats = difficulty.features(c.line, c.kind, starter_view.get(main) or "", solved_view.get(main) or "",
                                c.context.get("complexity", 3), c.context.get("loc", 10), len(g.fail_to_pass))
    task = {
        "department": c.department, "codebase": DEPARTMENTS[c.department].codebase, "line": c.line, "kind": c.kind,
        "title": c.title, "target_symbol": c.target_symbol, "target_files": c.target_files, "skills": c.skills,
        "requirements": req, "starter_files": c.starter_files, "solution_files": c.solution_files,
        "starter_patch": _udiff(original, starter_view, files), "solution_patch": _udiff(starter_view, solved_view, files),
        "tests": {"fail_to_pass": g.fail_to_pass, "pass_to_pass": p2p},
        "difficulty": difficulty.score(feats), "seed": seed, "params": c.params,
    }
    task["content_hash"] = content_hash(task)
    task["id"] = f"{c.department[:4]}-{c.line[:3]}-{task['content_hash'][:8]}"
    task["validation"] = {"status": "validated", "duration_ms": g.duration_ms, "starter_failed": len(g.fail_to_pass),
                          "oracle_passed": len(g.oracle["passed"]), "symptoms": g.symptoms}
    log(f"  ✓ {task['id']}  {c.title[:70]}")
    return task


def generate(seed: int = 42, limit: int = 60, departments: list[str] | None = None, log: Log = print,
             workers: int = 8) -> dict:
    start = time.perf_counter()
    departments = departments or list(DEPARTMENTS)
    per_dept = max(1, -(-limit // len(departments)))
    pool = candidate_pool(seed, departments, per_dept)
    log(f"⚙ kernel: seed={seed} departments={len(departments)} candidates={len(pool)}")
    with ThreadPoolExecutor(max_workers=workers) as ex:
        built = list(ex.map(lambda c: build_task(c, seed, log), pool))
    valid = [t for t in built if t]
    rejected = len(pool) - len(valid)
    dup_idx = diversity.near_duplicates(valid, threshold=0.92)
    deduped = [t for i, t in enumerate(valid) if i not in dup_idx]
    # balanced round-robin selection across departments, preserving deterministic order
    by_dept: dict[str, list[dict]] = {}
    for d in departments:
        lanes = {ln: [t for t in deduped if t["department"] == d and t["line"] == ln]
                 for ln in ("mutation", "excavation", "blueprint")}
        mixed: list[dict] = []
        while any(lanes.values()):
            for ln in lanes:
                if lanes[ln]:
                    mixed.append(lanes[ln].pop(0))
        by_dept[d] = mixed
    selected: list[dict] = []
    while len(selected) < limit and any(by_dept.values()):
        for d in departments:
            if by_dept[d] and len(selected) < limit:
                selected.append(by_dept[d].pop(0))
    elapsed = round(time.perf_counter() - start, 2)
    manifest = {
        "seed": seed, "limit": limit, "departments": departments, "candidates": len(pool), "validated": len(valid),
        "rejected": rejected, "near_duplicates_removed": len(dup_idx), "selected": len(selected),
        "batch_hash": hashlib.sha256("".join(sorted(t["content_hash"] for t in selected)).encode()).hexdigest(),
        "elapsed_s": elapsed,
    }
    log(f"✔ batch: {len(selected)} tasks · {rejected} rejected · {len(dup_idx)} near-dups · {elapsed}s")
    return {"tasks": selected, "manifest": manifest}

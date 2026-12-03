"""Variant sweep: the factory keeps producing — every variant of every blueprint, validated and packaged.

`python -m taskfactory sweep` generates ALL variants (not only the one the seed picks), runs the same gates as `run`
(novelty, F2P/P2P derived by execution, package, pre-flight nop 0.0 / oracle 1.0) and packages the variants that are not
already in submission/tasks into submission/variants/.

Cross-variant check (variation is behavioural, not wording): for every pair of variants of the same blueprint, the
reference implementation of A is run against the hidden tests of B. If A's reference passes all of B's tests, the two
variants are not really different tasks. The sweep records how many of B's tests A's reference fails (it must be > 0
in both directions).
"""
from __future__ import annotations

import json
import os
import re
import shutil
import time
from pathlib import Path

from . import pipeline
from .blueprints import BLUEPRINTS
from .edits import AnchorError


def _cross(info: dict, py: Path, a, b, work: Path) -> dict:
    """Run variant B's hidden tests against variant A's reference implementation."""
    repo = Path(info["path"])
    wt = pipeline.worktree(repo, info["commit"], work / f"wt-cross-{a.slug}-{b.slug}")
    for rel, content in a.files.items():
        (wt / rel).write_text(content)
    (wt / "tests" / f"{b.test_name}.py").write_text(b.test_source)
    env = {**os.environ, "PYTHONPATH": str(wt / "src"), "PYTHONDONTWRITEBYTECODE": "1"}
    p = pipeline.sh([str(py), "-m", "pytest", "-q", "-p", "no:cacheprovider", f"tests/{b.test_name}.py"], cwd=wt, env=env, check=False, timeout=600)
    pipeline.sh(["git", "worktree", "remove", "--force", str(wt)], cwd=repo, check=False)
    tail = p.stdout.strip().splitlines()[-1] if p.stdout.strip() else ""
    num = lambda w: int(m.group(1)) if (m := re.search(rf"(\d+) {w}", tail)) else 0  # noqa: E731
    return {"reference_of": a.slug, "tests_of": b.slug, "failed": num("failed") + num("error"), "passed": num("passed"), "summary": tail}


def run(repo_url: str, ref: str, work: Path, sub: Path, log=print) -> dict:
    t0 = time.time()
    info = pipeline.prepare(repo_url, ref, work, log)
    py = pipeline.environment(info, work, log)
    base = pipeline.baseline(info, py, log)
    repo = Path(info["path"])
    shipped = {p.name for p in (sub / "tasks").iterdir() if (p / "task.toml").exists()} if (sub / "tasks").exists() else set()
    out = sub / "variants"
    shutil.rmtree(out, ignore_errors=True)
    rows, by_bp = [], {}
    for bp in BLUEPRINTS:
        nov = pipeline.novelty(repo, bp, info["commit"])
        for i, params in enumerate(bp.variants()):
            row = {"blueprint": bp.slug, "variant_index": i, "params": params}
            if not nov["novel"]:
                rows.append({**row, "status": "rejected", "reason": f"exists upstream {nov['hits']}"})
                continue
            try:
                feat = bp.build(repo, params)
            except AnchorError as e:
                rows.append({**row, "status": "rejected", "reason": str(e)})
                continue
            log(f"variant {feat.slug} {params}")
            task_id = f"click-{feat.slug}"
            # mutation testing for the extra variants too (the submitted ones already have it from `run`)
            d = pipeline.derive(info, py, base["passed"], feat, work, log, 0 if task_id in shipped else 25, 42)
            if d["problems"]:
                rows.append({**row, "task_id": f"click-{feat.slug}", "status": "rejected", "reason": "; ".join(d["problems"])})
                continue
            in_tasks = task_id in shipped
            root = pipeline.package(info, feat, d, work / "sweep-pkg" if in_tasks else out, i)
            pre = pipeline.preflight(info, py, root, work)
            log(f"  preflight {task_id}: nop={pre['nop']['reward']} oracle={pre['oracle']['reward']}")
            mu = {k: v for k, v in d["mutation"].items() if k != "mutants"} if d["mutation"]["total"] else None
            if mu:
                (sub / "evidence" / f"mutation-{task_id}.json").write_text(json.dumps(d["mutation"], indent=1))
            rows.append({**row, "task_id": task_id, "status": "valid" if pre["ok"] else "invalid", "f2p": len(d["f2p"]), "p2p": len(d["p2p"]),
                         "preflight": {k: pre[k]["reward"] for k in ("nop", "oracle")}, "mutation": mu,
                         "packaged_in": "submission/tasks" if in_tasks else "submission/variants"})
            by_bp.setdefault(bp.slug, []).append(feat)
    cross = []
    for slug, feats in by_bp.items():
        for a in feats:
            for b in feats:
                if a is not b:
                    c = _cross(info, py, a, b, work)
                    log(f"  cross {a.slug} reference × {b.slug} tests: {c['failed']} failing / {c['passed']} passing")
                    cross.append({"blueprint": slug, **c})
    valid = [r for r in rows if r["status"] == "valid"]
    result = {"at": time.strftime("%Y-%m-%dT%H:%M:%S"), "repository": {k: info[k] for k in ("repo_url", "ref", "commit")},
              "variants": rows, "valid": len(valid), "total": len(rows), "cross_variant": cross,
              "behaviourally_distinct": all(c["failed"] > 0 for c in cross), "seconds": round(time.time() - t0, 1)}
    (sub / "evidence" / "sweep.json").write_text(json.dumps(result, indent=1))
    log(f"sweep: {len(valid)}/{len(rows)} variants valid; cross-variant distinct: {result['behaviourally_distinct']} ({result['seconds']}s)")
    return result

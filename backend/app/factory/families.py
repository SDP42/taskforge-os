"""Phase 3 task families (N14–N21): build, gate-validate, check oracle/null, and extend the batch hash.

Each family module in app/factory/lines/ exposes `LINE`, `candidates(seed) -> list[Candidate]` and optionally
`extra_check(task) -> (ok, detail)` for family-specific validation (e.g. 30 randomised reruns for flaky tests).
Family code lives in sub-packages of the seed codebases and family tests under tests/families/, so the original
scanners (top-level modules only) and the seed-42 base batch are unchanged.
"""
from __future__ import annotations

import hashlib
import importlib
import json

from app.config import TASKS_DIR
from app.factory import pipeline, store

MODULES = ["mergeconflict", "flaky", "pipeline_fix", "legacy", "datapipe", "a11y", "bharat", "upgrade"]


def _mods(only: list[str] | None = None):
    out = []
    for name in MODULES:
        try:
            m = importlib.import_module(f"app.factory.lines.{name}")
        except ModuleNotFoundError:
            continue
        if only is None or m.LINE in only:
            out.append(m)
    return out


def build(seed: int = 42, lines: list[str] | None = None, log=print) -> dict:
    from app.factory.solvers import evaluate
    report = {}
    for m in _mods(lines):
        for p in TASKS_DIR.glob("*.json"):            # replace this family's previous tasks
            try:
                if json.loads(p.read_text(encoding="utf-8")).get("line") == m.LINE:
                    p.unlink()
            except ValueError:
                continue
        built = []
        for c in m.candidates(seed):
            t = pipeline.build_task(c, seed, log)
            if not t:
                continue
            ok, detail = m.extra_check(t) if hasattr(m, "extra_check") else (True, "")
            if not ok:
                log(f"  ✗ {t['id']} failed family check: {detail}")
                continue
            if detail:
                t["validation"]["family_check"] = detail
            o, n = evaluate(t, "oracle"), evaluate(t, "null")
            if not o["solved"] or n["solved"]:
                log(f"  ✗ {t['id']} oracle={o['solved']} null={n['solved']} — rejected")
                continue
            store.add(t)
            built.append(t)
        report[m.LINE] = {"count": len(built), "ids": [t["id"] for t in built], "hashes": sorted(t["content_hash"] for t in built)}
        log(f"■ {m.LINE}: {len(built)} validated task(s)")
    man = store.manifest()
    fam = {**man.get("families", {}), **{k: {"count": v["count"], "hashes": v["hashes"]} for k, v in report.items()}}
    man["families"] = fam
    all_hashes = sorted(h for v in fam.values() for h in v["hashes"])
    man["extended_batch_hash"] = hashlib.sha256((man.get("batch_hash", "") + "".join(all_hashes)).encode()).hexdigest()
    store.MANIFEST.write_text(json.dumps(man, indent=2, sort_keys=True), encoding="utf-8", newline="\n")
    return {"families": report, "extended_batch_hash": man["extended_batch_hash"]}


def summary() -> dict:
    man = store.manifest()
    tasks = [t for t in store.load_all() if t["line"] in {m.LINE for m in _mods()}]
    return {"families": man.get("families", {}), "extended_batch_hash": man.get("extended_batch_hash"), "base_batch_hash": man.get("batch_hash"),
            "tasks": [{**{k: t[k] for k in ("id", "line", "kind", "title", "department", "target_files", "difficulty", "tests", "requirements", "starter_patch", "solution_patch", "validation")},
                       "starter_text": (t["starter_files"].get(t["target_files"][0]) or "")[:6000],
                       "solution_text": (t["solution_files"].get(t["target_files"][0]) or "")[:6000]} for t in tasks]}

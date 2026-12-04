"""Mutation-score engine: run every AST mutant against the department suite.

A *killed* mutant is caught by at least one test (good). A *surviving* mutant means a real-looking bug that the
test-suite cannot see, which is a test gap. The kill matrix also gives each function's blast radius (which tests guard it).
Results are cached in data/mutation_matrix.json (python -m app.factory.mutscore).
"""
from __future__ import annotations

import json
import time
from concurrent.futures import ThreadPoolExecutor

from app.config import DATA_DIR, DEPARTMENTS
from app.factory.lines import mutation
from app.factory.sandbox import run_tests

MATRIX = DATA_DIR / "mutation_matrix.json"


def run(departments: list[str] | None = None, workers: int = 8, log=print) -> dict:
    t0 = time.time()
    departments = departments or list(DEPARTMENTS)
    jobs = [c for d in departments for c in mutation.candidates(d)]
    log(f"mutation scan: {len(jobs)} mutants across {len(departments)} departments")

    def probe(c):
        r = run_tests(c.department, c.starter_files)
        killers = sorted(set(r.failed) | set(r.errors))
        return {"department": c.department, "function": c.target_symbol, "module": c.target_files[0],
                "operator": c.kind, "line": c.context["line"], "original": c.context["original"],
                "mutated": c.context["mutated"], "killed": bool(killers) or r.collection_error, "killed_by": killers}

    with ThreadPoolExecutor(workers) as ex:
        results = list(ex.map(probe, jobs))
    funcs: dict[str, dict] = {}
    for r in results:
        key = f"{r['department']}:{r['function']}"
        f = funcs.setdefault(key, {"department": r["department"], "function": r["function"], "module": r["module"],
                                   "total": 0, "killed": 0, "guards": set(), "survivors": []})
        f["total"] += 1
        f["killed"] += r["killed"]
        f["guards"].update(r["killed_by"])
        if not r["killed"]:
            f["survivors"].append({k: r[k] for k in ("operator", "line", "original", "mutated")})
    for f in funcs.values():
        f["score"] = round(f["killed"] / f["total"], 3) if f["total"] else 1.0
        f["guards"] = sorted(f["guards"])
    killed = sum(r["killed"] for r in results)
    out = {"generated_at": time.strftime("%Y-%m-%d %H:%M"), "elapsed_s": round(time.time() - t0, 1),
           "mutants": len(results), "killed": killed, "score": round(killed / max(len(results), 1), 3),
           "by_department": {d: round(sum(r["killed"] for r in results if r["department"] == d) /
                                      max(sum(1 for r in results if r["department"] == d), 1), 3) for d in departments},
           "functions": funcs}
    MATRIX.write_text(json.dumps(out, indent=2), encoding="utf-8", newline="\n")
    log(f"done: {killed}/{len(results)} killed (score {out['score']}) in {out['elapsed_s']}s")
    return out


def load() -> dict:
    return json.loads(MATRIX.read_text(encoding="utf-8")) if MATRIX.exists() else {}


if __name__ == "__main__":
    run()

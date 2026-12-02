"""Command-line entry: python -m app.cli generate|evaluate|repeatability."""
from __future__ import annotations

import argparse
import json
import time
from concurrent.futures import ThreadPoolExecutor

from app.config import RUNS_DIR
from app.factory import diversity, store
from app.factory.pipeline import generate
from app.factory.solvers import evaluate


def main() -> None:
    p = argparse.ArgumentParser(prog="taskforge")
    sub = p.add_subparsers(dest="cmd", required=True)
    g = sub.add_parser("generate"); g.add_argument("--seed", type=int, default=42); g.add_argument("--limit", type=int, default=60)
    e = sub.add_parser("evaluate"); e.add_argument("--solver", default="oracle"); e.add_argument("--limit", type=int, default=0)
    e.add_argument("--workers", type=int, default=8)
    r = sub.add_parser("repeatability"); r.add_argument("--seed", type=int, default=42); r.add_argument("--limit", type=int, default=60)
    tr = sub.add_parser("trust"); tr.add_argument("--sample", default="pr-bulk"); tr.add_argument("--markdown", action="store_true")
    rp = sub.add_parser("reproduce", help="re-run every claim and write docs/reproduce-report.md")
    rp.add_argument("--quick", action="store_true"); rp.add_argument("--no-tests", action="store_true")
    rp.add_argument("--no-frontend", action="store_true"); rp.add_argument("--track1", action="store_true")
    a = p.parse_args()
    if a.cmd == "reproduce":
        from app import reproduce
        rep = reproduce.run(quick=a.quick, tests=not a.no_tests, frontend=not a.no_frontend, track1=a.track1)
        raise SystemExit(0 if rep["ok"] else 1)
    if a.cmd == "trust":
        from app.factory import trustcourt
        smp = next(x for x in trustcourt.samples() if x["id"] == a.sample)
        r = trustcourt.evaluate(smp["department"], smp["module"], smp["new_source"])
        print(r["comment"] if a.markdown else json.dumps({k: r[k] for k in ("verdict", "for", "against", "reasons")}, indent=2))
        return
    if a.cmd == "generate":
        out = generate(a.seed, a.limit)
        store.save_batch(out["tasks"], {**out["manifest"], "diversity": {k: v for k, v in diversity.report(out["tasks"]).items() if k not in ("clusters", "projection")}})
        print(json.dumps(store.manifest(), indent=2))
    elif a.cmd == "evaluate":
        tasks = sorted(store.load_all(), key=lambda t: t["id"])
        if a.limit:
            tasks = tasks[:: max(1, len(tasks) // a.limit)][: a.limit]
        with ThreadPoolExecutor(a.workers) as ex:
            results = list(ex.map(lambda t: evaluate(t, a.solver), tasks))
        solved = sum(r["solved"] for r in results)
        run = {"solver": a.solver, "at": time.time(), "solved": solved, "total": len(results), "results": results}
        (RUNS_DIR / f"{a.solver}-{int(time.time())}.json").write_text(json.dumps(run, indent=2))
        print(f"{a.solver}: {solved}/{len(results)} solved ({solved / max(len(results), 1):.0%})")
    else:
        h1 = generate(a.seed, a.limit, log=lambda _: None)["manifest"]["batch_hash"]
        h2 = generate(a.seed, a.limit, log=lambda _: None)["manifest"]["batch_hash"]
        print(json.dumps({"run1": h1, "run2": h2, "identical": h1 == h2}, indent=2))


if __name__ == "__main__":
    main()

"""CLI: python -m track1 run [--repo URL] [--ref TAG] [--out submission/tasks] [--seed 42]

Examples
  python -m track1 run                              # pallets/click @ 8.5.1 → submission/tasks + submission/evidence
  python -m track1 run --only option-conflicts      # one blueprint
  python -m track1 run --no-harbor                  # skip `harbor run` (pre-flight + lint still run)
  python -m track1 harbor submission/tasks          # official validation matrix for existing packages (needs Docker)
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

from . import pipeline


def main() -> None:
    ap = argparse.ArgumentParser(prog="track1", description="TaskForge Track 1: repository → validated Harbor feature tasks")
    sub = ap.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("run", help="generate, validate and package tasks")
    r.add_argument("--repo", default="https://github.com/pallets/click.git")
    r.add_argument("--ref", default="8.5.1")
    r.add_argument("--out", default=str(pipeline.ROOT / "submission" / "tasks"))
    r.add_argument("--work", default=str(pipeline.ROOT / ".work" / "track1-pipeline"))
    r.add_argument("--seed", type=int, default=42)
    r.add_argument("--only", nargs="*")
    r.add_argument("--mutants", type=int, default=25)
    r.add_argument("--no-harbor", action="store_true")
    sub.add_parser("report", help="rebuild submission/EVIDENCE.md from the evidence folder")
    h = sub.add_parser("harbor", help="run harbor nop/oracle on existing task packages (needs Docker)")
    h.add_argument("tasks", nargs="?", default=str(pipeline.ROOT / "submission" / "tasks"))
    a = ap.parse_args()
    from . import report
    if a.cmd == "report":
        print(report.build(pipeline.ROOT / "submission"))
        return
    if a.cmd == "run":
        m = pipeline.run(a.repo, a.ref, Path(a.out), Path(a.work), a.seed, a.only, a.mutants, not a.no_harbor)
        print(json.dumps({"tasks": [t["task_id"] for t in m["tasks"]], "skipped": m["skipped"], "batch_hash": m["batch_hash"]}, indent=1))
        print(report.build(Path(a.out).parent))
    else:
        root = Path(a.tasks)
        ev = root.parent / "evidence" / "harbor"
        results = {}
        for task in sorted(p for p in root.iterdir() if (p / "task.toml").exists()):
            results[task.name] = {ag: pipeline.harbor_run(task, ag, ev / task.name / ag) for ag in ("nop", "oracle")}
            print(task.name, {k: v.get("reward") for k, v in results[task.name].items()}, flush=True)
        (root.parent / "evidence" / "harbor-matrix.json").write_text(json.dumps(results, indent=1))
        print(report.build(root.parent))


if __name__ == "__main__":
    main()

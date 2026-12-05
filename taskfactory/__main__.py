"""CLI: python -m taskfactory run [--repo URL] [--ref TAG] [--out submission/tasks] [--seed 42]

Examples
  python -m taskfactory run                              # pallets/click @ 8.5.1 → submission/tasks + submission/evidence
  python -m taskfactory run --only option-conflicts      # one blueprint
  python -m taskfactory run --no-harbor                  # skip `harbor run` (pre-flight + lint still run)
  python -m taskfactory harbor submission/tasks          # official validation matrix for existing packages (needs Docker)
  python -m taskfactory sweep                            # every variant validated; cross-variant behaviour check
  python -m taskfactory evaluate --agent terminus-2 --model ollama_chat/qwen2.5-coder:1.5b --api-base http://localhost:11434
  python -m taskfactory gates                            # failure cases: bad candidates rejected, cheating agents score 0
  python -m taskfactory propose --model ollama/qwen2.5-coder:7b --n 10   # a model proposes tasks, the gates decide
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

from . import pipeline


def main() -> None:
    ap = argparse.ArgumentParser(prog="taskfactory", description="TaskForge Track 1: repository → validated Harbor feature tasks")
    sub = ap.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("run", help="generate, validate and package tasks")
    r.add_argument("--repo", default="https://github.com/pallets/click.git")
    r.add_argument("--ref", default="8.5.1")
    r.add_argument("--out", default=str(pipeline.ROOT / "submission" / "tasks"))
    r.add_argument("--work", default=str(pipeline.ROOT / ".work" / "taskfactory-pipeline"))
    r.add_argument("--seed", type=int, default=42)
    r.add_argument("--only", nargs="*")
    r.add_argument("--mutants", type=int, default=25)
    r.add_argument("--no-harbor", action="store_true")
    sub.add_parser("report", help="rebuild submission/EVIDENCE.md from the evidence folder")
    rp = sub.add_parser("repeat", help="repeatability: the whole pipeline twice from an empty work folder; hashes must match")
    rp.add_argument("--repo", default="https://github.com/pallets/click.git")
    rp.add_argument("--ref", default="8.5.1")
    rp.add_argument("--work", default=str(pipeline.ROOT / ".work" / "taskfactory-pipeline"))
    w = sub.add_parser("sweep", help="every variant of every blueprint: validate, package extras into submission/variants")
    w.add_argument("--repo", default="https://github.com/pallets/click.git")
    w.add_argument("--ref", default="8.5.1")
    w.add_argument("--work", default=str(pipeline.ROOT / ".work" / "taskfactory-pipeline"))
    e = sub.add_parser("evaluate", help="run an AI coding agent (any Harbor agent/model) on the task packages")
    e.add_argument("--agent", default="terminus-2")
    e.add_argument("--model", default="ollama_chat/qwen2.5-coder:1.5b")
    e.add_argument("--api-base", default=None, help="e.g. http://localhost:11434 for Ollama")
    e.add_argument("--timeout-multiplier", type=float, default=0.5)
    e.add_argument("--tasks", default=str(pipeline.ROOT / "submission" / "tasks"))
    e.add_argument("--only", nargs="*")
    g = sub.add_parser("gates", help="self-test: defective candidates and cheating agents must be rejected / scored 0")
    g.add_argument("--repo", default="https://github.com/pallets/click.git")
    g.add_argument("--ref", default="8.5.1")
    g.add_argument("--work", default=str(pipeline.ROOT / ".work" / "taskfactory-pipeline"))
    pr = sub.add_parser("propose", help="a model proposes feature tasks; the factory's gates accept or reject each one")
    pr.add_argument("--model", default="fake", help="fake | ollama/<model> | anthropic/<model> | openai/<model> | replay:<proposals.json>")
    pr.add_argument("--n", type=int, default=10, help="number of proposals (0 = all, for fake/replay)")
    pr.add_argument("--api-base", default=None, help="e.g. http://localhost:11434 for Ollama")
    pr.add_argument("--seed", type=int, default=42)
    pr.add_argument("--reply-format", choices=("json", "tagged"), default=None,
                    help="reply format asked of the model (default: tagged for ollama/, json otherwise)")
    pr.add_argument("--no-preflight", action="store_true", help="skip the nop/oracle pre-flight of accepted proposals")
    pr.add_argument("--repo", default="https://github.com/pallets/click.git")
    pr.add_argument("--ref", default="8.5.1")
    pr.add_argument("--work", default=str(pipeline.ROOT / ".work" / "taskfactory-pipeline"))
    pr.add_argument("--submission", default=str(pipeline.ROOT / "submission"))
    cb = sub.add_parser("codeblue", help="Code Blue: rescue agent patches that crashed into existing tests (SOS → triage → salvage → handover)")
    cb.add_argument("--repo", default="https://github.com/pallets/click.git")
    cb.add_argument("--ref", default="8.5.1")
    cb.add_argument("--work", default=str(pipeline.ROOT / ".work" / "taskfactory-codeblue"))
    cb.add_argument("--only", nargs="*", help="task ids (default: every shipped task)")
    cb.add_argument("--seed", type=int, default=42)
    cb.add_argument("--attempts", type=int, default=8, help="damaging edits tried per drill before giving up")
    cb.add_argument("--patch", help="a real agent.patch to rescue instead of drills (needs --task)")
    cb.add_argument("--task", help="the task id the --patch was written for")
    cb.add_argument("--label", help="who wrote the --patch (e.g. the model); names the incident")
    rd = sub.add_parser("radar", help="Novelty Radar: re-check shipped tasks against the newest upstream; storm drills")
    rd.add_argument("--repo", default="https://github.com/pallets/click.git")
    rd.add_argument("--ref", default="8.5.1")
    rd.add_argument("--work", default=str(pipeline.ROOT / ".work" / "taskfactory-radar"))
    rd.add_argument("--no-drill", action="store_true")
    rl = sub.add_parser("relay", help="Relay Tasks: turn stalled or salvaged partial work into validated leg-2 task packages")
    rl.add_argument("--repo", default="https://github.com/pallets/click.git")
    rl.add_argument("--ref", default="8.5.1")
    rl.add_argument("--work", default=str(pipeline.ROOT / ".work" / "taskfactory-relay"))
    rl.add_argument("--only", nargs="*", help="task ids (default: every shipped task)")
    os_ = sub.add_parser("oneshot", help="one-shot difficulty check: a hosted model answers each task in one request; the shipped verifier grades it")
    os_.add_argument("--model", required=True, help="OpenRouter model id, e.g. nvidia/nemotron-3-ultra-550b-a55b:free")
    os_.add_argument("--key-env", default="OPENROUTER_API_KEY", help="environment variable that holds the key")
    os_.add_argument("--repo", default="https://github.com/pallets/click.git")
    os_.add_argument("--ref", default="8.5.1")
    os_.add_argument("--work", default=str(pipeline.ROOT / ".work" / "taskfactory-oneshot"))
    os_.add_argument("--only", nargs="*", help="task ids (default: every shipped task)")
    os_.add_argument("--max-requests", type=int, default=20, help="stop after this many requests (free tiers allow few a day)")
    h = sub.add_parser("harbor", help="run harbor nop/oracle on existing task packages (needs Docker)")
    h.add_argument("tasks", nargs="?", default=str(pipeline.ROOT / "submission" / "tasks"))
    h.add_argument("--only", nargs="*", help="re-run only these task ids and merge them into the existing matrix")
    a = ap.parse_args()
    from . import report
    if a.cmd == "report":
        print(report.build(pipeline.ROOT / "submission"))
        return
    if a.cmd == "repeat":
        import platform
        import shutil
        import time
        sub_dir = pipeline.ROOT / "submission"
        runs = []
        for _ in range(2):
            shutil.rmtree(a.work, ignore_errors=True)   # fresh clone, fresh virtualenv
            runs.append(pipeline.run(a.repo, a.ref, sub_dir / "tasks", Path(a.work), 42, None, 25, False))
        r1, r2 = runs
        res = {"at": time.strftime("%Y-%m-%dT%H:%M:%S"), "platform": f"{platform.system()} {platform.machine()} · Python {platform.python_version()}",
               "run1_batch_hash": r1["batch_hash"], "run2_batch_hash": r2["batch_hash"], "identical": r1["batch_hash"] == r2["batch_hash"],
               "tasks": [{"task_id": x["task_id"], "run1": x["content_hash"], "run2": y["content_hash"], "identical": x["content_hash"] == y["content_hash"]}
                         for x, y in zip(r1["tasks"], r2["tasks"])],
               "note": "Both runs started from an empty work folder (fresh clone, fresh virtualenv)."}
        (sub_dir / "evidence" / "repeatability.json").write_text(json.dumps(res, indent=1))
        print("repeatability:", "IDENTICAL" if res["identical"] else "DIFFERENT", r1["batch_hash"][:16], r2["batch_hash"][:16])
        print(report.build(sub_dir))
        raise SystemExit(0 if res["identical"] else 1)
    if a.cmd == "sweep":
        from . import sweep
        r = sweep.run(a.repo, a.ref, Path(a.work), pipeline.ROOT / "submission")
        print(report.build(pipeline.ROOT / "submission"))
        raise SystemExit(0 if r["valid"] == r["total"] and r["behaviourally_distinct"] else 1)
    if a.cmd == "evaluate":
        from . import evaluate
        evaluate.run(Path(a.tasks), a.agent, a.model, a.api_base, a.timeout_multiplier, a.only)
        print(report.build(Path(a.tasks).parent))
        return
    if a.cmd == "propose":
        from . import propose
        s = propose.run(a.repo, a.ref, Path(a.work), Path(a.submission), a.model, a.n, a.api_base, a.seed, not a.no_preflight,
                         reply_format=a.reply_format)
        print(json.dumps({k: s[k] for k in ("model", "proposed", "accepted", "acceptance_rate", "rejected_by_stage", "accepted_tasks")}, indent=1))
        if (Path(a.submission) / "evidence" / "manifest.json").exists():   # a scratch --submission has no batch to report on
            print(report.build(Path(a.submission)))
        return
    if a.cmd == "relay":
        from . import relay
        r = relay.run(a.repo, a.ref, pipeline.ROOT / "submission", Path(a.work), a.only)
        print(report.build(pipeline.ROOT / "submission"))
        raise SystemExit(0 if r["packaged"] == len(r["legs"]) else 1)
    if a.cmd == "radar":
        from . import radar
        r = radar.run(a.repo, a.ref, pipeline.ROOT / "submission", Path(a.work), not a.no_drill)
        print(report.build(pipeline.ROOT / "submission"))
        raise SystemExit(0 if r["drills_caught"] == len(r["drills"]) else 1)
    if a.cmd == "oneshot":
        from . import oneshot
        sub_dir = pipeline.ROOT / "submission"
        oneshot.run(a.repo, a.ref, sub_dir / "tasks", sub_dir / "evidence", Path(a.work), a.model, a.key_env, a.only,
                    a.max_requests)
        print(report.build(sub_dir))
        return
    if a.cmd == "codeblue":
        from . import codeblue
        if a.patch and not a.task:
            ap.error("--patch needs --task")
        sub_dir = pipeline.ROOT / "submission"
        codeblue.run(a.repo, a.ref, sub_dir / "tasks", sub_dir / "evidence", Path(a.work), a.only, a.seed, a.attempts,
                     patch_file=Path(a.patch) if a.patch else None, task=a.task, label=a.label)
        print(report.build(sub_dir))
        return
    if a.cmd == "gates":
        from . import gates
        r = gates.run(a.repo, a.ref, Path(a.work), pipeline.ROOT / "submission" / "evidence")
        print(report.build(pipeline.ROOT / "submission"))
        raise SystemExit(0 if r["all_ok"] else 1)
    if a.cmd == "run":
        m = pipeline.run(a.repo, a.ref, Path(a.out), Path(a.work), a.seed, a.only, a.mutants, not a.no_harbor)
        print(json.dumps({"tasks": [t["task_id"] for t in m["tasks"]], "skipped": m["skipped"], "batch_hash": m["batch_hash"]}, indent=1))
        print(report.build(Path(a.out).parent))
    else:
        root = Path(a.tasks)
        suffix = "" if root.name == "tasks" else f"-{root.name}"     # submission/variants → harbor-matrix-variants.json
        ev = root.parent / "evidence" / f"harbor{suffix}"
        matrix = root.parent / "evidence" / f"harbor-matrix{suffix}.json"
        results = json.loads(matrix.read_text()) if a.only and matrix.exists() else {}
        for task in sorted(p for p in root.iterdir() if (p / "task.toml").exists() and (not a.only or p.name in a.only)):
            results[task.name] = {ag: pipeline.harbor_run(task, ag, ev / task.name / ag) for ag in ("nop", "oracle")}
            print(task.name, {k: v.get("reward") for k, v in results[task.name].items()}, flush=True)
        matrix.write_text(json.dumps(results, indent=1))
        mf = root.parent / "evidence" / "manifest.json"
        if not suffix and mf.exists():   # and the manifest, so both always show the latest Docker run
            m = json.loads(mf.read_text())
            for t in m["tasks"]:
                t["harbor"] = results.get(t["task_id"], t.get("harbor", {}))
            mf.write_text(json.dumps(m, indent=1))
        print(report.build(root.parent))


if __name__ == "__main__":
    main()

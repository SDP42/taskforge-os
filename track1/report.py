"""Build submission/EVIDENCE.md from the pipeline's machine-readable evidence (never hand-edited numbers)."""
from __future__ import annotations

import json
from pathlib import Path


def build(sub: Path) -> Path:
    ev = sub / "evidence"
    m = json.loads((ev / "manifest.json").read_text())
    var = json.loads((ev / "variation.json").read_text())
    harbor = json.loads((ev / "harbor-matrix.json").read_text()) if (ev / "harbor-matrix.json").exists() else {}
    repo = m["repository"]
    L = [f"# Validation evidence — {repo['repo_url']} @ {repo['ref']}", "",
         f"- Base commit: `{repo['commit']}` ({repo['commit_date']}), licence {repo['license']}",
         f"- Upstream `main` checked for novelty: `{repo['upstream_main']}`",
         f"- Baseline at the base commit: **{m['baseline']['passed']} tests passed, 0 failed** ({m['baseline']['skipped']} skipped by the repository's own markers)",
         f"- Generator `{m['generator']}`, seed {m['seed']}, batch hash `{m['batch_hash']}`, pipeline run {m['seconds']} s", "",
         "## Validation matrix", "",
         "| Task | Family | F2P | P2P | Pre-flight nop | Pre-flight oracle | `harbor lint` | Harbor nop | Harbor oracle |",
         "|---|---|---|---|---|---|---|---|---|"]
    for t in m["tasks"]:
        h = harbor.get(t["task_id"]) or t.get("harbor") or {}
        hn = h.get("nop", {}).get("reward") if h.get("nop", {}).get("ran") else "not run"
        ho = h.get("oracle", {}).get("reward") if h.get("oracle", {}).get("ran") else "not run"
        L.append(f"| `{t['task_id']}` | {t['family']} | {t['f2p']} | {t['p2p']} | {t['preflight']['nop']['reward']} | {t['preflight']['oracle']['reward']} | "
                 f"{'ok' if t['lint'].get('ok') else 'see log'} | {hn} | {ho} |")
    L += ["", "Expected: nop = 0.0 (feature tests fail, every regression test passes) and oracle = 1.0. Pre-flight runs the shipped "
          "`tests/grade.py` exactly as the container does, emulating the agent container → collect hook → clean verifier container.", "",
          "## Mutation testing (do the hidden tests catch broken implementations?)", "",
          "Single-token mutants are planted only in the lines the reference solution adds (docstrings excluded). A mutant counts as killed "
          "when the feature tests fail, or — if they pass — when the repository's own suite fails.", "",
          "| Task | Mutants | Killed | by feature tests | by regression tests | Survivors |", "|---|---|---|---|---|---|"]
    for t in m["tasks"]:
        mu = json.loads((ev / f"mutation-{t['task_id']}.json").read_text())
        surv = [f"`{x['mutation']}` (line {x['line']})" for x in mu["mutants"] if not x["killed"]]
        L.append(f"| `{t['task_id']}` | {mu['total']} | {mu['killed']} | {mu.get('killed_by_feature_tests', mu['killed'])} | "
                 f"{mu['killed'] - mu.get('killed_by_feature_tests', mu['killed'])} | {', '.join(surv) or '—'} |")
    tot = sum(json.loads((ev / f"mutation-{t['task_id']}.json").read_text())["total"] for t in m["tasks"])
    kil = sum(json.loads((ev / f"mutation-{t['task_id']}.json").read_text())["killed"] for t in m["tasks"])
    L += ["", f"**Overall: {kil}/{tot} mutants killed.** Every survivor is listed above with its analysis in the technical write-up.", "",
          "## Task variation", "",
          f"- Families: {', '.join(var['families'])} ({len(var['families'])} distinct kinds of change across {len(m['tasks'])} tasks)",
          f"- No two tasks share a public API or a behaviour rule: **{'yes' if var['distinct'] else 'no'}**",
          f"- Highest instruction-word overlap between any two tasks (Jaccard): {var['max_instruction_jaccard']}", "",
          "| Task A | Task B | Same family | Shared files | Instruction Jaccard |", "|---|---|---|---|---|"]
    for r in var["pairs"]:
        L.append(f"| {r['a']} | {r['b']} | {'yes' if r['same_family'] else 'no'} | {', '.join(r['shared_files']) or '—'} | {r['instruction_jaccard']} |")
    rp = ev / "repeatability.json"
    if rp.exists():
        r = json.loads(rp.read_text())
        L += ["", "## Repeatability", "",
              f"Two complete runs from an empty work folder (fresh clone, fresh virtualenv): batch hash run 1 `{r['run1_batch_hash'][:16]}…`, "
              f"run 2 `{r['run2_batch_hash'][:16]}…` → **{'identical' if r['identical'] else 'DIFFERENT'}** "
              f"({sum(t['identical'] for t in r['tasks'])}/{len(r['tasks'])} task content hashes identical)."]
    if m["skipped"]:
        L += ["", "## Rejected candidates", ""] + [f"- `{s['blueprint']}`: {s['reason']}" for s in m["skipped"]]
    L += ["", "## Logs", "", "- `evidence/pipeline.log` — full pipeline log", "- `evidence/mutation-*.json` — every mutant and its outcome",
          "- `evidence/variation.json` — pairwise variation analysis", "- `evidence/harbor/<task>/<agent>/` — Harbor job output (when Docker ran)"]
    out = sub / "EVIDENCE.md"
    out.write_text("\n".join(L) + "\n")
    return out

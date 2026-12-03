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
         "> Note: the pipeline package was renamed from `track1` to `taskfactory` on 3 Dec 2026 (no code change). Raw logs in "
         "`evidence/` keep the command names they were recorded with.", "",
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
          "`tests/test.sh` itself (paths pointed at a checkout): agent container → collect hook → clean verifier container.", "",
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
              f"Two complete runs from an empty work folder (fresh clone, fresh virtualenv){' on ' + r['platform'] if r.get('platform') else ''}: batch hash run 1 `{r['run1_batch_hash'][:16]}…`, "
              f"run 2 `{r['run2_batch_hash'][:16]}…` → **{'identical' if r['identical'] else 'DIFFERENT'}** "
              f"({sum(t['identical'] for t in r['tasks'])}/{len(r['tasks'])} task content hashes identical)."]
    evals = sorted((ev / "agent-eval").glob("*.json")) if (ev / "agent-eval").exists() else []
    if evals:
        L += ["", "## AI agent evaluation (`python -m taskfactory evaluate`)", "",
              "Real coding agents run on the packages through Harbor, graded by the same hardened verifier. Reward: 0.0 if any "
              "regression test fails, otherwise the share of hidden feature tests passed.", "",
              "| Agent | Model | Task | Reward | Feature tests | Regressions | Seconds |", "|---|---|---|---|---|---|---|"]
        for f in evals:
            r = json.loads(f.read_text())
            for t in r["tasks"]:
                ft = f"{t['feature_passed']}/{t['feature_total']}" if t.get("feature_total") else "—"
                L.append(f"| {r['agent']} | `{r['model']}` | `{t['task_id']}` | {t['reward'] if t['reward'] is not None else 'not graded: ' + str(t.get('error', 'error'))} | {ft} | "
                         f"{t['regression_failures'] if t['regression_failures'] is not None else '—'} | {t['seconds']} |")
            L.append(f"| **{r['agent']}** | `{r['model']}` | **mean of graded** | **{r['mean_reward']}** | solved {r['solved']}/{len(r['tasks'])} · graded {r.get('graded', len(r['tasks']))} | | |")
    sp = ev / "sweep.json"
    if sp.exists():
        w = json.loads(sp.read_text())
        L += ["", "## Variant sweep: the factory keeps producing (`python -m taskfactory sweep`)", "",
              f"Every variant of every blueprint generated and validated: **{w['valid']}/{w['total']} valid** (pre-flight nop 0.0 / oracle 1.0). "
              "Variants not in `tasks/` are packaged in `variants/`.", "",
              "| Blueprint | Variant | Task | Status | F2P | Pre-flight nop / oracle | Harbor nop / oracle | Packaged in |", "|---|---|---|---|---|---|---|---|"]
        hv = json.loads((ev / "harbor-matrix-variants.json").read_text()) if (ev / "harbor-matrix-variants.json").exists() else {}
        for r in w["variants"]:
            pf = r.get("preflight") or {}
            h = hv.get(r.get("task_id")) or harbor.get(r.get("task_id")) or {}
            hs = f"{h['nop'].get('reward')} / {h['oracle'].get('reward')}" if h.get("nop", {}).get("ran") and h.get("oracle", {}).get("ran") else "—"
            L.append(f"| {r['blueprint']} | `{json.dumps(r['params'], ensure_ascii=False)}` | `{r.get('task_id', '—')}` | {r['status']} | {r.get('f2p', '—')} | "
                     f"{pf.get('nop', '—')} / {pf.get('oracle', '—')} | {hs} | {r.get('packaged_in', r.get('reason', '—'))} |")
        L += ["", "**Cross-variant check** — variant A's reference run against variant B's hidden tests. A reference that passed another "
              "variant's tests would mean the variants are rewordings; every pair must fail some tests: "
              f"**{'all pairs behaviourally distinct' if w['behaviourally_distinct'] else 'NOT all distinct'}**.", "",
              "| Reference of | Tests of | Failing | Passing |", "|---|---|---|---|"]
        for c in w["cross_variant"]:
            L.append(f"| `{c['reference_of']}` | `{c['tests_of']}` | {c['failed']} | {c['passed']} |")
    gp = ev / "gates.json"
    if gp.exists():
        g = json.loads(gp.read_text())
        L += ["", "## Failure cases: gate self-test (`python -m taskfactory gates`)", "",
              "Deliberately defective task candidates and cheating agents are fed through the same functions the pipeline uses. "
              f"**{sum(c['ok'] for c in g['cases'])}/{len(g['cases'])} behaved as expected.** The verifier only takes the agent's "
              f"changes under `{g['agent_scope']}`; the last column shows the same attack against a verifier without that filter.", "",
              "| Case | Gate | What was fed in | Expected | Outcome | Without scope filter |", "|---|---|---|---|---|---|"]
        for c in g["cases"]:
            wo = (c.get("detail") or {}).get("without_scope_filter") if isinstance(c.get("detail"), dict) else None
            L.append(f"| {c['id']} {'✅' if c['ok'] else '❌'} | {c['gate']} | {c['case']} | {c['expected']} | {c['outcome']} | "
                     f"{('reward ' + str(wo['reward'])) if wo else '—'} |")
    if m["skipped"]:
        L += ["", "## Rejected candidates", ""] + [f"- `{s['blueprint']}`: {s['reason']}" for s in m["skipped"]]
    L += ["", "## Logs", "", "- `evidence/pipeline.log` — full pipeline log", "- `evidence/mutation-*.json` — every mutant and its outcome",
          "- `evidence/variation.json` — pairwise variation analysis", "- `evidence/harbor/<task>/<agent>/` — Harbor job output (when Docker ran)"]
    out = sub / "EVIDENCE.md"
    out.write_text("\n".join(L) + "\n")
    catalogue(sub)
    return out


def _meta(toml_text: str) -> dict:
    import tomllib
    return tomllib.loads(toml_text)


def catalogue(sub: Path) -> Path:
    """submission/TASKS.md — every package with the starting commit it is tagged to (read from each task.toml)."""
    L = ["# Task catalogue", "", "Generated from each package's `task.toml` (never hand-edited). Every task starts from the unmodified "
         "starting commit recorded under `base_commit`; `instruction.md` is the only file the agent sees.", ""]
    for folder, heading in (("tasks", "Submitted tasks (seed 42)"), ("variants", "Additional validated variants (`python -m taskfactory sweep`)")):
        roots = sorted(p for p in (sub / folder).iterdir() if (p / "task.toml").exists()) if (sub / folder).exists() else []
        if not roots:
            continue
        L += [f"## {heading}", "", "| Task | Family | Starting commit | F2P | P2P | Mutation score | Difficulty |", "|---|---|---|---|---|---|---|"]
        for r in roots:
            m = _meta((r / "task.toml").read_text())["metadata"]
            L.append(f"| [`{r.name}`]({folder}/{r.name}/instruction.md) | {m['family']} | `{m['base_tag']}` `{m['base_commit']}` | {m['fail_to_pass']} | "
                     f"{m['pass_to_pass']} | {m['mutation_score'] if m['mutation_score'] != -1 else 'n/a'} | {m['difficulty']} |")
        L.append("")
        for r in roots:
            t = _meta((r / "task.toml").read_text())
            m = t["metadata"]
            first = next((ln[2:] for ln in (r / "instruction.md").read_text().splitlines() if ln.startswith("# ")), m["title"])
            L += [f"### `{r.name}` — {first}", "", f"- {t['task']['description']}", f"- Variant: `{m['variant']}`",
                  f"- Public API: {', '.join('`' + a + '`' for a in m['public_api'])}", f"- Behaviours tested: {'; '.join(m['behaviours'])}",
                  f"- Validate: `harbor run -p submission/{folder}/{r.name} -a oracle -k 1 -o out/oracle --no-delete -y`", ""]
    out = sub / "TASKS.md"
    out.write_text("\n".join(L) + "\n")
    return out

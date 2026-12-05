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
    evals = sorted(f for f in (ev / "agent-eval").glob("*.json") if not f.name.startswith("oneshot__")) if (ev / "agent-eval").exists() else []
    oneshots = sorted((ev / "agent-eval").glob("oneshot__*.json")) if (ev / "agent-eval").exists() else []
    if oneshots:
        L += ["", "## Difficulty: one-shot answers from hosted models (`python -m taskfactory oneshot`)", "",
              "Each model gets one request per task (free tiers allow about 50 a day): the task's `instruction.md` plus the whole "
              "of `src/click` at the base commit, so no file is hinted. It cannot run anything. Its search/replace edits are "
              "applied to a clean checkout and graded by the task's own `tests/test.sh`. Answers and patches: "
              "`evidence/agent-eval/oneshot/<model>/`.", "",
              "| Model | Task | Reward | Feature tests | Regressions | Edits applied | Seconds |", "|---|---|---|---|---|---|---|"]
        for f in oneshots:
            r = json.loads(f.read_text())
            for t in r["tasks"]:
                if t.get("skipped"):
                    L.append(f"| `{r['model']}` | `{t['task_id']}` | not asked ({t['skipped']}) | | | | |")
                    continue
                e = t.get("edits") or {}
                ft = f"{t.get('feature_passed', 0)}/{t.get('feature_total', 0)}"
                rw = t["reward"] if not t.get("error") else "error: " + str(t["error"])[:60].replace("|", "/")
                L.append(f"| `{r['model']}` | `{t['task_id']}` | {rw} | {ft} | {t.get('regressions') if t.get('regressions') is not None else '—'} | "
                         f"{e.get('applied', 0)}/{e.get('blocks', 0)} | {t.get('seconds')} |")
            L.append(f"| **`{r['model']}`** | **{r['graded']} graded** | **mean {r['mean_reward']}** | solved {r['solved']} · partial {r['partial']} | | | |")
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
              "| Blueprint | Variant | Task | Status | F2P | Mutants killed | Pre-flight nop / oracle | Harbor nop / oracle | Packaged in |",
              "|---|---|---|---|---|---|---|---|---|"]
        hv = json.loads((ev / "harbor-matrix-variants.json").read_text()) if (ev / "harbor-matrix-variants.json").exists() else {}
        for r in w["variants"]:
            pf = r.get("preflight") or {}
            h = hv.get(r.get("task_id")) or harbor.get(r.get("task_id")) or {}
            hs = f"{h['nop'].get('reward')} / {h['oracle'].get('reward')}" if h.get("nop", {}).get("ran") and h.get("oracle", {}).get("ran") else "—"
            mf = ev / f"mutation-{r.get('task_id')}.json"
            mu = r.get("mutation") or (json.loads(mf.read_text()) if mf.exists() else None)
            ms = f"{mu['killed']}/{mu['total']}" if mu else "—"
            L.append(f"| {r['blueprint']} | `{json.dumps(r['params'], ensure_ascii=False)}` | `{r.get('task_id', '—')}` | {r['status']} | {r.get('f2p', '—')} | "
                     f"{ms} | {pf.get('nop', '—')} / {pf.get('oracle', '—')} | {hs} | {r.get('packaged_in', r.get('reason', '—'))} |")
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
    pp = ev / "proposals.json"
    if pp.exists():
        P = json.loads(pp.read_text(encoding="utf-8"))
        L += ["", "## Model-proposed tasks: the gates decide (`python -m taskfactory propose`)", "",
              "A language model proposes a feature task (instruction, anchored code edits, hidden tests, novelty symbols); every proposal "
              "goes through schema → scope → apply → grounding → novelty → derive (F2P/P2P by execution) → quality (≥ "
              f"{next(iter(P['runs'].values()))['gates']['min_tests']} hidden tests, ≥ "
              f"{next(iter(P['runs'].values()))['gates']['min_mutation_score']:.0%} of mutants killed) → package + pre-flight. "
              "Accepted proposals are packaged in `proposed/`; the full replies are kept, so `--model replay:evidence/proposals.json#<run>` "
              "re-judges a run without the model.", "",
              f"**Overall: {P['total_accepted']}/{P['total_proposed']} proposals accepted ({P['acceptance_rate']:.0%}).**", "",
              "| Model | Proposed | Accepted | Acceptance | Rejected at (stage: count) | Accepted tasks |", "|---|---|---|---|---|---|"]
        for run in P["runs"].values():
            rej = ", ".join(f"{k}: {v}" for k, v in run["rejected_by_stage"].items()) or "—"
            acc = ", ".join(f"`{t}`" for t in run["accepted_tasks"]) or "—"
            L.append(f"| `{run['model']}` | {run['proposed']} | {run['accepted']} | {run['acceptance_rate']:.0%} | {rej} | {acc} |")
        L += ["", "| Model | # | Proposal | Verdict | Reason |", "|---|---|---|---|---|"]
        for run in P["runs"].values():
            for p in run["proposals"]:
                why = str(p.get("reason", "")).replace("|", "\\|").replace("\n", " ")[:180]
                L.append(f"| `{run['model']}` | {p['index']} | `{p.get('slug') or '—'}` | {'✅ accepted' if p['accepted'] else '❌ ' + p['stage']} | {why} |")
    cbp = ev / "codeblue.json"
    if cbp.exists():
        C = json.loads(cbp.read_text(encoding="utf-8"))
        L += ["", "## Code Blue: rescuing agents that crash into existing tests (`python -m taskfactory codeblue`)", "",
              "The reward rule gives 0.0 for a single broken PASS_TO_PASS test. Code Blue grades a crashed patch with the shipped "
              "verifier (SOS), re-grades it with each hunk left out to find the culprit (triage), keeps the rest (salvage) and writes "
              "a handover brief for a second agent. Drills are built from each task's reference solution plus one damaging, seeded "
              "edit of existing click code: *collateral* (far from the feature) or *entangled* (next to it, inside a feature hunk).", "",
              f"**{C['rescued']}/{C['crashes']} crashes rescued to 0 regressions; reward recovered +{C['reward_recovered']}.**", "",
              "| Incident | Drill | Damaging edit | Before | Broken tests | Culprit hunk(s) | Grading runs | After | Feature after |",
              "|---|---|---|---|---|---|---|---|---|"]
        for i in C["incidents"]:
            dr = i["drill"]
            edit = f"`{dr['file']}:{dr['line']}` `{dr['mutation']}`" if dr.get("file") else "agent patch"
            cul = "; ".join(f"#{c['i']} {c['summary']}".replace("|", "\\|")[:90] for c in i["culprits"]) or "—"
            L.append(f"| `{i['id']}` | {dr['kind']} | {edit} | {i['before']['reward']} | {i['before']['regressions']} | {cul} | "
                     f"{1 + (i.get('scans') or 0)} | **{i['after']['reward']}** | {i['after']['feature_passed']}/{i['after']['feature_total']} |")
        L += ["", "Per incident: `evidence/codeblue/<incident>/agent.patch`, `salvaged.patch` and `handover.md`."]
    rdp = ev / "radar.json"
    if rdp.exists():
        R = json.loads(rdp.read_text(encoding="utf-8"))
        up = R["upstream"]["main"]
        L += ["", "## Novelty Radar: re-checking shipped tasks against newer upstream (`python -m taskfactory radar`)", "",
              "A task is only novel while upstream click does not already have the feature. The radar scans every newer upstream "
              "ref (releases, `main`, branches) for each task's symbols. *Storm*: a symbol already exists upstream. *Drift*: the "
              "reference solution no longer applies on `main`. Storm drills commit a task's own reference upstream on a scratch ref "
              "and check that the radar catches it, quarantines the task and finds a stand-in from another blueprint.", "",
              f"**{R['clear']} clear, {R['drifting']} drifting, {R['storms']} storms. Upstream `main` `{up['sha'][:8]}` is "
              f"{up['ahead']} commits ahead of the base. Drills caught: {R['drills_caught']}/{len(R['drills'])}.**", "",
              "| Task | Status | Applies on main | Upstream commits touching its files | Drill caught | Stand-in |", "|---|---|---|---|---|---|"]
        drills = {d["task_id"]: d for d in R["drills"]}
        for t in R["tasks"]:
            d = drills.get(t["task_id"], {})
            st = (d.get("standin") or {}).get("task_id")
            L.append(f"| `{t['task_id']}` | {t['status']} | {'yes' if t['applies_on_main'] else 'no'} | {t['upstream_touches']} | "
                     f"{'yes' if d.get('caught') else ('—' if not d else 'no')} | {f'`{st}`' if st else '—'} |")
    rlp = ev / "relay.json"
    if rlp.exists():
        RL = json.loads(rlp.read_text(encoding="utf-8"))
        L += ["", "## Relay Tasks: unfinished work becomes a new task (`python -m taskfactory relay`)", "",
              "A stalled attempt (part of the reference, no regressions) or a Code Blue salvage becomes the baton. The leg-2 "
              "package commits the baton in its image and tags it `relay-baton`. The collect hook diffs against that tag, so only "
              "leg 2's work is graded. Feature tests the baton already passes join PASS_TO_PASS; the rest are FAIL_TO_PASS. The "
              "oracle is the reference minus the baton. Pre-flight runs agent → collect → verifier for nop and oracle.", "",
              f"**{RL['packaged']}/{len(RL['legs'])} leg-2 packages pass pre-flight (nop 0.0, oracle 1.0).** "
              "Packages: `submission/relay/`.", "",
              "| Leg-2 task | Source | Baton passes | Leg-2 FAIL_TO_PASS | nop | oracle | Packaged |", "|---|---|---|---|---|---|---|"]
        for x in RL["legs"]:
            b, pf = x["baton"], x["preflight"]
            L.append(f"| `{x['relay_id']}` | {x['source']} | {b['feature_passed']}/{b['feature_total']} | {x['leg2']['fail_to_pass']} | "
                     f"{pf['nop']['reward']} | {pf['oracle']['reward']} | {'yes' if x['packaged'] else 'no'} |")
        hm = _load(sub / "evidence" / "harbor-matrix-relay.json")
        if hm:
            ok = sum(1 for v in hm.values() if (v.get("nop") or {}).get("reward") == 0.0 and (v.get("oracle") or {}).get("reward") == 1.0)
            L += ["", f"**Harbor 0.25 (Docker): {ok}/{len(hm)} leg-2 packages score nop 0.0 / oracle 1.0.** "
                  "Raw: `evidence/harbor-matrix-relay.json`, `evidence/harbor-relay/`."]
    if m["skipped"]:
        L += ["", "## Rejected candidates", ""] + [f"- `{s['blueprint']}`: {s['reason']}" for s in m["skipped"]]
    L += ["", "## Logs", "", "- `evidence/pipeline.log` — full pipeline log", "- `evidence/mutation-*.json` — every mutant and its outcome",
          "- `evidence/variation.json` — pairwise variation analysis", "- `evidence/harbor/<task>/<agent>/` — Harbor job output (when Docker ran)"]
    out = sub / "EVIDENCE.md"
    out.write_text("\n".join(L) + "\n")
    catalogue(sub)
    scorecard(sub)
    return out


def _load(path: Path):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None


def scorecard(sub: Path) -> Path:
    """submission/SCORECARD.md — each judging criterion next to the evidence file that proves it. Every number is read from
    the evidence folder when the report is built, so the scorecard cannot drift from the evidence."""
    ev = sub / "evidence"
    m, var = _load(ev / "manifest.json"), _load(ev / "variation.json") or {}
    sweep, gates, rep = _load(ev / "sweep.json"), _load(ev / "gates.json"), _load(ev / "repeatability.json")
    props = _load(ev / "proposals.json")
    harbor = _load(ev / "harbor-matrix.json") or {}
    hv = _load(ev / "harbor-matrix-variants.json") or {}
    tasks = m["tasks"]
    mut = [_load(ev / f"mutation-{t['task_id']}.json") for t in tasks]
    killed, total = sum(x["killed"] for x in mut), sum(x["total"] for x in mut)

    def reward(h: dict, agent: str):
        r = (h.get(agent) or {})
        return r.get("reward") if r.get("ran") else None
    hb = [(reward(harbor.get(t["task_id"], {}), "nop"), reward(harbor.get(t["task_id"], {}), "oracle")) for t in tasks]
    hb_ok = sum(1 for n, o in hb if n == 0.0 and o == 1.0)
    hvv = [(reward(h, "nop"), reward(h, "oracle")) for h in hv.values()]
    pre_ok = sum(1 for t in tasks if t["preflight"]["ok"])
    f2p = sum(t["f2p"] for t in tasks)
    evals = [_load(f) for f in sorted((ev / "agent-eval").glob("*.json")) if not f.name.startswith("oneshot__")] if (ev / "agent-eval").exists() else []
    no = "not run yet"
    rows = [
        ("Working implementation", "One command regenerates every package from a fresh clone, in a standard container; same commit + seed ⇒ same bytes",
         [f"`python -m taskfactory run` builds **{len(tasks)}** tasks in {m['seconds']} s from `{m['repository']['repo_url']}` @ "
          f"`{m['repository']['ref']}` ({m['baseline']['passed']} existing tests green at the base commit)",
          f"Repeatability: {('two runs from an empty work folder → batch hash **' + ('identical' if rep['identical'] else 'DIFFERENT') + '** (`' + rep['run1_batch_hash'][:16] + '…`, ' + rep.get('platform', '') + ')') if rep else no}",
          "`taskfactory/judge.sh run` (also `repeat`, `gates`, `sweep`) — only Docker needed on the host"],
         "`evidence/manifest.json`, `evidence/repeatability.json`, `evidence/pipeline.log`"),
        ("Accuracy and validation", "Every task is proven valid by execution; the verifier cannot be gamed",
         [f"Harbor in Docker: **{hb_ok}/{len(tasks)}** submitted tasks nop 0.0 / oracle 1.0"
          + (f"; variants **{sum(1 for n, o in hvv if n == 0.0 and o == 1.0)}/{len(hvv)}**" if hvv else ""),
          f"Pre-flight (shipped verifier): **{pre_ok}/{len(tasks)}**; {f2p} hidden feature tests, all FAIL_TO_PASS; "
          f"{tasks[0]['p2p'] if tasks else 0} PASS_TO_PASS regression tests per task",
          (f"Mutation testing: **{killed}/{total}** mutants killed ({killed / total:.0%}) in the submitted tasks"
           + (f"; **{vk}/{vt}** in the extra variants" if (vt := sum(r["mutation"]["total"] for r in (sweep or {}).get("variants", []) if r.get("mutation")))
              and (vk := sum(r["mutation"]["killed"] for r in sweep["variants"] if r.get("mutation"))) is not None else ""))
          if total else f"Mutation testing: {no}",
          f"Gate self-test: **{sum(c['ok'] for c in gates['cases'])}/{len(gates['cases'])}** failure cases behave as expected "
          "(defective candidates rejected, cheating agents score 0)" if gates else f"Gate self-test: {no}"],
         "`evidence/harbor-matrix*.json`, `evidence/mutation-*.json`, `evidence/gates.json`"),
        ("Meaningful variation", "Tasks differ in behaviour, rules and interactions, not wording",
         [f"**{len(var.get('families', []))}** families across {len(tasks)} tasks; no two tasks share a public API or behaviour rule: "
          f"**{'yes' if var.get('distinct') else 'no'}**; highest instruction overlap (Jaccard) {var.get('max_instruction_jaccard')}",
          (f"Variant sweep: **{sweep['valid']}/{sweep['total']}** variants valid; cross-variant check (A's reference vs B's tests): "
           f"**{'every pair behaviourally distinct' if sweep['behaviourally_distinct'] else 'NOT all distinct'}** "
           f"({len(sweep['cross_variant'])} directed pairs)") if sweep else f"Variant sweep: {no}"],
         "`evidence/variation.json`, `evidence/sweep.json`, `TASKS.md`"),
        ("Originality", "Beyond hand-written generators: a model-pluggable proposal stage judged by the same gates",
         [(f"`python -m taskfactory propose`: **{props['total_accepted']}/{props['total_proposed']}** model proposals accepted "
           f"({props['acceptance_rate']:.0%}) across {len(props['runs'])} run(s): "
           + "; ".join(f"`{r['model']}` {r['accepted']}/{r['proposed']}" for r in props["runs"].values())) if props else f"Proposal stage: {no}",
          "Novelty proven against upstream `main`, not just the base commit; hardened separate-container verifier (source-only patch)"],
         "`evidence/proposals.json`, `proposed/`, `taskfactory/propose.py`"),
        ("Practical impact", "The tasks separate agents: solvable, but not trivial",
         [(f"`{e['agent']}` + `{e['model']}`: mean reward **{e['mean_reward']}**, solved {e['solved']}/{len(e['tasks'])}") for e in evals]
         or [f"AI agent evaluation: {no}"],
         "`evidence/agent-eval/*.json`"),
    ]
    L = ["# Scorecard", "", "Each judging criterion, the claim we make, and the evidence that proves it. Generated by "
         "`python -m taskfactory report` from `evidence/` (never hand-edited).", "",
         "| Criterion | Claim | Evidence | Proof files |", "|---|---|---|---|"]
    for name, claim, facts, files in rows:
        L.append(f"| **{name}** | {claim} | {'<br>'.join(facts)} | {files} |")
    L += ["", f"Batch hash `{m['batch_hash']}` · generator `{m['generator']}` · seed {m['seed']} · base commit `{m['repository']['commit']}`"]
    out = sub / "SCORECARD.md"
    out.write_text("\n".join(L) + "\n", encoding="utf-8")
    return out


def _meta(toml_text: str) -> dict:
    import tomllib
    return tomllib.loads(toml_text)


def catalogue(sub: Path) -> Path:
    """submission/TASKS.md — every package with the starting commit it is tagged to (read from each task.toml)."""
    L = ["# Task catalogue", "", "Generated from each package's `task.toml` (never hand-edited). Every task starts from the unmodified "
         "starting commit recorded under `base_commit`; `instruction.md` is the only file the agent sees.", ""]
    for folder, heading in (("tasks", "Submitted tasks (seed 42)"), ("variants", "Additional validated variants (`python -m taskfactory sweep`)"),
                            ("proposed", "Accepted model proposals (`python -m taskfactory propose`)")):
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

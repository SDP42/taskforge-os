# 11 · PS deep dive: what judges of "Coding Task Factory" will check, and what is still missing

This document compares TaskForge OS with the problem statement (PS), not with our own backlog. It restates the PS as
acceptance criteria and grades each criterion against code that exists today. Gaps are ranked by how much a judge
will care about them. It then lists 25 concrete additions and a 3-minute demo script. The research behind it covers the
2024–2026 work on building code benchmarks (sources in §5).

> **PS in one line:** a *reusable* system that turns an *existing codebase* into *realistic* coding tasks, each with
> **requirements + reference solution + automated tests**, plus **evidence** that the tasks are *different, reliable
> and repeatable*. Worked example: "add discount codes to a shopping app", covering requirements, implementation and a
> check that it works.

---

## 1. The PS as acceptance criteria, with current status

Legend: ✅ satisfied and demonstrable · ⚠️ partly satisfied or a judge can poke a hole in it · ❌ missing

| # | Acceptance criterion (judge's wording) | Status | Evidence in repo / hole a judge will find |
|---|---|---|---|
| AC1 | Tasks are **generated from an existing codebase**, not invented | ✅ | `factory/scanner.py` (AST scan, call-site refs), `lines/excavation.py`, `lines/mutation.py`, `advanced.higher_order` |
| AC2 | The system is **reusable** on a codebase I bring | ❌ | `config.DEPARTMENTS` is a hard-coded registry of 14 bundled `seed_codebases/*`. There is no import from a git URL or path, no auto-detection of the test command, and Python/pytest only |
| AC3 | Tasks are **realistic** software work | ⚠️ | `requirements.render` gives four ticket styles plus RAG context. But: (a) excavation tickets say "lost during a refactor", which is a synthetic tell; (b) mutation tickets name the exact function and file, so localisation is free; (c) blueprints create one *new standalone module* (`storefront/discounts.py`) and never touch `cart.py`, so nothing is multi-file |
| AC4 | Every task has **requirements** | ✅ | `requirements.render` → `markdown`, `acceptance_criteria`, `style`, `reporter` |
| AC5 | Every task has a **working reference solution** | ✅ | `solution_files` / `solution_patch` in `pipeline.build_task`; oracle solves 100% (`solvers.oracle`) |
| AC6 | Every task has **automated tests that validate it** | ✅ | `validator.gate`: FAIL_TO_PASS must be non-empty, oracle must pass the full suite (P2P). Null solver gets 0% |
| AC7 | Tests are **strong**, so a wrong solution cannot pass | ⚠️ | `mutscore` (90% kill), `gaphunter` (differential fuzzing), `advanced.overfit_hunt` (EvalPlus-style). But blueprint tests are 9–10 fixed example asserts (`blueprints.render_tests`), there are no property-based tests (`hypothesis` is not in `requirements.txt`), and no line/branch coverage is reported |
| AC8 | Tasks are **different** (diverse) | ⚠️ | `diversity.report` gives a mean similarity of 0.068 and the galaxy view (`visuals.galaxy`). But blueprint siblings reach 0.89 (`manifest.json` most_similar_pairs), and there are only three task *types* (implement-stub, fix-bug, add-feature) |
| AC9 | Tasks are **reliable** (valid, not flaky) | ✅ | `evidence.flake_scan` (K reruns), `evidence.health_card`, kernel tests in `backend/tests/test_kernel.py` |
| AC10 | Generation is **repeatable** | ✅/⚠️ | Seeded RNG, `pipeline.content_hash`, batch hash, Merkle root and proofs (`evidence.merkle/proof`), `visuals.repeatability_runs`. Hole: there is no environment lock (Python version, package hashes, OS image), so "same hash" is only shown on one machine |
| AC11 | The system **evaluates AI coding ability** | ⚠️ | `solvers.llm` (single-shot, **told the target file**), `local_llm`, reverters, IRT (`advanced.irt_fit`). It has no agent loop, no pass@k, no tokens/cost/time-to-solve, no trajectories, and no hidden-vs-visible test split shown to the solver |
| AC12 | The **discount-code example works end-to-end** | ⚠️ | `blueprints._discount_codes` and `custom_discount` produce requirements, oracle and tests, and the gate passes (`test_blueprint_discount_codes_is_valid`). But the feature is not wired into `cart.py` checkout, so "the shopping app has discount codes" is not tested at the integration level |
| AC13 | **Evidence is packaged** for a reviewer | ⚠️ | `health_card`, `export_swebench`, scenario PDF. Missing: a benchmark card / datasheet, a reproducibility manifest, and a one-command "reproduce everything" script with expected outputs |
| AC14 | Untrusted code (AI patches) **runs safely** | ⚠️/❌ | `sandbox.run_tests` uses a tempdir copy, a stripped `PATH` and a timeout. It has no network, CPU or memory limits and no container. `advanced._behaviour` / `gaphunter._load_module` **import solver-written patches into the API process** |
| AC15 | Tasks are **exportable / interoperable** | ⚠️ | `export_swebench` writes JSONL, but `base_commit` is a content hash rather than a real commit, there is no Docker image per instance, and the result does not run in the official harness |

**Bottom line:** the core contract (requirements + oracle + F2P/P2P tests + seeded hashes) is solid and better
evidenced than most entries will be. A judge will attack four things: **"can I point it at *my* repo?"**,
**"are these realistic, multi-file, issue-style tasks or toy single-function edits?"**, **"is anything beyond bug-fix
covered?"**, and **"is the AI evaluation rigorous (pass@k, agentic, cost)?"**.

---

## 2. Gaps ranked by judge impact

| Rank | Gap | Why a PS judge cares | Linked criteria |
|---|---|---|---|
| 1 | **No bring-your-own-repo** | "Reusable system" and "from an existing codebase" both imply *any* codebase. A fixed set of 14 seed repos looks like a curated demo | AC2 |
| 2 | **Discount example is not end-to-end in the app** | It is the PS's own example. Judges will look for requirements → a change to `cart.py`/checkout → integration tests → a pass shown live | AC12, AC3 |
| 3 | **Realism of issue text** | SWE-bench Verified was retired because tasks were underspecified or leaked hints. Our tickets name the function and file and use synthetic phrasing. R2E-Gym/SWE-smith back-translate diffs into issues that do not reveal the location | AC3 |
| 4 | **Narrow task taxonomy** | The PS says "realistic software development tasks". Real work includes refactors, performance, test writing, review, migrations, security and docs | AC8 |
| 5 | **Weak AI-evaluation protocol** | There is no pass@k (Codex unbiased estimator), no agent loop, no cost or time, and no partial-credit dashboard. Single-shot runs with the target file given overstate ability | AC11 |
| 6 | **Test quality not quantified per task** | EvalPlus, BigCodeBench (99% branch coverage) and CodeContests+ (TPR/TNR of tests) set the bar. We have mutation score but no coverage numbers and no property tests | AC7 |
| 7 | **Sandboxing** | Running untrusted AI patches in-process is the first thing a security-minded judge will flag. SWE-bench, Terminal-Bench/Harbor and METR all use containers | AC14 |
| 8 | **Python-only** | Multi-SWE-bench and SWE-bench Multimodal show that judges now expect more than one language. Even one JS/TS line would answer the question | AC2, AC8 |
| 9 | **Evidence packaging** | Judges have about 3 minutes. A benchmark card, datasheet and repro manifest turn our many metrics into one artefact they can trust | AC13 |
| 10 | **Interop is shallow** | An export that does not run in the official harness or Harbor/METR format is only a claim | AC15 |
| 11 | **Ambiguity handling** | OpenAI's 2026 audit found that 59% of hard Verified tasks had flawed tests or specs. We have `overfit_hunt` ambiguity detection but no "clarify or reject" step in the pipeline | AC3, AC7 |
| 12 | **Repeatability is shown on one machine only** | There are no lockfile or image digests, so a judge cannot rerun the generator and get the same root hash | AC10 |

---

## 3. 25 concrete additions

Effort: **S** < ½ day · **M** ½–2 days · **L** > 2 days. The ★ items are the top 8 (best impact per effort for the PS).

### A. Realism of requirements

| # | Name | What | Why it matters for the PS | How in this codebase | Effort |
|---|---|---|---|---|---|
| 1 ★ | **Discount Codes, End-to-End** | A multi-file feature blueprint: add a `discounts.py` module **and** wire it into `cart.Cart.checkout()` (new `apply_code()` method, total recomputed, invalid code raises a domain error). Integration tests exercise cart → checkout | This is the PS's own example, done the way a shopping app actually would. It shows a multi-file change and integration tests | New builder `_discount_codes_e2e` in `lines/blueprints.py`. `Rendered` gains `extra_files: dict[str,str]` for the `cart.py` patch. `render_tests` emits unit and integration tests (`Cart().add(...).apply_code(...).total`). Add a `multi_file=True` difficulty feature in `difficulty.features` | M |
| 2 ★ | **Issue back-translator (no-leak tickets)** | Rewrite mutation/HOM tickets as a user-visible symptom with **no function or file names**: "Customers with exactly ₹50 carts aren't getting free shipping". Keep a `location_hint` level (0 = none, 1 = module, 2 = function) as a difficulty knob | R2E-Gym/SWE-smith style. It removes free localisation and answers "realistic?" | `requirements.render`: new `_symptom_from_failure(symptoms, c)` that maps the F2P assertion's inputs and outputs to domain prose using the docstring. Optional LLM rewrite via `solvers.llm`'s HTTP client, with a deterministic template fallback. Store `hint_level` in `params` so the hash stays seeded | M |
| 3 | **Ambiguity gate (clarify-or-reject)** | Before emitting a task, run N diverse solvers. If ≥2 pass the visible tests but disagree on fuzzed inputs, either add the missing acceptance criterion automatically from the reference's behaviour on the disputed input, or reject the task | Addresses the main reason SWE-bench Verified was retired (underspecified specs vs. narrow tests) | Promote `advanced.overfit_hunt` ambiguity logic into `pipeline.build_task` as an optional stage. Add `requirements.add_clarification(task, input, expected)` | M |
| 4 | **Persona & noise shuffler** | Render the same task as a customer email, Slack thread, Sentry stack trace or PM spec, with controlled noise (typos, irrelevant detail, a wrong first guess from the reporter) | Real tickets are messy. Shows robustness and gives more requirement diversity without new code | Extend `requirements.STYLES` plus per-style templates. Add `noise` as a seeded param. Measure pass-rate variance across personas in `EvalLab.tsx` | S |
| 5 | **Git-archaeology line** | Mine real bug-fix commits (PyDriller or plain `git log -p`) from an imported repo. Reverse the fix to get the starter and use the commit's tests as F2P | Tasks born from *real* history are the strongest realism argument (SWE-bench, SWE-rebench, SWE-bench-Live) | New `lines/archaeology.py` → `candidates(repo)`. Filter commits whose diff touches source and tests. Reuse `validator.gate` | M |

### B. Multi-language / multi-repo (bring your own repo)

| # | Name | What | Why | How | Effort |
|---|---|---|---|---|---|
| 6 ★ | **Repo Importer (git URL → codebase)** | `POST /repos/import {url, ref}` clones (shallow, pinned SHA), detects the language and test command, runs the suite once to record the green baseline, and registers it as a dynamic department | Directly answers "reusable" and "existing codebase". It is the single most-asked judge question | New `factory/repos.py`: `import_repo(url, ref)`, `detect_runner(root)` (pytest/`npm test`/`go test`/`cargo test`), `baseline(root)`. Turn `config.DEPARTMENTS` into a registry loaded from `data/repos.json` plus seeds. `sandbox.run_tests` takes a `Runner` with `cmd` and a `parse_report` (JUnit XML works for jest/vitest/go-junit-report/cargo2junit). UI: an "Import repo" form in `Factory.tsx` | L |
| 7 | **Language-agnostic mutation line (JS/TS)** | Use tree-sitter for mutation operators (cmp flip, off-by-one, boolean negate) in JS/TS so the bug-injection line runs on non-Python repos | Multi-SWE-bench / SWE-bench M show judges expect more than Python. One extra language is enough to make the point | `lines/mutation_ts.py` using `tree-sitter` plus `tree-sitter-javascript` (MIT). Same `Edit`/`apply_edit` interface as `mutation.py`. Add one seed repo `seed_codebases/web_checkout` (TS, vitest) | M |
| 8 | **Per-repo environment capsule** | Record the Python/Node version, lockfile hash, OS and the sandbox image digest for every imported repo and every task | Makes "repeatable" hold on other machines, not only on ours | `factory/capsule.py`: `capture(root)` → dict stored in the task under `env`. Include it in `content_hash` | S |

### C. Test quality

| # | Name | What | Why | How | Effort |
|---|---|---|---|---|---|
| 9 ★ | **Property-based hidden tests** | For every blueprint and excavation task, add Hypothesis tests that compare the candidate with the reference on generated inputs (differential), plus invariants such as `0 ≤ apply_discount(x) ≤ x` | Same idea as EvalPlus: example tests miss wrong solutions. Gives a measurable jump in test strength | Add `hypothesis` to `requirements.txt`. `blueprints.render_tests` emits a `@given(...)` test using strategies derived from `Rendered.cases` types. Invariants declared per blueprint in `Rendered.properties`. Fixed `derandomize=True` keeps it repeatable | M |
| 10 ★ | **Per-task test-strength card** | Report line and branch coverage of the hidden tests on the reference, the mutation score of the hidden tests on the target function, and the overfit-hunter result, as `task.test_quality` | BigCodeBench/CodeContests+ quantify test quality per item. Judges want a number per task, not only a global one | Run `coverage run --branch -m pytest` inside `sandbox.run_tests` when `coverage=True`. Parse `coverage json`. Join with the `mutscore` kill matrix filtered to F2P tests. Show it in the task drawer | M |
| 11 | **Test-oracle TPR/TNR check** | Run the hidden tests against K known-correct variants (refactored oracle) and K known-wrong ones (mutants). The tests must accept every correct variant and reject every wrong one | Shows the tests neither *reject valid solutions* (OpenAI's main Verified finding) nor accept wrong ones | `validator.oracle_check(task)`: correct variants come from AST-equivalent rewrites (rename locals, reorder independent statements) and wrong variants from `mutation.find_edits`. Store `tpr`/`tnr` | M |

### D. Task types beyond bug-fix / implement

| # | Name | What | Why | How | Effort |
|---|---|---|---|---|---|
| 12 ★ | **Test-writing tasks (TestGenEval-style)** | Starter = source with its test file removed. Requirement = "write tests for module X". Scoring = the solver's tests pass on the reference **and** kill ≥ T% of held-out mutants, plus coverage | Turns `mutscore`/`gaphunter` into a whole new task family. TestGenEval shows this is a recognised capability | `lines/testgen.py`: `candidates(dept)` deletes `tests/test_<mod>.py`. A new gate mode `validator.gate_testgen` runs the solver tests against the oracle (must pass) and N mutants (kill rate). Score is partial credit | M |
| 13 | **Refactor tasks** | The starter has duplicated or deeply nested code (generated by inlining helpers or unrolling loops from the original). The requirement is to reduce complexity without changing behaviour. Hidden tests = P2P plus a complexity budget check | Refactoring is everyday dev work, and it tests "don't break things" | `lines/refactor.py`: AST inlining of helper calls into callers. The gate asserts `scanner.cyclomatic(new) ≤ budget` through a generated meta-test that parses the solution file | M |
| 14 | **Performance tasks** | The starter is a quadratic version of a function (e.g. list-membership in a loop). Hidden tests = behaviour plus a deterministic **operation-count** budget, not wall-clock time | Common in real backlogs. An operation-count budget keeps it repeatable | `lines/perf.py`: template rewrites (set→list, memo removal). Tests use an instrumented input type that counts `__eq__`/`__hash__` calls | M |
| 15 | **Security-fix tasks** | Inject CWE patterns (SQL string concatenation, path traversal, missing auth check, weak hashing) into seed code. Hidden tests include an exploit test that must fail before and pass after | Security is a high-signal category for judges and fits the `security/guard` department | `lines/security.py` with 4–5 CWE templates. Exploit tests rendered like blueprint tests. Tag skills `cwe-89`, `cwe-22` | M |
| 16 | **API migration tasks** | Deprecate a function in the codebase (rename, or change the signature from positional to keyword arguments) and require all call sites to be updated | A multi-file task by construction (call sites come from `scanner.test_references` plus the AST call graph) | `lines/migration.py`: rewrite the definition and keep a shim that raises `DeprecationWarning` as error. F2P = tests run with `-W error::DeprecationWarning` | M |
| 17 | **Code-review tasks** | Show the solver a diff (one of our mutants presented as a PR) and ask whether to approve, plus which line is wrong. Scoring checks the verdict and the line | Covers the "review" half of software work. Cheap, because mutants already know where the bug is | `lines/review.py` reuses `mutation.candidates`. 50% are clean refactors as negatives. The solver returns JSON. New scorer in `solvers.evaluate` when `task.kind == "review"` | S |
| 18 | **Docs/docstring tasks** | Remove a docstring and ask for one. Grading: doctest examples must run, and parameter names must match the signature | A cheap extra category that is fully executable | `lines/docs.py`. A generated test runs `doctest.run_docstring_examples` and checks the documented params against `inspect.signature` | S |

### E. Evaluation protocol

| # | Name | What | Why | How | Effort |
|---|---|---|---|---|---|
| 19 ★ | **pass@k + cost/time ledger** | Sample n attempts per task, report unbiased pass@1/5/10, and record input/output tokens, $ cost, wall time and attempts-to-first-pass per run | Standard since Codex/HumanEval. Judges compare models on *both* accuracy and cost | `solvers.evaluate(task, solver, n=..)` loops. `metrics.pass_at_k(n, c, k) = 1 - comb(n-c,k)/comb(n,k)`. Parse `usage` from the Anthropic/Ollama responses. Save in `data/runs/*.json`. Leaderboard columns in `Arena.tsx` | S |
| 20 | **Agentic solver with trajectories** | A ReAct-style loop with tools `read_file`, `grep`, `edit`, `run_visible_tests`, step budget and no target-file hint. Every step is logged | SWE-agent/OpenHands-style evaluation is the norm now. Trajectories also support R2E-Gym-style "hybrid verifier" analysis | `factory/agent.py`: tool proxy over the tempdir from `sandbox`. Steps saved to `data/trajectories/<run>/<task>.jsonl`. Replay view in `EvalLab.tsx` | L |
| 21 | **Visible vs hidden test split** | Give the solver a visible subset (e.g. 1 F2P plus the P2P suite). Score on the hidden full set. Report the visible→hidden generalisation gap | Mirrors real development (you see some tests, CI has more) and measures overfitting directly | `pipeline.build_task` splits `fail_to_pass` with the seeded RNG into `visible`/`hidden`. `solvers.llm`/agent see only the visible ones. The evaluate output adds `hidden_pass` | S |

### F. Evidence and reporting

| # | Name | What | Why | How | Effort |
|---|---|---|---|---|---|
| 22 ★ | **Benchmark card + datasheet + repro manifest** | Auto-generated `BENCHMARK_CARD.md`/PDF covering composition by line/type/department/difficulty, construction process, validation stats, test-quality distribution, known limitations, intended uses and licence (Datasheets-for-Datasets headings). Also `repro.json`: seed, git SHA of the generator, env capsule, batch hash, Merkle root, and the expected numbers | Turns many dashboards into one artefact a judge can read in 60 seconds and check | `reports.benchmark_card()` pulls from `store.manifest`, `evidence.health_card`, `mutscore.load`, `advanced.irt_fit`. Reuse the reportlab code from the scenario PDF. Route `GET /evidence/card.pdf` | S |
| 23 | **`make reproduce` one-shot** | A script that, on a clean machine, installs locked deps, regenerates seed 42, checks the batch hash and Merkle root against `repro.json`, and runs oracle/null/flake checks. Prints PASS/FAIL per PS claim | "Repeatable" proven by the judge's own run, not by our screenshot | `backend/app/cli.py reproduce` subcommand plus a `uv.lock`. Exit code ≠ 0 on any mismatch | S |
| 24 | **Harness-grade exports (SWE-bench / Harbor / METR)** | Real git repos per task (`git init` the starter, commit, use the SHA as `base_commit`), a Dockerfile per codebase, and folders in Terminal-Bench/Harbor format (`instruction.md`, `task.toml`, `environment/`, `tests/`, `solution/`) | Interop is the proof of reusability. Graders can run our tasks in *their* harness | Extend `evidence.export_swebench` and add `export_harbor(dir)`. Keep `content_hash` → `base_commit` mapping in the manifest | M |

### G. Safety

| # | Name | What | Why | How | Effort |
|---|---|---|---|---|---|
| 25 | **Container sandbox + no in-process exec** | Run every solver patch in a throwaway container (`docker run --network=none --memory=512m --cpus=1 --pids-limit=128 --read-only` plus a tmpfs workdir), with a fallback to the current tempdir runner plus `resource.setrlimit` when Docker is absent. Move `advanced._behaviour`/`gaphunter._load_module` evaluation of *solver* code into the same sandbox (subprocess plus JSON I/O) | AI-written code is untrusted. SWE-bench, Harbor and METR are all container-based. Removes the most obvious security objection | `sandbox.run_tests(..., backend="docker"|"local")`. One base image per language (`python:3.12-slim` plus pinned deps). `sandbox.call_fn(src, func, inputs)` subprocess helper replaces in-process `exec` for patches | M |

### Top 8 (★), in build order
1. **#19 pass@k + cost ledger** (S): instant rigor upgrade on existing solvers.
2. **#22 Benchmark card + repro manifest** (S): the 60-second judge artefact.
3. **#1 Discount Codes end-to-end** (M): the PS example done properly, multi-file plus integration tests.
4. **#2 Issue back-translator** (M): realistic, non-leaking tickets.
5. **#9 Property-based hidden tests** (M) + **#10 test-strength card** (M): measurable test quality.
6. **#12 Test-writing tasks** (M): a new task family reusing `mutscore`.
7. **#6 Repo importer** (L): BYO repo, which answers "reusable". Even a Python-only first version is enough.
8. **#25 Container sandbox** (M): closes the safety hole.

---

## 4. 3-minute demo script (each PS deliverable mapped to a screen)

| t | Screen (route / app) | What to say | What they see | PS deliverable |
|---|---|---|---|---|
| 0:00–0:15 | Landing → `/os` Command Center | "TaskForge turns any codebase into validated coding tasks. Here are 14 company codebases, and we will import a fifteenth live." | Department districts, task counter, health grade A | Framing |
| 0:15–0:45 | **Factory** app → *Import repo* (#6), paste a small public Python repo URL | "Clone, detect pytest, record a green baseline, mine candidates." | Live log: scanned N functions → M candidates → gate verdicts streaming | **D1** pipeline from an existing codebase |
| 0:45–1:25 | **Factory** → blueprint *Discount Codes (E2E)* (#1) with a chosen code `FESTIVE20`, min ₹500, expiry | "This is the PS example. The factory writes the ticket, implements the feature across `discounts.py` and `cart.py`, and writes unit, integration and property tests." | Ticket (user-story style, no file names) → diff of 2 files → test list → **gate: starter FAIL 11 / oracle PASS 11, P2P 24/24** | **D2** requirements + reference + tests |
| 1:25–1:50 | Task drawer → **Test-strength card** (#10) | "Are the tests any good? 100% branch coverage on the reference, 94% of mutants killed, and 0 of 3 wrong-but-plausible patches survive the property tests." | Coverage bar, kill matrix, overfit-hunter result | **D2** test validity |
| 1:50–2:20 | **Arena / Eval Lab** | "Oracle 100%, null 0%, so the gate is calibrated. Real models: pass@1 and pass@5 with cost per solved task, across task types: bug-fix, feature, refactor, test-writing, security." | Leaderboard with pass@k, $/solve, per-type heatmap, IRT difficulty curve | Evaluate AI capability |
| 2:20–2:40 | **Galaxy** (diversity) + type/difficulty histograms | "Different: 84+ tasks, 8 task types, mean similarity 0.07, near-duplicates rejected." | 3D embedding galaxy, clusters coloured by type | **D3** different |
| 2:40–2:55 | **Repeatability** view → run seed 42 twice and seed 43 once | "Repeatable: same seed gives the same Merkle root, a different seed gives a different but equally valid batch. Flake sentinel: 0 flaky over 3 reruns. Everything runs in a network-less container." | Two identical roots, one different. Flake = 0. Sandbox badge | **D3** reliable + repeatable |
| 2:55–3:00 | Download **Benchmark Card PDF** + `repro.json` (#22) | "One command, `taskforge reproduce`, re-derives every number on your machine." | PDF thumbnail | Evidence pack |

Fallbacks: if the network is down, import a local path instead of a URL. If there is no LLM key, show the cached run
from `data/runs/` and say so.

---

## 5. Sources consulted

- SWE-smith: Scaling Data for Software Engineering Agents: https://arxiv.org/abs/2504.21798
- SWE-Bench Pro: Can AI Agents Solve Long-Horizon SE Tasks?: https://arxiv.org/abs/2509.16941 · https://labs.scale.com/papers/swe_bench_pro
- R2E-Gym: Procedural Environments and Hybrid Verifiers: https://arxiv.org/abs/2504.07164 · https://github.com/ServiceNow/R2E-Gym
- SWE-Gym: Training SE Agents and Verifiers: https://arxiv.org/abs/2412.21139
- SWE-bench-Live: https://arxiv.org/abs/2505.23419
- Multi-SWE-bench: https://arxiv.org/abs/2504.02605
- SWE-bench Multimodal: https://arxiv.org/abs/2410.03859 · https://swebench.com/multimodal
- SWE-rebench: https://arxiv.org/abs/2505.20411
- OpenAI, Introducing SWE-bench Verified: https://openai.com/index/introducing-swe-bench-verified/
- OpenAI, Why we no longer evaluate SWE-bench Verified (Feb 2026): https://openai.com/index/why-we-no-longer-evaluate-swe-bench-verified
- SWE-bench Docker harness: https://www.swebench.com/SWE-bench/reference/harness/ · https://github.com/SWE-bench/SWE-bench
- Commit0: Library Generation from Scratch: https://arxiv.org/abs/2412.01769 · https://github.com/commit-0/commit0
- TestGenEval: https://arxiv.org/abs/2410.00752 · https://testgeneval.github.io
- EvalPlus / HumanEval+: https://arxiv.org/abs/2305.01210
- CRUXEval: https://arxiv.org/abs/2401.03065
- CodeContests+: https://arxiv.org/abs/2506.05817
- LiveCodeBench: https://arxiv.org/abs/2403.07974
- BigCodeBench: https://arxiv.org/abs/2406.15877
- RepoBench (seen only in search summaries, page not opened): https://arxiv.org/abs/2306.03091
- Terminal-Bench / Harbor task format: https://www.tbench.ai/docs/task-overview · https://harborframework.com/docs/tasks · https://github.com/harbor-framework/terminal-bench
- METR Task Standard: https://github.com/METR/task-standard · https://metr.org/blog/2024-02-29-metr-task-standard/
- Codex / HumanEval, unbiased pass@k: https://arxiv.org/abs/2107.03374
- Datasheets for Datasets: https://arxiv.org/abs/1803.09010

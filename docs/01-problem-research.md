# 01 · Problem Research — "Coding Task Factory"

## 1. The problem statement, restated

> Build a **reusable system** that creates **realistic software development tasks**, complete with
> **requirements**, **working reference solutions**, and **automated tests**, to evaluate AI coding capability.
> Show evidence the system produces **different** (diverse), **reliable** (valid) and **repeatable** (deterministic) challenges.

| # | Deliverable | What "done" really means |
|---|---|---|
| D1 | Pipeline that generates tasks **from an existing codebase** | Tasks are grounded in real code (files, functions, call graph), not free-floating LeetCode prompts |
| D2 | Reference implementations + tests **validating each task** | Every task ships with an oracle patch and a hidden test-suite; the oracle provably passes, the broken starting state provably fails |
| D3 | Evidence of **diversity, reliability, repeatability** | Metrics + dashboards: similarity matrix, validation pass-rate, seed → identical hash |

## 2. Why this is hard (and why most "task generators" are useless)

1. **Validity** — an LLM can write a task + solution + tests that *look* right, but the tests don't exercise the feature or the solution doesn't pass. → **Execution-based validation**, not vibes.
2. **Fail-to-pass guarantee** — a test that already passes *before* the change is worthless. We adopt SWE-bench's `FAIL_TO_PASS` / `PASS_TO_PASS` contract.
3. **Contamination** — public benchmarks leak into training data. A *factory* minting fresh, parametrised tasks on private codebases sidesteps memorisation.
4. **Diversity collapse** — naive generation yields 50 variants of "add a field". We need a **taxonomy** + **diversity metric** with near-duplicate rejection.
5. **Repeatability** — same seed + same codebase ⇒ byte-identical task bundle (content hash).
6. **Difficulty calibration** — tasks must span easy → hard, with an explainable estimate.

## 3. Prior art

| System | Idea we borrow | Gap we fill |
|---|---|---|
| **SWE-bench / Verified** | Real issues, FAIL_TO_PASS / PASS_TO_PASS, execution harness | Static, contaminated, expensive to extend |
| **SWE-smith** | *Synthesise* tasks by breaking working repos (procedural AST mutations, LM rewrites) | Applied per business domain + parametric feature blueprints + UI |
| **SWE-Gym / R2E-Gym** | Executable environments for agent training | Diversity + difficulty scoring |
| **HumanEval / MBPP / LiveCodeBench** | Function-level problems with unit tests; freshness | Not repo-grounded |
| **Mutation testing (mutmut, PIT)** | Bug-injection operators; "killed mutant" = caught by a test | Killed mutants become *bug-fix tasks* |
| **Commit0 / DevBench** | "Implement from spec" | Function/feature granularity |

## 4. Task-generation strategies ("factory lines")

| Line | How a task is born | Reference solution | Tests |
|---|---|---|---|
| **L1 · Feature Excavation** | AST-pick a function, replace its body with `raise NotImplementedError`, write requirements from signature + docstring + call sites (RAG) | Original body | Tests touching the function (FAIL_TO_PASS) + rest of suite (PASS_TO_PASS) |
| **L2 · Bug Injection** | AST mutation operator (off-by-one, flipped comparison, wrong arithmetic, negated condition, wrong constant). Keep only **killed** mutants | Original code | Tests that kill the mutant |
| **L3 · Feature Blueprints** | Hand-authored parametrised recipes per department (e.g. *discount codes* with `{percent|fixed} × min_order × expiry`) | Rendered from template | Rendered from the same parameters |
| **L4 · Refactor / Perf** *(roadmap)* | Keep behaviour, improve complexity | Optimised version | Behaviour tests + timing budget |
| **L5 · LLM-authored** *(roadmap, optional)* | Generative model proposes tasks from retrieved code (RAG); factory **executes and filters** | LLM patch if validated | LLM tests if FAIL→PASS holds |

Every line feeds the same **Validation Gate**:

```
starter repo + hidden tests  → must FAIL   (task is real)
starter repo + oracle patch  → must PASS   (task is solvable)
oracle repo  + full suite    → must PASS   (no collateral damage)
generate(seed) twice         → same hash   (repeatable)
```

## 5. The brief's example, worked through

> *"Add discount codes to a shopping app."*

* Codebase: `sales/storefront` (catalog, cart, checkout).
* Blueprint `sales.discount_codes`, parameters from a seeded RNG: `kind=percent, value=15, min_order=50, expires=2026-12-31`.
* Requirements rendered in PM language + acceptance criteria.
* Reference solution: `apply_discount(...)` implementation.
* Tests: generated pytest cases (valid code, below minimum, expired, unknown, case-insensitive, rounding).
* Gate proves tests fail on the starter repo and pass with the oracle.
* A different seed yields a *different but equally valid* variant.

## 6. Scope expansion — "Company as an Operating System"

* The company is an OS; each **department is a process** with its own codebase.
* The **kernel** is the factory: scheduler → generator → sandbox → validator → scorer.
* Departments, modules, functions and tasks form a live **knowledge graph** (digital twin) rendered in 3D.
* Departments: **Sales, Marketing, HR, Finance, Operations, Support** (+ roadmap: Legal, Engineering, Data).

## 7. Success metrics

| Metric | Target |
|---|---|
| Tasks generated & validated | ≥ 60 across 6 departments |
| Gate pass rate on emitted tasks | 100 % (rejections reported) |
| Repeatability | 100 % identical hashes across two runs, same seed |
| Diversity | mean pairwise cosine similarity of requirements < 0.35 |
| Difficulty spread | all of `easy / medium / hard` populated |
| Solver evaluation | oracle = 100 %, null solver = 0 %, LLM solver = reported |

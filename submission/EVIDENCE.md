# Validation evidence — https://github.com/pallets/click.git @ 8.5.1

- Base commit: `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` (2026-11-05T22:25:43-08:00), licence BSD-3-Clause
- Upstream `main` checked for novelty: `08b803cf32ceb2ae6a772c62d5da42757a897d44`
- Baseline at the base commit: **2433 tests passed, 0 failed** (26 skipped by the repository's own markers)
- Generator `taskforge-track1/1.0`, seed 42, batch hash `2798681eba749fa344349bc8b643ff2aeee65571add114035cebe880f984ae8b`, pipeline run 183.4 s

## Validation matrix

| Task | Family | F2P | P2P | Pre-flight nop | Pre-flight oracle | `harbor lint` | Harbor nop | Harbor oracle |
|---|---|---|---|---|---|---|---|---|
| `click-bytesize-param-type-1024` | new-param-type | 24 | 2433 | 0.0 | 1.0 | ok | 0.0 | 1.0 |
| `click-duration-param-type-seconds` | new-param-type | 21 | 2433 | 0.0 | 1.0 | ok | 0.0 | 1.0 |
| `click-choice-suggestions-06` | changed-error-behaviour | 6 | 2433 | 0.0 | 1.0 | ok | 0.0 | 1.0 |
| `click-option-conflicts` | option-interaction | 5 | 2433 | 0.0 | 1.0 | ok | 0.0 | 1.0 |
| `click-command-examples-prompt` | help-output | 4 | 2433 | 0.0 | 1.0 | ok | 0.0 | 1.0 |
| `click-prompt-max-attempts` | interactive-input | 5 | 2433 | 0.0 | 1.0 | ok | 0.0 | 1.0 |

Expected: nop = 0.0 (feature tests fail, every regression test passes) and oracle = 1.0. Pre-flight runs the shipped `tests/grade.py` exactly as the container does, emulating the agent container → collect hook → clean verifier container.

## Mutation testing (do the hidden tests catch broken implementations?)

Single-token mutants are planted only in the lines the reference solution adds (docstrings excluded). A mutant counts as killed when the feature tests fail, or — if they pass — when the repository's own suite fails.

| Task | Mutants | Killed | by feature tests | by regression tests | Survivors |
|---|---|---|---|---|---|
| `click-bytesize-param-type-1024` | 15 | 15 | 15 | 0 | — |
| `click-duration-param-type-seconds` | 17 | 17 | 17 | 0 | — |
| `click-choice-suggestions-06` | 5 | 4 | 3 | 1 | `1 → 2` (line 504) |
| `click-option-conflicts` | 5 | 5 | 5 | 0 | — |
| `click-command-examples-prompt` | 5 | 5 | 5 | 0 | — |
| `click-prompt-max-attempts` | 11 | 11 | 11 | 0 | — |

**Overall: 57/58 mutants killed.** Every survivor is listed above with its analysis in the technical write-up.

## Task variation

- Families: changed-error-behaviour, help-output, interactive-input, new-param-type, option-interaction (5 distinct kinds of change across 6 tasks)
- No two tasks share a public API or a behaviour rule: **yes**
- Highest instruction-word overlap between any two tasks (Jaccard): 0.398

| Task A | Task B | Same family | Shared files | Instruction Jaccard |
|---|---|---|---|---|
| bytesize-param-type-1024 | duration-param-type-seconds | yes | src/click/__init__.py, src/click/types.py | 0.398 |
| bytesize-param-type-1024 | choice-suggestions-06 | no | src/click/types.py | 0.153 |
| bytesize-param-type-1024 | option-conflicts | no | — | 0.129 |
| bytesize-param-type-1024 | command-examples-prompt | no | — | 0.118 |
| bytesize-param-type-1024 | prompt-max-attempts | no | — | 0.16 |
| duration-param-type-seconds | choice-suggestions-06 | no | src/click/types.py | 0.158 |
| duration-param-type-seconds | option-conflicts | no | — | 0.139 |
| duration-param-type-seconds | command-examples-prompt | no | — | 0.107 |
| duration-param-type-seconds | prompt-max-attempts | no | — | 0.148 |
| choice-suggestions-06 | option-conflicts | no | — | 0.17 |
| choice-suggestions-06 | command-examples-prompt | no | — | 0.168 |
| choice-suggestions-06 | prompt-max-attempts | no | — | 0.17 |
| option-conflicts | command-examples-prompt | no | src/click/core.py | 0.221 |
| option-conflicts | prompt-max-attempts | no | — | 0.184 |
| command-examples-prompt | prompt-max-attempts | no | — | 0.132 |

## Repeatability

Two complete runs from an empty work folder (fresh clone, fresh virtualenv): batch hash run 1 `2798681eba749fa3…`, run 2 `2798681eba749fa3…` → **identical** (6/6 task content hashes identical).

## Logs

- `evidence/pipeline.log` — full pipeline log
- `evidence/mutation-*.json` — every mutant and its outcome
- `evidence/variation.json` — pairwise variation analysis
- `evidence/harbor/<task>/<agent>/` — Harbor job output (when Docker ran)

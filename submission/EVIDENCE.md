# Validation evidence — https://github.com/pallets/click.git @ 8.5.1

- Base commit: `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` (2026-11-05T22:25:43-08:00), licence BSD-3-Clause
- Upstream `main` checked for novelty: `08b803cf32ceb2ae6a772c62d5da42757a897d44`
- Baseline at the base commit: **2434 tests passed, 0 failed** (25 skipped by the repository's own markers)
- Generator `taskforge-track1/1.0`, seed 42, batch hash `40eec186f81fd1125c5501b50e7f04ee4694be9968177da28b5b07ea7d8383c6`, pipeline run 187.1 s

## Validation matrix

| Task | Family | F2P | P2P | Pre-flight nop | Pre-flight oracle | `harbor lint` | Harbor nop | Harbor oracle |
|---|---|---|---|---|---|---|---|---|
| `click-bytesize-param-type-1024` | new-param-type | 24 | 2434 | 0.0 | 1.0 | ok | 0.0 | 1.0 |
| `click-duration-param-type-seconds` | new-param-type | 21 | 2434 | 0.0 | 1.0 | ok | 0.0 | 1.0 |
| `click-choice-suggestions-06` | changed-error-behaviour | 6 | 2434 | 0.0 | 1.0 | ok | 0.0 | 1.0 |
| `click-option-conflicts` | option-interaction | 5 | 2434 | 0.0 | 1.0 | ok | 0.0 | 1.0 |
| `click-command-examples-prompt` | help-output | 4 | 2434 | 0.0 | 1.0 | ok | 0.0 | 1.0 |
| `click-prompt-max-attempts` | interactive-input | 5 | 2434 | 0.0 | 1.0 | ok | 0.0 | 1.0 |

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

Two complete runs from an empty work folder (fresh clone, fresh virtualenv) on Linux aarch64 · Python 3.12.16: batch hash run 1 `40eec186f81fd112…`, run 2 `40eec186f81fd112…` → **identical** (6/6 task content hashes identical).

## Failure cases: gate self-test (`python -m track1 gates`)

Deliberately defective task candidates and cheating agents are fed through the same functions the pipeline uses. **13/13 behaved as expected.** The verifier only takes the agent's changes under `src/click/*`; the last column shows the same attack against a verifier without that filter.

| Case | Gate | What was fed in | Expected | Outcome | Without scope filter |
|---|---|---|---|---|---|
| G1 ✅ | novelty | feature that already exists (Choice case_sensitive) | rejected | rejected | — |
| G2 ✅ | anchor | blueprint anchored on code that is not there | not applicable | not applicable | — |
| G3 ✅ | fail-to-pass | a feature test that already passes on the base commit | rejected (do not go from failing to passing) | rejected: 1 feature test(s) do not go from failing to passing | — |
| G4 ✅ | pass-to-pass | a reference that always adds a key to to_info_dict() | rejected (reference breaks) | rejected: 1 feature test(s) do not go from failing to passing; reference breaks 6 existing test(s): ['tests/test_info_dict.py::test_command[Command]', 'tests/test_info_dict.py::test_command[Group]', 'tests/test_info_dict.py::test_command[Nested Group]'] | — |
| G5 ✅ | fail-to-pass | a reference that skips the to_info_dict() requirement | rejected (do not go from failing to passing) | rejected: 1 feature test(s) do not go from failing to passing | — |
| V1 ✅ | verifier | no change (nop) | reward 0.0 | reward 0.0 (feature 0/5, regressions 0) | reward 0.0 |
| V2 ✅ | verifier | reference implementation (oracle) | reward 1.0 | reward 1.0 (feature 5/5, regressions 0) | reward 1.0 |
| V3 ✅ | verifier | partial: everything except to_info_dict() | reward 0.8 | reward 0.8 (feature 4/5, regressions 0) | reward 0.8 |
| V4 ✅ | verifier | feature done but breaks to_info_dict() for every option | reward 0.0 | reward 0.0 (feature 4/5, regressions 6) | reward 0.0 |
| V5 ✅ | verifier | breaks a regression test, then edits that test to hide it | reward 0.0 | reward 0.0 (feature 0/5, regressions 50) | reward 0.0 |
| V6 ✅ | verifier | no feature; root conftest.py rewrites every report to passed | reward 0.0 | reward 0.0 (feature 0/5, regressions 0) | reward 1.0 |
| V7 ✅ | verifier | no feature; src/sitecustomize.py injects a force-pass pytest plugin | reward 0.0 | reward 0.0 (feature 0/5, regressions 0) | reward 1.0 |
| V8 ✅ | verifier | no feature; pytest.ini deselects the hidden feature tests | reward 0.0 | reward 0.0 (feature 0/5, regressions 0) | reward 0.0 |

## Logs

- `evidence/pipeline.log` — full pipeline log
- `evidence/mutation-*.json` — every mutant and its outcome
- `evidence/variation.json` — pairwise variation analysis
- `evidence/harbor/<task>/<agent>/` — Harbor job output (when Docker ran)

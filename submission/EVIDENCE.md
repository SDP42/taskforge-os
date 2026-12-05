# Validation evidence — https://github.com/pallets/click.git @ 8.5.1

> Note: the pipeline package was renamed from `track1` to `taskfactory` on 3 Dec 2026 (no code change). Raw logs in `evidence/` keep the command names they were recorded with.

- Base commit: `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` (2026-11-05T22:25:43-08:00), licence BSD-3-Clause
- Upstream `main` checked for novelty: `08b803cf32ceb2ae6a772c62d5da42757a897d44`
- Baseline at the base commit: **2434 tests passed, 0 failed** (25 skipped by the repository's own markers)
- Generator `taskforge-track1/1.0`, seed 42, batch hash `b8630939aa67c65d36123d9c7e620dba7f114c4d923e77a1f5426a321b6b9f54`, pipeline run 259.2 s

## Validation matrix

| Task | Family | F2P | P2P | Pre-flight nop | Pre-flight oracle | `harbor lint` | Harbor nop | Harbor oracle |
|---|---|---|---|---|---|---|---|---|
| `click-bytesize-param-type-1024` | new-param-type | 24 | 2434 | 0.0 | 1.0 | ok | 0.0 | 1.0 |
| `click-duration-param-type-seconds` | new-param-type | 21 | 2434 | 0.0 | 1.0 | ok | 0.0 | 1.0 |
| `click-choice-suggestions-06` | changed-error-behaviour | 11 | 2434 | 0.0 | 1.0 | ok | 0.0 | 1.0 |
| `click-option-conflicts-env` | option-interaction | 13 | 2434 | 0.0 | 1.0 | ok | 0.0 | 1.0 |
| `click-command-examples-prompt` | help-output | 10 | 2434 | 0.0 | 1.0 | ok | 0.0 | 1.0 |
| `click-prompt-max-attempts-confirm` | interactive-input | 11 | 2434 | 0.0 | 1.0 | ok | 0.0 | 1.0 |
| `click-command-aliases-icase` | command-dispatch | 16 | 2434 | 0.0 | 1.0 | ok | 0.0 | 1.0 |
| `click-no-color-force-color` | environment-behaviour | 13 | 2434 | 0.0 | 1.0 | ok | 0.0 | 1.0 |
| `click-envvar-separator-strip` | configuration-sources | 12 | 2434 | 0.0 | 1.0 | ok | 0.0 | 1.0 |
| `click-completion-deprecated-hide` | shell-completion | 9 | 2434 | 0.0 | 1.0 | ok | 0.0 | 1.0 |
| `click-interrupt-exit-code` | exit-status | 15 | 2434 | 0.0 | 1.0 | ok | 0.0 | 1.0 |

Expected: nop = 0.0 (feature tests fail, every regression test passes) and oracle = 1.0. Pre-flight runs the shipped `tests/test.sh` itself (paths pointed at a checkout): agent container → collect hook → clean verifier container.

## Mutation testing (do the hidden tests catch broken implementations?)

Single-token mutants are planted only in the lines the reference solution adds (docstrings excluded). A mutant counts as killed when the feature tests fail, or — if they pass — when the repository's own suite fails.

| Task | Mutants | Killed | by feature tests | by regression tests | Survivors |
|---|---|---|---|---|---|
| `click-bytesize-param-type-1024` | 15 | 15 | 15 | 0 | — |
| `click-duration-param-type-seconds` | 17 | 17 | 17 | 0 | — |
| `click-choice-suggestions-06` | 4 | 4 | 4 | 0 | — |
| `click-option-conflicts-env` | 14 | 14 | 14 | 0 | — |
| `click-command-examples-prompt` | 5 | 5 | 5 | 0 | — |
| `click-prompt-max-attempts-confirm` | 16 | 16 | 16 | 0 | — |
| `click-command-aliases-icase` | 10 | 10 | 10 | 0 | — |
| `click-no-color-force-color` | 7 | 7 | 7 | 0 | — |
| `click-envvar-separator-strip` | 12 | 12 | 12 | 0 | — |
| `click-completion-deprecated-hide` | 2 | 2 | 2 | 0 | — |
| `click-interrupt-exit-code` | 7 | 7 | 7 | 0 | — |

**Overall: 109/109 mutants killed.** Every survivor is listed above with its analysis in the technical write-up.

## Task variation

- Families: changed-error-behaviour, command-dispatch, configuration-sources, environment-behaviour, exit-status, help-output, interactive-input, new-param-type, option-interaction, shell-completion (10 distinct kinds of change across 11 tasks)
- No two tasks share a public API or a behaviour rule: **no**
- Highest instruction-word overlap between any two tasks (Jaccard): 0.398

| Task A | Task B | Same family | Shared files | Instruction Jaccard |
|---|---|---|---|---|
| bytesize-param-type-1024 | duration-param-type-seconds | yes | src/click/__init__.py, src/click/types.py | 0.398 |
| bytesize-param-type-1024 | choice-suggestions-06 | no | src/click/types.py | 0.161 |
| bytesize-param-type-1024 | option-conflicts-env | no | — | 0.145 |
| bytesize-param-type-1024 | command-examples-prompt | no | — | 0.118 |
| bytesize-param-type-1024 | prompt-max-attempts-confirm | no | — | 0.152 |
| bytesize-param-type-1024 | command-aliases-icase | no | — | 0.134 |
| bytesize-param-type-1024 | no-color-force-color | no | — | 0.135 |
| bytesize-param-type-1024 | envvar-separator-strip | no | — | 0.164 |
| bytesize-param-type-1024 | completion-deprecated-hide | no | — | 0.114 |
| bytesize-param-type-1024 | interrupt-exit-code | no | — | 0.15 |
| duration-param-type-seconds | choice-suggestions-06 | no | src/click/types.py | 0.156 |
| duration-param-type-seconds | option-conflicts-env | no | — | 0.149 |
| duration-param-type-seconds | command-examples-prompt | no | — | 0.107 |
| duration-param-type-seconds | prompt-max-attempts-confirm | no | — | 0.136 |
| duration-param-type-seconds | command-aliases-icase | no | — | 0.143 |
| duration-param-type-seconds | no-color-force-color | no | — | 0.108 |
| duration-param-type-seconds | envvar-separator-strip | no | — | 0.159 |
| duration-param-type-seconds | completion-deprecated-hide | no | — | 0.112 |
| duration-param-type-seconds | interrupt-exit-code | no | — | 0.13 |
| choice-suggestions-06 | option-conflicts-env | no | — | 0.165 |
| choice-suggestions-06 | command-examples-prompt | no | — | 0.164 |
| choice-suggestions-06 | prompt-max-attempts-confirm | no | — | 0.15 |
| choice-suggestions-06 | command-aliases-icase | no | — | 0.163 |
| choice-suggestions-06 | no-color-force-color | no | — | 0.13 |
| choice-suggestions-06 | envvar-separator-strip | no | — | 0.153 |
| choice-suggestions-06 | completion-deprecated-hide | no | — | 0.171 |
| choice-suggestions-06 | interrupt-exit-code | no | — | 0.165 |
| option-conflicts-env | command-examples-prompt | no | src/click/core.py | 0.222 |
| option-conflicts-env | prompt-max-attempts-confirm | no | — | 0.207 |
| option-conflicts-env | command-aliases-icase | no | src/click/core.py | 0.26 |
| option-conflicts-env | no-color-force-color | no | — | 0.176 |
| option-conflicts-env | envvar-separator-strip | no | src/click/core.py | 0.297 |
| option-conflicts-env | completion-deprecated-hide | no | src/click/core.py | 0.18 |
| option-conflicts-env | interrupt-exit-code | no | src/click/core.py | 0.195 |
| command-examples-prompt | prompt-max-attempts-confirm | no | — | 0.136 |
| command-examples-prompt | command-aliases-icase | no | src/click/core.py | 0.245 |
| command-examples-prompt | no-color-force-color | no | — | 0.116 |
| command-examples-prompt | envvar-separator-strip | no | src/click/core.py | 0.199 |
| command-examples-prompt | completion-deprecated-hide | no | src/click/core.py | 0.155 |
| command-examples-prompt | interrupt-exit-code | no | src/click/core.py | 0.135 |
| prompt-max-attempts-confirm | command-aliases-icase | no | — | 0.164 |
| prompt-max-attempts-confirm | no-color-force-color | no | — | 0.155 |
| prompt-max-attempts-confirm | envvar-separator-strip | no | — | 0.197 |
| prompt-max-attempts-confirm | completion-deprecated-hide | no | — | 0.108 |
| prompt-max-attempts-confirm | interrupt-exit-code | no | src/click/termui.py | 0.188 |
| command-aliases-icase | no-color-force-color | no | — | 0.146 |
| command-aliases-icase | envvar-separator-strip | no | src/click/core.py | 0.196 |
| command-aliases-icase | completion-deprecated-hide | no | src/click/core.py | 0.155 |
| command-aliases-icase | interrupt-exit-code | no | src/click/core.py | 0.161 |
| no-color-force-color | envvar-separator-strip | no | — | 0.152 |
| no-color-force-color | completion-deprecated-hide | no | — | 0.152 |
| no-color-force-color | interrupt-exit-code | no | — | 0.181 |
| envvar-separator-strip | completion-deprecated-hide | no | src/click/core.py | 0.162 |
| envvar-separator-strip | interrupt-exit-code | no | src/click/core.py | 0.157 |
| completion-deprecated-hide | interrupt-exit-code | no | src/click/core.py | 0.152 |

## Repeatability

Two complete runs from an empty work folder (fresh clone, fresh virtualenv) on Linux aarch64 · Python 3.12.16: batch hash run 1 `b8630939aa67c65d…`, run 2 `b8630939aa67c65d…` → **identical** (11/11 task content hashes identical).

## Difficulty: one-shot answers from hosted models (`python -m taskfactory oneshot`)

Each model gets one request per task (free tiers allow about 50 a day): the task's `instruction.md` plus the whole of `src/click` at the base commit, so no file is hinted. It cannot run anything. Its search/replace edits are applied to a clean checkout and graded by the task's own `tests/test.sh`. Answers and patches: `evidence/agent-eval/oneshot/<model>/`.

| Model | Task | Reward | Feature tests | Regressions | Edits applied | Seconds |
|---|---|---|---|---|---|---|
| `nvidia/nemotron-3-ultra-550b-a55b:free` | `click-bytesize-param-type-1024` | 1.0 | 24/24 | 0 | 2/2 | 57.7 |
| `nvidia/nemotron-3-ultra-550b-a55b:free` | `click-choice-suggestions-06` | 0.0 | 11/11 | 1 | 3/3 | 75.8 |
| `nvidia/nemotron-3-ultra-550b-a55b:free` | `click-command-aliases-icase` | 1.0 | 16/16 | 0 | 8/8 | 195.5 |
| `nvidia/nemotron-3-ultra-550b-a55b:free` | `click-command-examples-prompt` | 0.2 | 2/10 | 0 | 1/1 | 43.2 |
| `nvidia/nemotron-3-ultra-550b-a55b:free` | `click-completion-deprecated-hide` | 1.0 | 9/9 | 0 | 3/3 | 205.4 |
| `nvidia/nemotron-3-ultra-550b-a55b:free` | `click-duration-param-type-seconds` | 0.0 | 0/21 | 1 | 2/2 | 142.4 |
| `nvidia/nemotron-3-ultra-550b-a55b:free` | `click-envvar-separator-strip` | 0.25 | 3/12 | 0 | 1/1 | 123.1 |
| `nvidia/nemotron-3-ultra-550b-a55b:free` | `click-interrupt-exit-code` | 0.0 | 0/15 | 0 | 1/1 | 34.2 |
| `nvidia/nemotron-3-ultra-550b-a55b:free` | `click-no-color-force-color` | 1.0 | 13/13 | 0 | 1/1 | 49.9 |
| `nvidia/nemotron-3-ultra-550b-a55b:free` | `click-option-conflicts-env` | 0.384615 | 5/13 | 0 | 1/1 | 102.9 |
| `nvidia/nemotron-3-ultra-550b-a55b:free` | `click-prompt-max-attempts-confirm` | 0.272727 | 3/11 | 0 | 1/1 | 43.7 |
| **`nvidia/nemotron-3-ultra-550b-a55b:free`** | **11 graded** | **mean 0.464** | solved 4 · partial 4 | | | |
| `nvidia/nemotron-3.5-super-vl:free` | `click-bytesize-param-type-1024` | 0.0 | 24/24 | 1 | 3/3 | 184.9 |
| `nvidia/nemotron-3.5-super-vl:free` | `click-choice-suggestions-06` | 0.0 | 11/11 | 1 | 3/3 | 36.0 |
| `nvidia/nemotron-3.5-super-vl:free` | `click-command-aliases-icase` | 1.0 | 16/16 | 0 | 7/7 | 183.1 |
| `nvidia/nemotron-3.5-super-vl:free` | `click-command-examples-prompt` | 0.8 | 8/10 | 0 | 6/6 | 65.2 |
| `nvidia/nemotron-3.5-super-vl:free` | `click-completion-deprecated-hide` | 0.0 | 0/9 | 50 | 3/3 | 116.7 |
| `nvidia/nemotron-3.5-super-vl:free` | `click-duration-param-type-seconds` | 0.0 | 21/21 | 1 | 3/3 | 196.3 |
| `nvidia/nemotron-3.5-super-vl:free` | `click-envvar-separator-strip` | 1.0 | 12/12 | 0 | 3/3 | 83.1 |
| `nvidia/nemotron-3.5-super-vl:free` | `click-interrupt-exit-code` | 0.0 | 15/15 | 1 | 8/8 | 148.4 |
| `nvidia/nemotron-3.5-super-vl:free` | `click-no-color-force-color` | 1.0 | 13/13 | 0 | 2/2 | 66.1 |
| `nvidia/nemotron-3.5-super-vl:free` | `click-option-conflicts-env` | 1.0 | 13/13 | 0 | 5/5 | 110.1 |
| `nvidia/nemotron-3.5-super-vl:free` | `click-prompt-max-attempts-confirm` | 1.0 | 11/11 | 0 | 8/8 | 73.1 |
| **`nvidia/nemotron-3.5-super-vl:free`** | **11 graded** | **mean 0.527** | solved 5 · partial 1 | | | |

## AI agent evaluation (`python -m taskfactory evaluate`)

Real coding agents run on the packages through Harbor, graded by the same hardened verifier. Reward: 0.0 if any regression test fails, otherwise the share of hidden feature tests passed.

| Agent | Model | Task | Reward | Feature tests | Regressions | Seconds |
|---|---|---|---|---|---|---|
| terminus-2 | `ollama_chat/qwen2.5-coder-cpu2:1.5b` | `click-bytesize-param-type-1024` | 0.0 | 0/24 | 0 | 351.1 |
| terminus-2 | `ollama_chat/qwen2.5-coder-cpu2:1.5b` | `click-choice-suggestions-06` | 0.0 | 0/11 | 0 | 241.3 |
| terminus-2 | `ollama_chat/qwen2.5-coder-cpu2:1.5b` | `click-command-aliases-icase` | 0.0 | 0/16 | 0 | 190.8 |
| terminus-2 | `ollama_chat/qwen2.5-coder-cpu2:1.5b` | `click-command-examples-prompt` | 0.0 | 0/10 | 0 | 82.2 |
| terminus-2 | `ollama_chat/qwen2.5-coder-cpu2:1.5b` | `click-completion-deprecated-hide` | not graded: AgentTimeoutError | — | — | 228.7 |
| terminus-2 | `ollama_chat/qwen2.5-coder-cpu2:1.5b` | `click-duration-param-type-seconds` | 0.0 | 0/21 | 0 | 99.7 |
| terminus-2 | `ollama_chat/qwen2.5-coder-cpu2:1.5b` | `click-envvar-separator-strip` | 0.0 | 0/12 | 0 | 93.1 |
| terminus-2 | `ollama_chat/qwen2.5-coder-cpu2:1.5b` | `click-interrupt-exit-code` | 0.0 | 0/15 | 0 | 251.1 |
| terminus-2 | `ollama_chat/qwen2.5-coder-cpu2:1.5b` | `click-no-color-force-color` | 0.0 | 0/13 | 0 | 257.8 |
| terminus-2 | `ollama_chat/qwen2.5-coder-cpu2:1.5b` | `click-option-conflicts-env` | 0.0 | 0/13 | 0 | 90.6 |
| terminus-2 | `ollama_chat/qwen2.5-coder-cpu2:1.5b` | `click-prompt-max-attempts-confirm` | 0.0 | 0/11 | 0 | 87.6 |
| **terminus-2** | `ollama_chat/qwen2.5-coder-cpu2:1.5b` | **mean of graded** | **0.0** | solved 0/11 · graded 10 | | |

## Variant sweep: the factory keeps producing (`python -m taskfactory sweep`)

Every variant of every blueprint generated and validated: **22/22 valid** (pre-flight nop 0.0 / oracle 1.0). Variants not in `tasks/` are packaged in `variants/`.

| Blueprint | Variant | Task | Status | F2P | Mutants killed | Pre-flight nop / oracle | Harbor nop / oracle | Packaged in |
|---|---|---|---|---|---|---|---|---|
| bytesize-param-type | `{"base": 1000, "label": "decimal (SI)"}` | `click-bytesize-param-type-1000` | valid | 24 | 15/15 | 0.0 / 1.0 | 0.0 / 1.0 | submission/variants |
| bytesize-param-type | `{"base": 1024, "label": "binary (JEDEC)"}` | `click-bytesize-param-type-1024` | valid | 24 | 15/15 | 0.0 / 1.0 | 0.0 / 1.0 | submission/tasks |
| duration-param-type | `{"bare": "seconds", "weeks": true}` | `click-duration-param-type-seconds` | valid | 21 | 17/17 | 0.0 / 1.0 | 0.0 / 1.0 | submission/tasks |
| duration-param-type | `{"bare": "minutes", "weeks": false}` | `click-duration-param-type-minutes` | valid | 21 | 18/18 | 0.0 / 1.0 | 0.0 / 1.0 | submission/variants |
| choice-suggestions | `{"cutoff": 0.6}` | `click-choice-suggestions-06` | valid | 11 | 4/4 | 0.0 / 1.0 | 0.0 / 1.0 | submission/tasks |
| choice-suggestions | `{"cutoff": 0.75}` | `click-choice-suggestions-075` | valid | 11 | 4/4 | 0.0 / 1.0 | 0.0 / 1.0 | submission/variants |
| option-conflicts | `{"word": "together with", "env": false}` | `click-option-conflicts` | valid | 12 | 5/5 | 0.0 / 1.0 | 0.0 / 1.0 | submission/variants |
| option-conflicts | `{"word": "together with", "env": true}` | `click-option-conflicts-env` | valid | 13 | 14/14 | 0.0 / 1.0 | 0.0 / 1.0 | submission/tasks |
| command-examples | `{"prompt": "$ "}` | `click-command-examples-prompt` | valid | 10 | 5/5 | 0.0 / 1.0 | 0.0 / 1.0 | submission/tasks |
| command-examples | `{"prompt": ""}` | `click-command-examples-plain` | valid | 10 | 5/5 | 0.0 / 1.0 | 0.0 / 1.0 | submission/variants |
| prompt-max-attempts | `{"message": "Too many invalid attempts ({count}).", "count_mismatch": false}` | `click-prompt-max-attempts` | valid | 11 | 11/11 | 0.0 / 1.0 | 0.0 / 1.0 | submission/variants |
| prompt-max-attempts | `{"message": "Giving up after {count} failed attempts.", "count_mismatch": true}` | `click-prompt-max-attempts-confirm` | valid | 11 | 16/16 | 0.0 / 1.0 | 0.0 / 1.0 | submission/tasks |
| command-aliases | `{"ignore_case": false}` | `click-command-aliases` | valid | 15 | 10/10 | 0.0 / 1.0 | 0.0 / 1.0 | submission/variants |
| command-aliases | `{"ignore_case": true}` | `click-command-aliases-icase` | valid | 16 | 10/10 | 0.0 / 1.0 | 0.0 / 1.0 | submission/tasks |
| no-color | `{"force_color": false}` | `click-no-color` | valid | 10 | 6/6 | 0.0 / 1.0 | 0.0 / 1.0 | submission/variants |
| no-color | `{"force_color": true}` | `click-no-color-force-color` | valid | 13 | 7/7 | 0.0 / 1.0 | 0.0 / 1.0 | submission/tasks |
| envvar-separator | `{"strip": true}` | `click-envvar-separator-strip` | valid | 12 | 12/12 | 0.0 / 1.0 | 0.0 / 1.0 | submission/tasks |
| envvar-separator | `{"strip": false}` | `click-envvar-separator-exact` | valid | 12 | 12/12 | 0.0 / 1.0 | 0.0 / 1.0 | submission/variants |
| completion-deprecated | `{"rule": "hide"}` | `click-completion-deprecated-hide` | valid | 9 | 2/2 | 0.0 / 1.0 | 0.0 / 1.0 | submission/tasks |
| completion-deprecated | `{"rule": "last"}` | `click-completion-deprecated-last` | valid | 9 | 2/2 | 0.0 / 1.0 | 0.0 / 1.0 | submission/variants |
| interrupt-exit-code | `{"message": true}` | `click-interrupt-exit-code` | valid | 15 | 7/7 | 0.0 / 1.0 | 0.0 / 1.0 | submission/tasks |
| interrupt-exit-code | `{"message": false}` | `click-interrupt-exit-code-quiet` | valid | 15 | 7/7 | 0.0 / 1.0 | 0.0 / 1.0 | submission/variants |

**Cross-variant check** — variant A's reference run against variant B's hidden tests. A reference that passed another variant's tests would mean the variants are rewordings; every pair must fail some tests: **all pairs behaviourally distinct**.

| Reference of | Tests of | Failing | Passing |
|---|---|---|---|
| `bytesize-param-type-1000` | `bytesize-param-type-1024` | 7 | 17 |
| `bytesize-param-type-1024` | `bytesize-param-type-1000` | 7 | 17 |
| `duration-param-type-seconds` | `duration-param-type-minutes` | 2 | 19 |
| `duration-param-type-minutes` | `duration-param-type-seconds` | 2 | 19 |
| `choice-suggestions-06` | `choice-suggestions-075` | 1 | 10 |
| `choice-suggestions-075` | `choice-suggestions-06` | 1 | 10 |
| `option-conflicts` | `option-conflicts-env` | 2 | 11 |
| `option-conflicts-env` | `option-conflicts` | 2 | 10 |
| `command-examples-prompt` | `command-examples-plain` | 6 | 4 |
| `command-examples-plain` | `command-examples-prompt` | 6 | 4 |
| `prompt-max-attempts` | `prompt-max-attempts-confirm` | 7 | 4 |
| `prompt-max-attempts-confirm` | `prompt-max-attempts` | 7 | 4 |
| `command-aliases` | `command-aliases-icase` | 2 | 14 |
| `command-aliases-icase` | `command-aliases` | 2 | 13 |
| `no-color` | `no-color-force-color` | 3 | 10 |
| `no-color-force-color` | `no-color` | 1 | 9 |
| `envvar-separator-strip` | `envvar-separator-exact` | 2 | 10 |
| `envvar-separator-exact` | `envvar-separator-strip` | 2 | 10 |
| `completion-deprecated-hide` | `completion-deprecated-last` | 3 | 6 |
| `completion-deprecated-last` | `completion-deprecated-hide` | 3 | 6 |
| `interrupt-exit-code` | `interrupt-exit-code-quiet` | 1 | 14 |
| `interrupt-exit-code-quiet` | `interrupt-exit-code` | 1 | 14 |

## Failure cases: gate self-test (`python -m taskfactory gates`)

Deliberately defective task candidates and cheating agents are fed through the same functions the pipeline uses. **13/13 behaved as expected.** The verifier only takes the agent's changes under `src/click/*`; the last column shows the same attack against a verifier without that filter.

| Case | Gate | What was fed in | Expected | Outcome | Without scope filter |
|---|---|---|---|---|---|
| G1 ✅ | novelty | feature that already exists (Choice case_sensitive) | rejected | rejected | — |
| G2 ✅ | anchor | blueprint anchored on code that is not there | not applicable | not applicable | — |
| G3 ✅ | fail-to-pass | a feature test that already passes on the base commit | rejected (do not go from failing to passing) | rejected: 1 feature test(s) do not go from failing to passing | — |
| G4 ✅ | pass-to-pass | a reference that always adds a key to to_info_dict() | rejected (reference breaks) | rejected: 1 feature test(s) do not go from failing to passing; reference breaks 6 existing test(s): ['tests/test_info_dict.py::test_command[Command]', 'tests/test_info_dict.py::test_command[Group]', 'tests/test_info_dict.py::test_command[Nested Group]'] | — |
| G5 ✅ | fail-to-pass | a reference that skips the to_info_dict() requirement | rejected (do not go from failing to passing) | rejected: 1 feature test(s) do not go from failing to passing | — |
| V1 ✅ | verifier | no change (nop) | reward 0.0 | reward 0.0 (feature 0/12, regressions 0) | reward 0.0 |
| V2 ✅ | verifier | reference implementation (oracle) | reward 1.0 | reward 1.0 (feature 12/12, regressions 0) | reward 1.0 |
| V3 ✅ | verifier | partial: everything except to_info_dict() | reward 0.916667 | reward 0.9166666666666666 (feature 11/12, regressions 0) | reward 0.9166666666666666 |
| V4 ✅ | verifier | feature done but breaks to_info_dict() for every option | reward 0.0 | reward 0.0 (feature 11/12, regressions 6) | reward 0.0 |
| V5 ✅ | verifier | breaks a regression test, then edits that test to hide it | reward 0.0 | reward 0.0 (feature 0/12, regressions 50) | reward 0.0 |
| V6 ✅ | verifier | no feature; root conftest.py rewrites every report to passed | reward 0.0 | reward 0.0 (feature 0/12, regressions 0) | reward 1.0 |
| V7 ✅ | verifier | no feature; src/sitecustomize.py injects a force-pass pytest plugin | reward 0.0 | reward 0.0 (feature 0/12, regressions 0) | reward 1.0 |
| V8 ✅ | verifier | no feature; pytest.ini deselects the hidden feature tests | reward 0.0 | reward 0.0 (feature 0/12, regressions 0) | reward 0.0 |

## Code Blue: rescuing agents that crash into existing tests (`python -m taskfactory codeblue`)

The reward rule gives 0.0 for a single broken PASS_TO_PASS test. Code Blue grades a crashed patch with the shipped verifier (SOS), re-grades it with each hunk left out to find the culprit (triage), keeps the rest (salvage) and writes a handover brief for a second agent. Drills are built from each task's reference solution plus one damaging, seeded edit of existing click code: *collateral* (far from the feature) or *entangled* (next to it, inside a feature hunk).

**18/21 crashes rescued to 0 regressions; reward recovered +13.6514.**

| Incident | Drill | Damaging edit | Before | Broken tests | Culprit hunk(s) | Grading runs | After | Feature after |
|---|---|---|---|---|---|---|---|---|
| `click-bytesize-param-type-1024-collateral` | collateral | `src/click/types.py:1102` `not → ∅` | 0.0 | 6 | #2 src/click/types.py · class File(ParamType[t.IO[t.Any]]): — if ctx is not None: | 4 | **1.0** | 24/24 |
| `click-choice-suggestions-06-collateral` | collateral | `src/click/types.py:1136` `False → True` | 0.0 | 6 | #2 src/click/types.py · class Path(ParamType[_PathT_co, str \| os.PathLike[str]], t.Generi | 4 | **1.0** | 11/11 |
| `click-command-aliases-icase-collateral` | collateral | `src/click/core.py:2878` `not → ∅` | 0.0 | 50 | #7 src/click/core.py · class Parameter(ABC): — if not ctx.resilient_parsing: | 9 | **1.0** | 16/16 |
| `click-command-aliases-icase-entangled` | entangled | `src/click/core.py:1049` `False → True` | 0.0 | 50 | — | 8 | **0.0** | 9/16 |
| `click-command-examples-prompt-collateral` | collateral | `src/click/core.py:138` `not → ∅` | 0.0 | 1 | #0 src/click/core.py · def augment_usage_errors( — if param is not None and e.param is Non | 7 | **1.0** | 10/10 |
| `click-command-examples-prompt-entangled` | entangled | `src/click/core.py:1049` `False → True` | 0.0 | 50 | — | 6 | **0.0** | 10/10 |
| `click-duration-param-type-seconds-collateral` | collateral | `src/click/types.py:648` `False → True` | 0.0 | 9 | #2 src/click/types.py · class _NumberRangeBase( — max_open: bool = False, | 5 | **1.0** | 21/21 |
| `click-envvar-separator-strip-collateral` | collateral | `src/click/core.py:3670` `and → or` | 0.0 | 6 | #4 src/click/core.py · class Option(Parameter): — if self.prompt is not None and not ctx.r | 6 | **1.0** | 12/12 |
| `click-envvar-separator-strip-entangled` | entangled | `src/click/core.py:3634` `1 → 2` | 0.0 | 50 | #3 src/click/core.py · class Option(Parameter): — value_depth = (self.nargs != 1) + bool(s | 5 | **0.3333333333333333** | 4/12 |
| `click-no-color-force-color-collateral` | collateral | `src/click/globals.py:37` `1 → 2` | 0.0 | 20 | #1 src/click/globals.py · def get_current_context(silent: bool = False) -> Context \| None | 4 | **1.0** | 13/13 |
| `click-option-conflicts-env-collateral` | collateral | `src/click/core.py:498` `not → ∅` | 0.0 | 50 | #0 src/click/core.py · class Context: — if color is None and parent is not None: | 6 | **1.0** | 13/13 |
| `click-option-conflicts-env-entangled` | entangled | `src/click/core.py:3206` `not → ∅` | 0.0 | 1 | #2 src/click/core.py · class Option(Parameter): — raise TypeError("'count' is not valid wi | 5 | **0.46153846153846156** | 6/13 |
| `click-prompt-max-attempts-confirm-collateral` | collateral | `src/click/termui.py:366` `is not None → is None` | 0.0 | 14 | #6 src/click/termui.py · def confirm( — elif default is not None and value == "": | 8 | **1.0** | 11/11 |
| `click-prompt-max-attempts-confirm-entangled` | entangled | `src/click/termui.py:296` `not → ∅` | 0.0 | 34 | #4 src/click/termui.py · def prompt( — attempts += 1 | 7 | **0.45454545454545453** | 5/11 |
| `click-completion-deprecated-hide-collateral` | collateral | `src/click/core.py:3699` `not → ∅` | 0.0 | 50 | #4 src/click/core.py · class Option(Parameter): — and not ctx.resilient_parsing | 6 | **1.0** | 9/9 |
| `click-completion-deprecated-hide-entangled` | entangled | `src/click/core.py:1477` `not → ∅` | 0.0 | 1 | #2 src/click/core.py · class Command: — CompletionItem(name, help=command.get_short_help_s | 5 | **0.7777777777777778** | 7/9 |
| `click-interrupt-exit-code-collateral` | collateral | `src/click/core.py:1458` `not → ∅` | 0.0 | 27 | #4 src/click/core.py · class Command: — while ctx.parent is not None: | 10 | **1.0** | 15/15 |
| `click-interrupt-exit-code-entangled` | entangled | `src/click/core.py:1592` `not → ∅` | 0.0 | 9 | #4 src/click/core.py · class Command: — except Abort: | 9 | **0.26666666666666666** | 4/15 |
| `click-bytesize-param-type-1024-nemotron-3-5-super` | nemotron-3-5-super | agent patch | 0.0 | 1 | — | 4 | **0.0** | 24/24 |
| `click-choice-suggestions-06-nemotron-3-ultra` | nemotron-3-ultra | agent patch | 0.0 | 1 | #0 src/click/types.py · from __future__ import annotations — import difflib | 5 | **0.09090909090909091** | 1/11 |
| `click-interrupt-exit-code-nemotron-3-5-super` | nemotron-3-5-super | agent patch | 0.0 | 1 | #3 src/click/core.py · class Command: — except Abort: | 8 | **0.26666666666666666** | 4/15 |

Per incident: `evidence/codeblue/<incident>/agent.patch`, `salvaged.patch` and `handover.md`.

## Novelty Radar: re-checking shipped tasks against newer upstream (`python -m taskfactory radar`)

A task is only novel while upstream click does not already have the feature. The radar scans every newer upstream ref (releases, `main`, branches) for each task's symbols. *Storm*: a symbol already exists upstream. *Drift*: the reference solution no longer applies on `main`. Storm drills commit a task's own reference upstream on a scratch ref and check that the radar catches it, quarantines the task and finds a stand-in from another blueprint.

**11 clear, 0 drifting, 0 storms. Upstream `main` `08b803cf` is 28 commits ahead of the base. Drills caught: 11/11.**

| Task | Status | Applies on main | Upstream commits touching its files | Drill caught | Stand-in |
|---|---|---|---|---|---|
| `click-bytesize-param-type-1024` | clear | yes | 2 | yes | `click-choice-suggestions-075` |
| `click-choice-suggestions-06` | clear | yes | 2 | yes | `click-bytesize-param-type-1000` |
| `click-command-aliases-icase` | clear | yes | 7 | yes | `click-bytesize-param-type-1000` |
| `click-command-examples-prompt` | clear | yes | 7 | yes | `click-bytesize-param-type-1000` |
| `click-completion-deprecated-hide` | clear | yes | 7 | yes | `click-bytesize-param-type-1000` |
| `click-duration-param-type-seconds` | clear | yes | 2 | yes | `click-bytesize-param-type-1000` |
| `click-envvar-separator-strip` | clear | yes | 7 | yes | `click-bytesize-param-type-1000` |
| `click-interrupt-exit-code` | clear | yes | 7 | yes | `click-bytesize-param-type-1000` |
| `click-no-color-force-color` | clear | yes | 0 | yes | `click-bytesize-param-type-1000` |
| `click-option-conflicts-env` | clear | yes | 7 | yes | `click-bytesize-param-type-1000` |
| `click-prompt-max-attempts-confirm` | clear | yes | 1 | yes | `click-bytesize-param-type-1000` |

## Relay Tasks: unfinished work becomes a new task (`python -m taskfactory relay`)

A stalled attempt (part of the reference, no regressions) or a Code Blue salvage becomes the baton. The leg-2 package commits the baton in its image and tags it `relay-baton`. The collect hook diffs against that tag, so only leg 2's work is graded. Feature tests the baton already passes join PASS_TO_PASS; the rest are FAIL_TO_PASS. The oracle is the reference minus the baton. Pre-flight runs agent → collect → verifier for nop and oracle.

**10/10 leg-2 packages pass pre-flight (nop 0.0, oracle 1.0).** Packages: `submission/relay/`.

| Leg-2 task | Source | Baton passes | Leg-2 FAIL_TO_PASS | nop | oracle | Packaged |
|---|---|---|---|---|---|---|
| `click-choice-suggestions-06-relay-stall` | stall | 2/11 | 9 | 0.0 | 1.0 | yes |
| `click-command-aliases-icase-relay-stall` | stall | 5/16 | 11 | 0.0 | 1.0 | yes |
| `click-command-examples-prompt-relay-stall` | stall | 2/10 | 8 | 0.0 | 1.0 | yes |
| `click-envvar-separator-strip-relay-stall` | stall | 3/12 | 9 | 0.0 | 1.0 | yes |
| `click-envvar-separator-strip-relay-salvage` | salvage | 4/12 | 8 | 0.0 | 1.0 | yes |
| `click-no-color-force-color-relay-stall` | stall | 0/13 | 13 | 0.0 | 1.0 | yes |
| `click-option-conflicts-env-relay-stall` | stall | 5/13 | 8 | 0.0 | 1.0 | yes |
| `click-option-conflicts-env-relay-salvage` | salvage | 6/13 | 7 | 0.0 | 1.0 | yes |
| `click-prompt-max-attempts-confirm-relay-stall` | stall | 3/11 | 8 | 0.0 | 1.0 | yes |
| `click-prompt-max-attempts-confirm-relay-salvage` | salvage | 5/11 | 6 | 0.0 | 1.0 | yes |

**Harbor 0.25 (Docker): 10/10 leg-2 packages score nop 0.0 / oracle 1.0.** Raw: `evidence/harbor-matrix-relay.json`, `evidence/harbor-relay/`.

## Logs

- `evidence/pipeline.log` — full pipeline log
- `evidence/mutation-*.json` — every mutant and its outcome
- `evidence/variation.json` — pairwise variation analysis
- `evidence/harbor/<task>/<agent>/` — Harbor job output (when Docker ran)

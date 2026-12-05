# Prototype brief — TaskForge Track 1 (Coding Task Factory)

*Text for the hack2skill "Prototype Brief" field.*

**Repository:** pallets/click @ 8.5.1 (`cf19179e8e2fd54c601378cec9e0d21bb12b6fb1`) · **Harbor:** 0.25.x · **Code:** https://github.com/SDP42/taskforge-os

TaskForge is an automated factory that turns a real repository into validated, Harbor-0.25 feature-development tasks for
evaluating AI coding agents. One command (`python -m taskfactory run`, or `taskfactory/judge.sh run` with only Docker) clones
pallets/click at the 8.5.1 release and checks that all 2433 existing tests pass. Seeded feature blueprints then generate
the requirement (`instruction.md`), a reference implementation (`solution/` patch) and hidden tests from the same
parameters, anchored on click's real code. Each task is packaged in the standard five-part layout with `base_commit`
in `task.toml`.

**Nothing is hand-fixed: every candidate must pass the gates or it is rejected.**
- Novelty is checked against upstream `main`.
- FAIL_TO_PASS and PASS_TO_PASS are derived by running the suite on the base and on base+reference.
- Mutation testing plants bugs in the reference, and the tests must catch them.
- A pre-flight runs the shipped verifier, then `harbor lint`, then the official Harbor matrix in Docker (nop = 0.0, oracle = 1.0).

**Results:**
- Six tasks across five distinct families: new parameter types, changed error behaviour, option interaction, help output, interactive input.
- Every submitted task scores nop 0.0 and oracle 1.0 in Docker.
- A variant sweep validates every variant of every blueprint. A cross-variant check proves the variants differ in behaviour, not wording.
- Two runs from scratch produce an identical batch hash.

**Trustworthy grading:**
- The verifier runs in a separate, clean container, and the hidden tests need no network.
- It applies only the agent's library source.
- It restores the original tests.

Our gate self-test feeds the pipeline defective candidates and cheating agents. It found and closed a real reward hack (a `conftest.py` forcing every test to pass). Finally, `python -m taskfactory evaluate` runs actual AI coding agents (any Harbor agent and model, local or cloud) on the tasks.

**Deliverables:**
- `submission/tasks` and `submission/variants`
- `EVIDENCE.md`: matrix, mutation testing, failure cases, sweep, repeatability, agent evaluation
- `TASKS.md`
- `docs/13-technical-explanation.md`
- `TaskForge-Pitch.mp4` (5:40 narrated pitch, mostly the live prototype), `DEMO.md`, `taskfactory/demo.sh`

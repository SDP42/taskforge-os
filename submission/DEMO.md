# Walkthrough demo — script

The demo video shows the pipeline running end to end. Every shot is produced by a real command; `taskfactory/demo.sh` runs
steps 1–7 in order (output goes to `.work/demo`; the submitted packages are untouched). Target length: 5–6 minutes.

| # | Show | Command | Say |
|---|---|---|---|
| 0 | Problem statement and guide | — | "Track 1 asks for a factory, not handcrafted tasks: repository in, validated Harbor feature-development tasks out." |
| 1 | Pipeline starting on click 8.5.1 | `taskfactory/demo.sh` (step 1) | "It clones pallets/click, checks out the 8.5.1 release, records the 40-character commit and runs click's 2433 tests: the base must be green." |
| 2 | Generation log | step 1 output | "A blueprint reads the real source and generates the reference, hidden tests and instruction from one seeded variant. Novelty is checked against upstream main. FAIL_TO_PASS / PASS_TO_PASS come from running the suite twice. Mutants planted in the reference must be caught." |
| 3 | Package tree, `instruction.md`, `task.toml` | steps 2–4 | "Five parts, Harbor 0.25 layout. Only instruction.md reaches the agent. base_commit is recorded; the verifier runs in a separate, clean container." |
| 4 | Docker validation matrix | step 5 | "The official check: harbor run with nop scores 0.0, oracle scores 1.0." |
| 5 | Failure cases | step 6 | "We test the gates with things that must fail: features that already exist, trivial tests, references that break regressions — and cheating agents. A conftest.py that marks every test passed scored 1.0 on our first verifier; now it scores 0." |
| 6 | Variation | `submission/EVIDENCE.md` → Variant sweep | "Six tasks in five families plus extra variants. Variation is behavioural: each variant's reference fails its siblings' tests." |
| 7 | AI agent evaluation | `python -m taskfactory evaluate` / EVIDENCE table | "The point of the factory: evaluating coding agents. A model attempts each task through Harbor, graded by the same verifier." |
| 8 | Repeatability + judge container | `taskfactory/judge.sh harbor`, EVIDENCE → Repeatability | "Two runs from scratch give the same batch hash. Judges need only Docker." |
| 9 | Harbor Factory app (optional) | TaskForge OS → Harbor Factory | "The same matrix, mutants and packages, browsable in the UI." |

## The video

[`TaskForge-Pitch.mp4`](TaskForge-Pitch.mp4) (5:40, narrated, captioned) is the pitch. Most of it (3:15) is the live
prototype. Every number on screen comes from `evidence/`, and the OS scenes are real clicks in the running app. Script:
[`../docs/video/pitch-script.md`](../docs/video/pitch-script.md). Rebuild it with the backend (:8077) and the frontend
dev server (:5173) running:

```bash
backend/.venv/bin/python docs/video/pitch/gen_data.py
cd docs/video && export VIDEO=pitch3                # scenes in docs/video/pitch3/scenes.json
../../backend/.venv/bin/python pitch/voice.py         # narration (edge-tts) and word timings
node pitch/record.mjs && node demo/record.mjs         # animated scenes, then live clicks in the OS
node pitch/overlays.mjs && ../../backend/.venv/bin/python pitch/compose.py
```

It writes `docs/TaskForge-Pitch3.mp4`; copy it here as `TaskForge-Pitch.mp4`. The same pipeline builds the optional
9:38 full prototype demo with `VIDEO=demo` (not included in the submission).

## Recording a live version

```bash
DEMO_PAUSE=3 taskfactory/demo.sh
```

Record the terminal with any screen recorder (macOS: ⇧⌘5). The Docker matrix in step 5 takes 1–3 minutes; cut the wait.

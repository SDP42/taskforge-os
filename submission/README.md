# TaskForge · Track 1 submission (Coding Task Factory)

Repository: **pallets/click @ 8.5.1** — base commit `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` (release tag, all
2434 existing tests pass in the Linux judge container). The pipeline is in [`../taskfactory/`](../taskfactory/); it is standard-library Python plus git, uv
and Harbor.

| Deliverable (guide) | Where |
|---|---|
| Runnable source code + setup | [`../taskfactory/`](../taskfactory/), this file, [`../taskfactory/judge.sh`](../taskfactory/judge.sh) (Docker only) |
| Sample outputs, tagged to the starting commit | [`tasks/`](tasks/) (11 submitted, 10 families), [`variants/`](variants/) (the other variant of each of the 11 blueprints), catalogue [`TASKS.md`](TASKS.md). Model-proposed tasks that pass every gate go in `proposed/` when `propose` is run |
| Validation evidence | [`EVIDENCE.md`](EVIDENCE.md): Harbor nop/oracle matrix, mutation testing, failure cases (gate self-test), variant sweep, repeatability, AI agent evaluation; raw logs in [`evidence/`](evidence/). `report` also writes a one-page `SCORECARD.md` against the judging criteria |
| Technical explanation | [`../docs/13-technical-explanation.md`](../docs/13-technical-explanation.md) (design, assumptions, reused components, models and tools, variation strategy, manual fixes, limitations) |
| Pitch video | **[`TaskForge-Pitch.mp4`](TaskForge-Pitch.mp4)** (4:24, narrated, captioned, 1080p). The problem and the brief, then 2:27 of the live prototype: Harbor Factory, the five gates, the validation matrix, a task package, real agent results, Judge Mode, Code Blue, Radar, Relay, Trust Court, Story Mode and the Vault. Then how a company plugs in, and scale. Every number comes from the evidence. Built by [`../docs/video/pitch/`](../docs/video/pitch/) from [`../docs/video/pitch4/scenes.json`](../docs/video/pitch4/scenes.json). |
| Terminal demo | Script [`DEMO.md`](DEMO.md), [`../taskfactory/demo.sh`](../taskfactory/demo.sh) runs it end to end. |

> **What is on disk.** This folder holds the seed-42 batch with all 11 blueprints, built in the Linux judge container
> on 5 Dec 2026:
> - 11 tasks, 10 families, 11 extra variants;
> - batch hash `b8630939…` (identical on two clean runs);
> - 109/109 mutants killed, 13/13 gate cases, 22/22 variants valid;
> - Harbor nop 0.0 / oracle 1.0 on every task and variant.

## 1 · Validate the shipped packages (what the judges run)

Needs Docker running and Harbor 0.25.x (`pip install "harbor==0.25.*"`):

```bash
harbor run -p submission/tasks/click-option-conflicts-env -a nop -k 1 -o out/nop --no-delete -y
```

```bash
harbor run -p submission/tasks/click-option-conflicts-env -a oracle -k 1 -o out/oracle --no-delete -y
```

Expected rewards: **nop = 0.0**, **oracle = 1.0** for every task in `tasks/` and `variants/`. The whole matrix:

```bash
python -m taskfactory harbor submission/tasks
```

## 2 · Run the factory in a standard container (only Docker needed)

```bash
taskfactory/judge.sh run
```

This builds `taskfactory/docker/Dockerfile` (Python 3.12, git, less, uv, Harbor 0.25, Docker CLI) and runs the pipeline
inside it, with the host's Docker socket shared so Harbor can start the task containers. Other commands:
`taskfactory/judge.sh harbor | gates | sweep | repeat | report`. The submitted packages were
generated this way (Linux, like Harbor's task containers), so `taskfactory/judge.sh repeat` reproduces their batch hash.

## 3 · Run the factory on the host

Needs Python ≥ 3.11, git, [uv](https://github.com/astral-sh/uv) (recommended), and for the Docker stage Harbor 0.25.x.

| Command | What it does | Time* |
|---|---|---|
| `python -m taskfactory run` | clone click, check 8.5.1 is green, generate → validate → package the tasks, Harbor nop/oracle, `EVIDENCE.md` | ~20 min (3 min with `--no-harbor`) |
| `python -m taskfactory sweep` | every variant of every blueprint validated; extras into `variants/`; cross-variant behaviour check | ~6 min |
| `python -m taskfactory gates` | failure cases: 5 defective candidates must be rejected, 8 simulated agents (incl. 3 cheating ones) must get the right reward | ~12 min |
| `python -m taskfactory evaluate` | run an AI coding agent on every task through Harbor (default: `terminus-2` + local Ollama `qwen2.5-coder:1.5b`) | model-dependent |
| `python -m taskfactory propose --model ollama/qwen2.5-coder:7b --n 10` | a model proposes new tasks; the gates (scope, grounding, novelty, F2P/P2P, mutation, pre-flight) decide; every reply and verdict in `evidence/proposals.json`. `--model fake` needs no model | model-dependent |
| `python -m taskfactory repeat` | the pipeline twice from an empty work folder; batch hashes must match | ~8 min |
| `python -m taskfactory report` | rebuild `EVIDENCE.md`, `TASKS.md` and `SCORECARD.md` from `evidence/` | seconds |

\*on an 8-core laptop with Colima. Same commit + seed ⇒ byte-identical packages (batch hash in `EVIDENCE.md`).
`--seed N` picks different variants, `--only <blueprint>` builds one, `--no-harbor` skips Docker.

Evaluate a cloud model instead (key read from the environment, never stored):

```bash
ANTHROPIC_API_KEY=… python -m taskfactory evaluate --agent claude-code --model anthropic/claude-sonnet-5-5
```

## Network

Internet is needed only to download: the first clone of click and the PyPI install, building each task image, and
building the factory image. After that the pipeline runs offline. The hidden tests never use the network (the guide's
security rule); grading runs in a separate clean container.

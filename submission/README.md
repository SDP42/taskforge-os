# TaskForge · Track 1 submission (Coding Task Factory)

Repository: **pallets/click @ 8.5.1** — base commit `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` (release tag, all
2433 existing tests pass). The pipeline is in [`../track1/`](../track1/); it is standard-library Python plus git, uv
and Harbor.

| Deliverable (guide) | Where |
|---|---|
| Runnable source code + setup | [`../track1/`](../track1/), this file, [`../track1/judge.sh`](../track1/judge.sh) (Docker only) |
| Sample outputs, tagged to the starting commit | [`tasks/`](tasks/) (6 submitted), [`variants/`](variants/) (extra validated variants), catalogue [`TASKS.md`](TASKS.md) |
| Validation evidence | [`EVIDENCE.md`](EVIDENCE.md): Harbor nop/oracle matrix, mutation testing, failure cases (gate self-test), variant sweep, repeatability, AI agent evaluation; raw logs in [`evidence/`](evidence/) |
| Technical explanation | [`../docs/13-track1-technical.md`](../docs/13-track1-technical.md) (design, assumptions, reused components, models and tools, variation strategy, manual fixes, limitations) |
| Walkthrough demo | **[`TaskForge-Track1-Walkthrough.mp4`](TaskForge-Track1-Walkthrough.mp4)** (3½ min, narrated), script [`DEMO.md`](DEMO.md), [`../track1/demo.sh`](../track1/demo.sh) runs it end to end |

## 1 · Validate the shipped packages (what the judges run)

Needs Docker running and Harbor 0.25.x (`pip install "harbor==0.25.*"`):

```bash
harbor run -p submission/tasks/click-option-conflicts -a nop -k 1 -o out/nop --no-delete -y
```

```bash
harbor run -p submission/tasks/click-option-conflicts -a oracle -k 1 -o out/oracle --no-delete -y
```

Expected rewards: **nop = 0.0**, **oracle = 1.0** for every task in `tasks/` and `variants/`. The whole matrix:

```bash
python -m track1 harbor submission/tasks
```

## 2 · Run the factory in a standard container (only Docker needed)

```bash
track1/judge.sh run
```

This builds `track1/docker/Dockerfile` (Python 3.12, git, less, uv, Harbor 0.25, Docker CLI) and runs the pipeline
inside it, with the host's Docker socket shared so Harbor can start the task containers. Other commands:
`track1/judge.sh harbor | gates | sweep | repeat | report`. The submitted packages were
generated this way (Linux, like Harbor's task containers), so `track1/judge.sh repeat` reproduces their batch hash.

## 3 · Run the factory on the host

Needs Python ≥ 3.11, git, [uv](https://github.com/astral-sh/uv) (recommended), and for the Docker stage Harbor 0.25.x.

| Command | What it does | Time* |
|---|---|---|
| `python -m track1 run` | clone click, check 8.5.1 is green, generate → validate → package the 6 tasks, Harbor nop/oracle, `EVIDENCE.md` | ~20 min (3 min with `--no-harbor`) |
| `python -m track1 sweep` | every variant of every blueprint validated; extras into `variants/`; cross-variant behaviour check | ~6 min |
| `python -m track1 gates` | failure cases: 5 defective candidates must be rejected, 8 simulated agents (incl. 3 cheating ones) must get the right reward | ~12 min |
| `python -m track1 evaluate` | run an AI coding agent on every task through Harbor (default: `terminus-2` + local Ollama `qwen2.5-coder:1.5b`) | model-dependent |
| `python -m track1 repeat` | the pipeline twice from an empty work folder; batch hashes must match | ~8 min |
| `python -m track1 report` | rebuild `EVIDENCE.md` and `TASKS.md` from `evidence/` | seconds |

\*on an 8-core laptop with Colima. Same commit + seed ⇒ byte-identical packages (batch hash in `EVIDENCE.md`).
`--seed N` picks different variants, `--only <blueprint>` builds one, `--no-harbor` skips Docker.

Evaluate a cloud model instead (key read from the environment, never stored):

```bash
ANTHROPIC_API_KEY=… python -m track1 evaluate --agent claude-code --model anthropic/claude-sonnet-5-5
```

## Network

Internet is needed only to download: the first clone of click and the PyPI install, building each task image, and
building the factory image. After that the pipeline runs offline. The hidden tests never use the network (the guide's
security rule); grading runs in a separate clean container.

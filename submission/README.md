# TaskForge · Track 1 submission (Coding Task Factory)

Repository: **pallets/click @ 8.5.1** — base commit `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1`

- `tasks/` — six Harbor 0.25 task packages (feature development, each from the unmodified base commit)
- `EVIDENCE.md` — validation matrix, mutation testing, variation analysis (generated)
- `evidence/` — manifest with content hashes, pipeline log, per-task mutation results, Harbor job output
- Technical explanation: [`../docs/13-track1-technical.md`](../docs/13-track1-technical.md)

## Validate the packages (what the judges run)

Needs Docker running and Harbor 0.25.x:

```bash
pip install "harbor==0.25.*"
```

```bash
harbor run -p submission/tasks/click-option-conflicts -a nop -k 1 -o out/nop --no-delete -y
```

```bash
harbor run -p submission/tasks/click-option-conflicts -a oracle -k 1 -o out/oracle --no-delete -y
```

Expected rewards: **nop = 0.0**, **oracle = 1.0** for every task. To run the whole matrix and rebuild `EVIDENCE.md`:

```bash
python -m track1 harbor submission/tasks
```

## Regenerate everything from scratch

Needs Python ≥ 3.10, git and (recommended) [uv](https://github.com/astral-sh/uv). The pipeline itself uses only the
Python standard library.

```bash
python -m track1 run
```

This clones pallets/click, checks out 8.5.1, verifies its test suite passes, generates, validates and packages the
tasks into `submission/tasks/`, and writes `submission/evidence/` and `submission/EVIDENCE.md`. Re-running produces the
same batch hash (deterministic). Useful options: `--seed N` (a different seed picks different variants), `--only
<blueprint-slug>`, `--no-harbor` (skip Docker; pre-flight and `harbor lint` still run).

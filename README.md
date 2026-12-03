# TaskForge OS

**A Coding Task Factory that runs your company like an operating system.**
Fourteen department codebases (Sales, Marketing, HR, Finance, Operations, Support, Legal, Engineering, Data, Procurement,
Security, Customer Success, Product, Facilities) are mined into realistic coding challenges, each with requirements, a
reference solution and hidden tests that provably **fail before and pass after**. Around the factory, a live multi-agent
company simulation (JARVIS) detects patterns, forecasts, prescribes, asks humans when risk is high, ships validated code
and measures before/after impact.

| | |
|---|---|
| Validated tasks (seed 42) | 84 across 14 departments · oracle 100% / null 0% · identical batch hash across runs |
| Factory lines | feature excavation · AST bug injection · 10 parametric feature blueprints |
| Live simulation | 29 KPIs · 104 mission scenarios (auto-triggered) · 7 world events · festival/sports/statutory calendar |
| Design | **Holo Command** HUD theme (default) + Aurora light theme · **Spatial OS** 3D window arc · Overview (F3) · Launchpad · ⌘K palette |
| Eval science | Reverter-3/10/30 repair agents (9% / 19% / 40%) · IRT 2PL abilities · Overfit Hunter · Higher-Order Mutants · Local Model Hub (Ollama) |
| Unique | Test Gap Hunter (auto-written verified tests) · ₹ revenue-at-risk · self-healing incidents · 3D Code City · voice JARVIS |
| Models | MAD z-score (F1 0.76), IsolationForest, Holt-Winters/GBM forecasts, BGE-small embeddings, VADER |
| Data | Open-Meteo weather + air quality, GDELT/NewsAPI, Frankfurter FX, Wikimedia pageviews, Nager.Date |

📘 **Scenario book (PDF):** [`docs/TaskForge-Scenarios.pdf`](docs/TaskForge-Scenarios.pdf) — regenerate with
`backend/.venv/bin/python docs/tools/build_scenarios_pdf.py`.

## Run it

```bash
cd backend && uv venv .venv --python 3.12 && uv pip install -p .venv/bin/python -r requirements.txt
.venv/bin/uvicorn app.main:app --port 8077 --timeout-graceful-shutdown 2
```

```bash
cd frontend && npm install && npm run dev      # http://localhost:5173  (landing)  ·  /os  (Command Center)
```

CLI: `python -m app.cli generate --seed 42 --limit 84` · `python -m app.cli evaluate --solver oracle` ·
`python -m app.cli repeatability` · `python -m app.intel.train` · `python -m app.ml.evaluate`

Reproduce everything (tests, seed-42 batch hash, oracle/null, feature checks, frontend build) and write
[`docs/reproduce-report.md`](docs/reproduce-report.md): `./reproduce.sh` (add `--quick` for ~5 min, `--track1` for the Track 1 repeat).
Director Mode: press **G** in the OS, or open `/os?director=hero` for the 3-minute tour.

Optional env: `ANTHROPIC_API_KEY` (LLM solver), `NEWSAPI_KEY`, `COMPANY_LAT/LON/CITY`, `TASKFORGE_OFFLINE=1`.

## Track 1 submission (Coding Task Factory)

`python -m track1 run` turns **pallets/click 8.5.1** into validated Harbor 0.25 feature-development task packages
(`submission/tasks/`): F2P/P2P derived by execution, mutation testing, novelty check against upstream `main`, official
nop/oracle matrix in Docker. Also: `sweep` (every variant validated, cross-variant behaviour check), `gates` (failure
cases: defective candidates rejected, cheating agents score 0), `evaluate` (AI coding agents on the tasks through Harbor).
Judges need only Docker: `track1/judge.sh run`.

Start here: [`submission/README.md`](submission/README.md) · evidence [`submission/EVIDENCE.md`](submission/EVIDENCE.md) ·
catalogue [`submission/TASKS.md`](submission/TASKS.md) · technical explanation
[`docs/13-track1-technical.md`](docs/13-track1-technical.md) · demo [`submission/DEMO.md`](submission/DEMO.md).
In the OS, open the **Harbor Factory** app.

```bash
harbor run -p submission/tasks/click-option-conflicts -a oracle -k 1 -o out/oracle --no-delete -y
```

## Docs
[Research](docs/01-problem-research.md) · [Ideation](docs/02-ideation.md) · [Architecture](docs/03-architecture.md) ·
[Taxonomy](docs/04-task-taxonomy.md) · [Roadmap](docs/05-roadmap.md) · [Decision log](docs/06-decision-log.md) ·
[Data sources & APIs](docs/07-data-sources-and-apis.md) · [Business & market](docs/08-business-and-market.md) ·
[Model report](docs/models/intel-models.md) · [Track 1 technical](docs/13-track1-technical.md) ·
[Business integration](docs/17-business-integration.md) · [Story Mode](docs/18-story-mode.md) · [Remaining work](docs/19-remaining-work.md)

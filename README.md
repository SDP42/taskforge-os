# TaskForge — Coding Task Factory (Innodata AI Hackathon · Track 1)

**An automated pipeline that turns [pallets/click](https://github.com/pallets/click) into validated Harbor 0.25
feature-development tasks.**
- **Source:** click 8.5.1, base commit `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1` (release tag; all 2433 existing tests
  pass).
- **Output:** 9 tasks in 8 distinct families, plus a sweep of every variant (18 in total), each pair proven to differ in
  behaviour.
- **Quality:** every task scores nop 0.0 / oracle 1.0 in Docker, with mutation testing. Two runs from scratch give an
  identical batch hash. Every reference patch passes click's own `ruff` format and lint rules.
- **No hand-fixing:** every candidate passes the gates or is rejected, including tasks a model proposes
  (`python -m taskfactory propose`).

This repository is our Track 1 entry and nothing else. Everything in it serves the factory.
- `taskfactory/` is the pipeline. `submission/` holds what it produced.
- `backend/` + `frontend/` form **TaskForge OS**, the factory's control room: a UI that drives the pipeline, shows the
  validation evidence and plays the demo stories. The tasks don't need it, and neither do the judges.

## Submission deliverables (guide → where)

| Deliverable | Where |
|---|---|
| Runnable source code + setup | [`taskfactory/`](taskfactory/) · [`submission/README.md`](submission/README.md) · [`taskfactory/judge.sh`](taskfactory/judge.sh) (needs only Docker) |
| Sample outputs, tagged to the starting commit | [`submission/tasks/`](submission/tasks/) (9 tasks, `base_commit` in each `task.toml`) · [`submission/variants/`](submission/variants/) · [`submission/proposed/`](submission/proposed/) · catalogue [`submission/TASKS.md`](submission/TASKS.md) |
| Validation evidence | [`submission/EVIDENCE.md`](submission/EVIDENCE.md): Harbor nop/oracle matrix, mutation testing, failure cases, variant sweep, repeatability, AI-agent evaluation · raw logs in [`submission/evidence/`](submission/evidence/) · scorecard [`submission/SCORECARD.md`](submission/SCORECARD.md) |
| Technical explanation | [`docs/13-technical-explanation.md`](docs/13-technical-explanation.md): design, assumptions, reused components, models and tools declared, variation strategy, manual fixes, limitations |
| Walkthrough demo | [`submission/TaskForge-Walkthrough.mp4`](submission/TaskForge-Walkthrough.mp4) · script [`submission/DEMO.md`](submission/DEMO.md) |

**Judges, start here.** You need Docker running and Harbor 0.25.x (`pip install "harbor==0.25.*"`):

```bash
harbor run -p submission/tasks/click-option-conflicts-env -a nop -k 1 -o out/nop --no-delete -y
```

```bash
harbor run -p submission/tasks/click-option-conflicts-env -a oracle -k 1 -o out/oracle --no-delete -y
```

```bash
taskfactory/judge.sh run      # the whole pipeline from a fresh clone of click, inside Docker
```

## Repository layout

| Path | What it is | Part of the Track 1 deliverable? |
|---|---|---|
| `taskfactory/` | The task factory: clone → blueprints → F2P/P2P by execution → mutation testing → novelty check → Harbor packaging → nop/oracle matrix. Also `sweep`, `gates`, `evaluate`, `propose`, `repeat` | **Yes — the pipeline** |
| `submission/` | Generated task packages, variants, evidence, catalogue, brief, video | **Yes — the outputs** |
| `docs/13-technical-explanation.md` | Technical explanation | **Yes** |
| `backend/`, `frontend/` | TaskForge OS, the control room: the Harbor Factory app runs and inspects the pipeline; Trust Court, Arena and the Evidence views read its results | Supporting UI |
| `backend/seed_codebases/` | 14 small synthetic "department" codebases used only to demo the control room's live screens | **No** — demo data, not Track 1 tasks (the guide allows only click / zod / jsoncpp) |
| `docs/` (other files) | Research, architecture, decision log, design plans | Background |

## Track 1 pipeline commands

`python -m taskfactory run` turns **pallets/click 8.5.1** into validated Harbor 0.25 feature-development task packages
(`submission/tasks/`):
- F2P/P2P are derived by execution.
- Mutation testing.
- A novelty check against upstream `main`.
- The official nop/oracle matrix in Docker.

Other subcommands:
- `sweep`: every variant validated, with a cross-variant behaviour check.
- `gates`: failure cases (defective candidates are rejected, cheating agents score 0).
- `evaluate`: AI coding agents run on the tasks through Harbor.
- `propose`: a model (local Ollama, Anthropic, OpenAI-compatible, or `fake`) proposes new tasks; the same gates decide,
  and the acceptance rate is recorded.
- `repeat`: two clean runs, identical batch hash.

In the control room, open the **Harbor Factory** app.

## The control room — TaskForge OS (optional UI)

A browser OS around the factory. It is not needed to run or grade the tasks.
- **Harbor Factory:** the Track 1 pipeline, live.
- **Trust Court and Arena:** for agents.
- **Stories:** guided demos.
- **Business Space:** CI gate, webhooks, MCP.

Its live company simulation (JARVIS) runs on the synthetic department codebases in `backend/seed_codebases/`. Those
codebases are demo data, not Track 1 submissions.

| | |
|---|---|
| Demo factory (synthetic data) | 84 tasks over the 14 demo department codebases · oracle 100% / null 0% · drives the live screens; the Track 1 tasks are the 6 click packages above |
| Factory lines | feature excavation · AST bug injection · 10 parametric feature blueprints |
| Live simulation | 29 KPIs · 104 mission scenarios (auto-triggered) · 7 world events · festival/sports/statutory calendar |
| Design | **Holo Command** HUD theme (default) + Aurora light theme · **Spatial OS** 3D window arc · Overview (F3) · Launchpad · ⌘K palette |
| Eval science | Reverter-3/10/30 repair agents (9% / 19% / 40%) · IRT 2PL abilities · Overfit Hunter · Higher-Order Mutants · Local Model Hub (Ollama) |
| Unique | Test Gap Hunter (auto-written verified tests) · ₹ revenue-at-risk · self-healing incidents · 3D Code City · voice JARVIS |
| Models | MAD z-score (F1 0.76), IsolationForest, Holt-Winters/GBM forecasts, BGE-small embeddings, VADER |
| Data | Open-Meteo weather + air quality, GDELT/NewsAPI, Frankfurter FX, Wikimedia pageviews, Nager.Date |

📘 **Scenario book (PDF):** [`docs/TaskForge-Scenarios.pdf`](docs/TaskForge-Scenarios.pdf) — regenerate with
`backend/.venv/bin/python docs/tools/build_scenarios_pdf.py`.

### Run the control room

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
Lightest on a laptop: `./run-light.sh` (both servers niced, one Ctrl-C stops them). Director Mode: press **G** in the OS, or open `/os?director=hero` for the 3-minute tour.

Optional env: `ANTHROPIC_API_KEY` (LLM solver), `NEWSAPI_KEY`, `COMPANY_LAT/LON/CITY`, `TASKFORGE_OFFLINE=1`.

### Design, Stories & Business

- **Design: Foundry skin.** Molten and alloy colours, Instrument Serif headings and Geist UI text. The landing page and
  the OS share the same `--f-*` tokens. Holo Command and Aurora are still available. Reduced motion is respected
  everywhere, and the axe serious issues are fixed.
- **Story Mode** ([docs/18](docs/18-story-mode.md)). YAML stories drive the real apps through real API calls, live or
  from a recording:
  - **Built-in stories:** Diwali Rush, Track 1 Forge, Agent Bake-off, Incident Immunity, AI PR Gate, a Grand Tour of
    all 58 apps, and the Director story.
  - **During a story:** choose at decision points, take over and rejoin, and follow the ledger.
  - **At the end:** an Impact Summary and a PDF report.
  - **How to start one:** the Rail's Story menu, `⌘K` → ▶, `/os?story=<id>`, or the **Stories** app (which also has a
    safe Author tab).
- **Business Space** ([docs/17](docs/17-business-integration.md)). Nine apps:
  - Onboarding, the Integrations marketplace, a Workflows DAG builder, ROI, API keys, MCP, Audit and Admin.
  - **Connectors:** GitHub, Slack, Teams and Jira. Each is labelled Live, Sandbox or Planned. Sandbox is the default.
  - **Live mode:** needs the user's own credentials and an open Private Vault. Secrets are write-only and encrypted at
    rest.
  - **Security:** inbound webhooks are HMAC-verified, outbound webhooks are signed and retried, API keys are scrypt-hashed
    with RBAC, every action is audit-logged.
  - **For developers:** a public API at `/api/biz/v1`, an MCP server (stdio + Streamable HTTP at `/mcp`), and a CI gate
    with `python -m app.cli gate`.

## Docs
[Research](docs/01-problem-research.md) · [Ideation](docs/02-ideation.md) · [Architecture](docs/03-architecture.md) ·
[Taxonomy](docs/04-task-taxonomy.md) · [Roadmap](docs/05-roadmap.md) · [Decision log](docs/06-decision-log.md) ·
[Data sources & APIs](docs/07-data-sources-and-apis.md) · [Business & market](docs/08-business-and-market.md) ·
[Model report](docs/models/intel-models.md) · [Track 1 technical](docs/13-technical-explanation.md) ·
[Business integration](docs/17-business-integration.md) · [Story Mode](docs/18-story-mode.md) · [Remaining work](docs/19-remaining-work.md)

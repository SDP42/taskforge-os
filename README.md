<div align="center">

# ◆ TaskForge

### The Coding Task Factory, and the control room around it

**Turn a real repository into execution-verified coding tasks. Then use those tasks to judge AI agents, gate AI pull
requests and grow engineers.**

*Innodata AI Hackathon 2026 · Track 1 · team Outlierz*

![Track 1](https://img.shields.io/badge/Track%201-Coding%20Task%20Factory-ff7a1a?style=flat-square)
![Source](https://img.shields.io/badge/source-pallets%2Fclick%208.5.1-3b3b3b?style=flat-square)
![Harbor](https://img.shields.io/badge/Harbor-0.25-1f6feb?style=flat-square)
![nop/oracle](https://img.shields.io/badge/nop%20%2F%20oracle-0.0%20%2F%201.0-2ea043?style=flat-square)
![mutants](https://img.shields.io/badge/mutants%20killed-57%2F58-2ea043?style=flat-square)
![repeatable](https://img.shields.io/badge/batch%20hash-identical%20×2-8957e5?style=flat-square)

[**Judges: start here**](#-judges-start-here) ·
[Deliverables](#-track-1-deliverables) ·
[How the factory works](#-how-the-factory-works) ·
[The control room](#-taskforge-os--the-control-room) ·
[Run it](#-run-it) ·
[Docs](#-documentation)

<br/>

<img src="docs/screens/phase-C/harbor-judge-foundry.png" alt="Harbor Factory in TaskForge OS: the Track 1 pipeline stages, Judge Mode with 12 of 12 claims verified, and the validation matrix" width="100%"/>

<sub>Harbor Factory, the Track 1 pipeline inside TaskForge OS. Every number on screen is read from the evidence files in
<code>submission/</code>.</sub>

</div>

---

## ✦ In one minute

| | |
|---|---|
| **Input** | [pallets/click](https://github.com/pallets/click) at release **8.5.1**, commit `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1`. All 2,433 existing tests pass there. |
| **Output** | Harbor 0.25 **feature-development** task packages. Each holds an instruction, a hidden test suite, a reference patch and a Dockerfile pinned to that commit. |
| **Proof** | Every shipped task scores **nop 0.0 / oracle 1.0** in Docker. **57 of 58** planted mutants are caught. **13 of 13** failure cases are handled correctly. Two clean runs give an **identical batch hash**. |
| **Rule** | Nothing is hand-fixed. A candidate passes every gate or it is rejected. That includes tasks a model proposes. |

This repository is our Track 1 entry. `taskfactory/` is the pipeline and `submission/` is what it produced. Everything
else is **TaskForge OS**, a browser control room that runs the pipeline, shows its evidence and tells the story. The
tasks don't need the OS, and neither do the judges.

---

## ⚖ Judges, start here

You need Docker running and Harbor 0.25.x (`pip install "harbor==0.25.*"`).

**1. The no-op agent must score 0.0:**

```bash
harbor run -p submission/tasks/click-option-conflicts -a nop -k 1 -o out/nop --no-delete -y
```

**2. The reference solution must score 1.0:**

```bash
harbor run -p submission/tasks/click-option-conflicts -a oracle -k 1 -o out/oracle --no-delete -y
```

**3. The whole factory, from a fresh clone of click, inside a standard container:**

```bash
taskfactory/judge.sh run
```

`judge.sh` also takes `harbor`, `gates`, `sweep`, `repeat` and `report`. The full walkthrough is in
[`submission/README.md`](submission/README.md).

---

## 📦 Track 1 deliverables

| Deliverable the guide asks for | Where it is |
|---|---|
| **Runnable source code + setup** | [`taskfactory/`](taskfactory/) · [`submission/README.md`](submission/README.md) · [`taskfactory/judge.sh`](taskfactory/judge.sh) (needs only Docker) |
| **Sample outputs, tagged to the starting commit** | [`submission/tasks/`](submission/tasks/): 6 tasks in 5 families, with `base_commit` in each `task.toml`. [`submission/variants/`](submission/variants/): the other variant of 4 blueprints. Catalogue: [`submission/TASKS.md`](submission/TASKS.md) |
| **Validation evidence** | [`submission/EVIDENCE.md`](submission/EVIDENCE.md): Harbor nop/oracle matrix, mutation testing, failure cases, variant sweep, repeatability, AI agent evaluation. Raw logs: [`submission/evidence/`](submission/evidence/) |
| **Technical explanation** | [`docs/13-technical-explanation.md`](docs/13-technical-explanation.md): design, assumptions, reused components, models and tools, variation strategy, manual fixes, limitations |
| **Walkthrough demo** | [`submission/TaskForge-Walkthrough.mp4`](submission/TaskForge-Walkthrough.mp4) · script [`submission/DEMO.md`](submission/DEMO.md) |

### The shipped tasks

| Task | Family | Hidden tests (F2P) | Mutation score |
|---|---|---:|---:|
| `click-bytesize-param-type-1024` | new parameter type | 24 | 1.0 |
| `click-duration-param-type-seconds` | new parameter type | 21 | 1.0 |
| `click-choice-suggestions-06` | changed error behaviour | 6 | 0.8 |
| `click-command-examples-prompt` | help output | 4 | 1.0 |
| `click-option-conflicts` | option interaction | 5 | 1.0 |
| `click-prompt-max-attempts` | interactive input | 5 | 1.0 |

Every task also keeps the full existing suite green: **2,434 pass-to-pass tests**. The batch hash is `61330c55e6c77435…`,
and it is the same on both clean runs.

> **The factory has grown since this batch was packaged.** `taskfactory/blueprints.py` now has **9 blueprints**. The 3
> new families are `command-aliases`, `no-color` and `envvar-separator`. Each passes the native checks against
> click 8.5.1. Packaging them into `submission/` needs a Docker run (`taskfactory/judge.sh run`, then `sweep`, `gates`,
> `repeat` and `report`). Until that run is done, the tables above describe exactly what is in `submission/`.
> See [docs/19](docs/19-remaining-work.md).

---

## ⚙ How the factory works

```mermaid
flowchart LR
    A[clone click 8.5.1] --> B{baseline<br/>suite green?}
    B -- no --> X[stop]
    B -- yes --> C[novelty check<br/>vs upstream main]
    C --> D[blueprint<br/>+ seeded variant]
    D --> E[derive F2P / P2P<br/>by execution]
    E --> F[mutation testing<br/>on the reference]
    F --> G[package for<br/>Harbor 0.25]
    G --> H[pre-flight<br/>nop + oracle]
    H --> I[harbor lint<br/>+ harbor run]
    I --> J[(batch hash)]
    F -. a mutant survives .-> R[reject + log]
    H -. a reward is wrong .-> R
```

| Stage | What it guarantees |
|---|---|
| **Baseline** | The starting commit is a real release with a green suite, so every failure later on comes from the task. |
| **Novelty** | The feature does not already exist on upstream `main`, so a model cannot just remember the answer. |
| **Blueprint + variant** | A parametric feature with a seeded choice of variant, such as binary vs decimal kilobytes. Variants are checked to *behave* differently, not just read differently. |
| **F2P / P2P by execution** | Fail-to-pass and pass-to-pass tests come from running the code, never from a list someone wrote. |
| **Mutation testing** | One-token bugs are planted in the reference patch. If the hidden tests miss one, the task is too weak. |
| **Harbor matrix** | Every package is run with the no-op agent (must score 0.0) and the oracle (must score 1.0), in Docker. |
| **Repeatability** | The same commit and seed give byte-identical packages, proven by two runs from an empty folder. |

**Pipeline subcommands** (`python -m taskfactory <cmd>`):

| Command | What it does |
|---|---|
| `run` | Runs the whole factory and writes `EVIDENCE.md`. |
| `sweep` | Validates every variant of every blueprint, then checks that the variants behave differently. |
| `gates` | Failure cases: defective candidates must be rejected and cheating agents must score 0. |
| `evaluate` | Runs AI coding agents on the tasks through Harbor. The default is local Ollama. |
| `propose` | A model proposes new tasks, and the same gates accept or reject them. |
| `repeat` | Two clean runs, which must give the same batch hash. |
| `report` | Rebuilds `EVIDENCE.md` and `TASKS.md` from the raw evidence. |

---

## 🖥 TaskForge OS: the control room

A browser operating system wrapped around the factory: **58 apps in 8 Spaces**, every one reading a real backend
endpoint. It is optional for Track 1. It is what turns a folder of task packages into something a company can use.

<table>
<tr>
<td width="50%"><img src="docs/screens/phase-C/home-foundry.png" alt="TaskForge OS Home: what needs a human stamp, the Track 1 card and the tours"/></td>
<td width="50%"><img src="docs/screens/phase-C/trust-case-foundry.png" alt="Trust Court: an AI pull request as a case file with exhibits and a verdict seal"/></td>
</tr>
<tr>
<td><sub><b>Home</b> says in one sentence what needs you. It shows the Track 1 evidence and the tours.</sub></td>
<td><sub><b>Trust Court</b> turns an AI pull request into a case file with exhibits and a verdict.</sub></td>
</tr>
</table>

| Space | Purpose | Apps |
|---|---|---|
| **Home** | What is happening, and what needs a human | Home · Ask JARVIS · Stories |
| **Forge** | Turn a repo into validated coding tasks. Track 1 lives here | Harbor Factory · Factory · Task Explorer · Task Families · Diversity Galaxy · Test LED Wall · Kernel Monitor · Repeatability Proof |
| **Evaluate** | Which agent or model we can trust, and at what cost | Arena · Eval Lab · Capability Frontier · Cost Router · Agent HR · Context Lab · Swarm Arena · Multiverse Replay |
| **Guard** | Ship AI-written code safely | Trust Court · Slopsquat Shield · Injection Gauntlet · Regression Vaccines · Risk & Test Gaps · Production Shadow · Requirement Web · Code Tectonics · Doc Rings · Vibe-Code Autopsy · Feature Lab |
| **Operate** | Run a simulated company with an AI operator | Command Center · Mission Library · Mission Viewer · Mission Theatre · Theatre Wall · Signals & Data · Evidence Bus |
| **World** | See the company and the code in 3D | Digital Twin · Code City 3D · Knowledge Graph |
| **Grow** | Skills for people and agents | Skill Passport · Campus League · Mentor · Comprehension Gate · Dev Anatomy · Explain-This-Fix Podcast · Talent Studio |
| **Business** | Plug TaskForge into a company | Business Home · Onboard · Integrations · Workflows · ROI · API Keys · MCP Server · Audit Log · Admin · Private Vault · Feature Map |

The full catalogue, with what each app reads and produces, is in [docs/22](docs/22-app-catalogue.md).

### Stories, narrated

**Story Mode** passes one piece of work from app to app. Every hand-off is a real API call, a person makes the
decisions, and a Contribution Ledger records what each app added. Every story is **narrated** by a neural Indian-English
voice (Microsoft *Prabhat*), with word-by-word captions, an ambient sound bed and no dead air between steps.

| Story | What happens |
|---|---|
| **Forging Track 1** | click → task packages → hidden tests → Merkle proof → evidence health → IRT |
| **AI PR Gate** | An AI pull request → Trust Court verdict → Slopsquat scan → vaccines → merge decision |
| **Agent Bake-off** | Arena → IRT ability → capability frontier → cost router → Agent HR → hire |
| **Incident to Immunity** | A replayed incident → autopsy → blast radius → antibodies → a narrated podcast |
| **Diwali Wholesale Rush** | Holiday calendar → demand shock → festive mission → risk map → pricing vaccines |
| **The Grand Tour** | Every one of the 58 apps once, each with one live number |

You can play one from the Rail's **▶ Story** menu, from `⌘K` → `▶`, from the Stories app, or with
`/os?story=<id>`. There are more details in [docs/18](docs/18-story-mode.md) and [docs/21](docs/21-narration-and-voice.md).

### Business Space

The Business Space lets a company connect TaskForge to its own tools:
- **Connectors:** a CI gate, GitHub, Slack, Teams and Jira. Each one is labelled **Live**, **Sandbox** or **Planned**.
- **Workflows:** a DAG builder.
- **Public API:** API keys hashed with scrypt, with RBAC.
- **MCP server:** over stdio and Streamable HTTP.
- **Audit log** and **ROI** report. ROI shows every formula and keeps measured and assumed inputs apart.

The **Private Vault** seals the machine. When it is sealed, all outbound network is refused and only local models run.
See [docs/17](docs/17-business-integration.md).

---

## 🚀 Run it

<details open>
<summary><b>The control room (backend + frontend)</b></summary>

```bash
cd backend
uv venv .venv --python 3.12
uv pip install -p .venv/bin/python -r requirements.txt
.venv/bin/uvicorn app.main:app --port 8077 --timeout-graceful-shutdown 2
```

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173 (landing) · /os (the OS)
```

On Windows, use `.venv\Scripts\python.exe` and `.venv\Scripts\uvicorn.exe`. On a laptop, `./run-light.sh` starts both
servers at low priority, and one Ctrl-C stops both.

</details>

<details>
<summary><b>The factory on the host (no OS needed)</b></summary>

Needs Python ≥ 3.11, git, [uv](https://github.com/astral-sh/uv) and, for the Docker stage, Harbor 0.25.x.

```bash
python -m taskfactory run --no-harbor     # ~3 min: generate, validate, package
python -m taskfactory run                 # ~20 min: adds the Harbor nop/oracle matrix in Docker
```

</details>

<details>
<summary><b>Tests and the reproduce script</b></summary>

```bash
cd backend && .venv/bin/python -m pytest -q          # backend
cd frontend && npx tsc -b && npx vitest run           # frontend: types, registry coverage, tokens, narration
./reproduce.sh --quick                                # ~5 min, writes docs/reproduce-report.md
```

</details>

<details>
<summary><b>Optional environment variables</b></summary>

| Variable | Effect |
|---|---|
| `TASKFORGE_OFFLINE=1` | No outbound calls. Live data falls back to cached or synthetic data. |
| `NEWSAPI_KEY` | Live news headlines in Signals (GDELT is used without it). |
| `COMPANY_LAT` / `COMPANY_LON` / `COMPANY_CITY` | Location for the weather and air-quality signals. |

Model evaluation is **local-first**: the default solver is Ollama. Cloud keys are read from the environment only and
are never stored.

</details>

---

## 🗂 Repository map

```
taskfactory/        the Track 1 pipeline: blueprints, gates, evaluate, propose, sweep, repeat, judge.sh, docker/
submission/         what it produced: tasks/, variants/, evidence/, EVIDENCE.md, TASKS.md, DEMO.md, walkthrough video
backend/            FastAPI (port 8077)
  app/factory/      task generation for the demo codebases and the analysis tools (Trust Court, Slopsquat, Swarm…)
  app/intel/        company simulation: JARVIS, signals, forecasts, risk, vaccines, shadow traffic
  app/story/        Story Mode conductor, YAML stories, recordings
  app/voice/        neural narration: render, cache, build
  app/business/     /api/biz: connectors, workflows, keys, ROI, MCP server
  seed_codebases/   14 small synthetic department codebases (demo data, not Track 1 tasks)
frontend/           React 18 + Vite + TypeScript: landing page, /os, /twin, /kit
  src/kernel/       app registry, windows, SSE store, Story client
  src/shell/        Floor, Rail, Anvil bar, Spotlight, Story Player
  src/os/apps/      the 58 apps
  src/voice/        narrator, captions, live-feature lines
  public/voice/     pre-rendered narration (MP3 + word timings)
docs/               research, architecture, decisions, guides (see the index below)
```

---

## 📚 Documentation

Start with the **[docs index](docs/README.md)**. The most useful pages:

| If you want to… | Read |
|---|---|
| Understand the Track 1 design and its limits | [13 · Technical explanation](docs/13-technical-explanation.md) |
| See how the whole system fits together | [03 · Architecture](docs/03-architecture.md) |
| Find an app and what it does | [22 · App catalogue](docs/22-app-catalogue.md) |
| Call the backend | [23 · API reference](docs/23-api-reference.md) |
| Set up, test and contribute | [24 · Developer guide](docs/24-developer-guide.md) · [CONTRIBUTING](CONTRIBUTING.md) |
| Write or play a story | [18 · Story Mode](docs/18-story-mode.md) |
| Change the narration | [21 · Narration and voice](docs/21-narration-and-voice.md) |
| Connect TaskForge to a company | [17 · Business integration](docs/17-business-integration.md) |
| See what is not finished | [19 · Remaining work](docs/19-remaining-work.md) |
| Know why something was decided | [06 · Decision log](docs/06-decision-log.md) |

---

<div align="center">
<sub>Built for the Innodata AI Hackathon 2026 by team Outlierz. Source repository for the tasks:
<a href="https://github.com/pallets/click">pallets/click</a> (BSD-3-Clause). The narration voice is Microsoft
en-IN-PrabhatNeural, rendered with <a href="https://github.com/rany2/edge-tts">edge-tts</a>.</sub>
</div>

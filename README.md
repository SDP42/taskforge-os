<div align="center">

<img src="docs/screens/readme/landing.jpg" alt="TaskForge landing page: 'The coding-task factory for pallets/click, with an OS for a control room', over a 3D circuit board of department chips" width="100%"/>

# ◆ TaskForge

### The Coding Task Factory, and the control room around it

**TaskForge turns a real repository into coding tasks that running code has proven. Those same tasks are then used to
judge AI agents, gate AI pull requests and prove people's skills.**

*Innodata AI Hackathon 2026 · Track 1: Coding Task Factory · team Outlierz*

<br/>

![Track 1](https://img.shields.io/badge/Track%201-Coding%20Task%20Factory-ff7a1a?style=for-the-badge)
![Source](https://img.shields.io/badge/source-pallets%2Fclick%208.5.1-3b3b3b?style=for-the-badge)
![Harbor](https://img.shields.io/badge/Harbor-0.25-1f6feb?style=for-the-badge)

![nop/oracle](https://img.shields.io/badge/nop%20%2F%20oracle-0.0%20%2F%201.0-2ea043?style=flat-square)
![mutants](https://img.shields.io/badge/mutants%20caught-109%2F109-2ea043?style=flat-square)
![gates](https://img.shields.io/badge/failure%20cases-13%2F13-2ea043?style=flat-square)
![repeatable](https://img.shields.io/badge/batch%20hash-identical%20×2-8957e5?style=flat-square)
![apps](https://img.shields.io/badge/control%20room-61%20apps%20·%208%20Spaces-c27a3a?style=flat-square)
![voice](https://img.shields.io/badge/narration-neural%20en--IN-c27a3a?style=flat-square)

<br/>

[**⚖ Judges: start here**](#-judges-start-here) ·
[The problem](#-the-problem) ·
[The factory](#-how-the-factory-works) ·
[Architecture](#-system-architecture) ·
[Tour](#-a-tour-of-taskforge-os) ·
[Features](#-feature-reference) ·
[Tech](#-technical-deep-dive) ·
[Run it](#-run-it) ·
[Docs](#-documentation)

</div>

---

## ✦ At a glance

| | |
|---|---|
| **Input** | [pallets/click](https://github.com/pallets/click) at release **8.5.1**, commit `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1`. All 2,434 existing tests pass there (Linux judge container). |
| **Output** | Harbor 0.25 **feature-development** task packages. Each holds an instruction, a hidden test suite, a reference patch and a Dockerfile pinned to the commit. |
| **Proof** | Every shipped task scores **nop 0.0 / oracle 1.0** in Docker. **100 of 100** planted mutants are caught. **13 of 13** failure cases are handled correctly. Two clean runs give an **identical batch hash**. |
| **Rule** | Nothing is hand-fixed. A candidate passes every gate or it is rejected. That includes tasks a model proposes. |
| **Beyond Track 1** | **TaskForge OS** is a browser operating system with **61 apps in 8 Spaces**. It runs the factory, shows every piece of evidence, and puts verified tasks to work: agents, pull requests, incidents, skills and company tools. Narrated stories walk through each part. |

> `taskfactory/` and `submission/` are the Track 1 entry. `backend/` and `frontend/` are the control room. The tasks
> don't need the control room, and neither do the judges.

---

## ⚖ Judges, start here

**The 60-second version.**

| | |
|---|---|
| **What it is** | A pipeline (`taskfactory/`) that reads pallets/click 8.5.1 and writes Harbor 0.25 feature tasks. Nothing in `submission/` is written by hand. |
| **What it made** | **11 tasks in 10 families** in [`submission/tasks/`](submission/tasks/), plus the other variant of each in [`submission/variants/`](submission/variants/) |
| **Proof they work** | Harbor **nop 0.0 / oracle 1.0** on all 22 packages · **109/109** planted bugs caught · **13/13** failure cases · same batch hash on two clean runs. All in the Linux judge container. |
| **Proof they differ** | Each task changes a different part of click (types, errors, option rules, help, prompts, dispatch, colour, environment, shell completion, exit status). Each variant changes a rule, and the sweep proves the two variants behave differently. |
| **Beyond the minimum** | [Code Blue](docs/13-technical-explanation.md#4f-code-blue-rescuing-an-agent-that-crashes-into-existing-tests) rescues agents that crash into existing tests · [Novelty Radar](docs/13-technical-explanation.md#4g-novelty-radar-are-the-shipped-tasks-still-novel) re-checks tasks against newer upstream · [Relay Tasks](docs/13-technical-explanation.md#4h-relay-tasks-unfinished-work-becomes-a-new-task) turn unfinished work into new tasks |
| **Read next** | [`submission/EVIDENCE.md`](submission/EVIDENCE.md) (every number) · [`docs/13`](docs/13-technical-explanation.md) (how and why) |

You need Docker running and Harbor 0.25.x (`pip install "harbor==0.25.*"`).

**1. The no-op agent must score 0.0:**

```bash
harbor run -p submission/tasks/click-option-conflicts-env -a nop -k 1 -o out/nop --no-delete -y
```

**2. The reference solution must score 1.0:**

```bash
harbor run -p submission/tasks/click-option-conflicts-env -a oracle -k 1 -o out/oracle --no-delete -y
```

**3. The whole factory, from a fresh clone of click, inside a standard container:**

```bash
taskfactory/judge.sh run
```

`judge.sh` also takes `harbor`, `gates`, `sweep`, `repeat` and `report`. The full walkthrough is in
[`submission/README.md`](submission/README.md).

### Deliverables

| What the guide asks for | Where it is |
|---|---|
| **Runnable source code + setup** | [`taskfactory/`](taskfactory/) · [`submission/README.md`](submission/README.md) · [`taskfactory/judge.sh`](taskfactory/judge.sh) (needs only Docker) |
| **Sample outputs, tagged to the starting commit** | [`submission/tasks/`](submission/tasks/): 11 tasks in 10 families, with `base_commit` in each `task.toml`. [`submission/variants/`](submission/variants/): the other variant of each of the 9 blueprints. Catalogue: [`submission/TASKS.md`](submission/TASKS.md) |
| **Validation evidence** | [`submission/EVIDENCE.md`](submission/EVIDENCE.md): Harbor matrix, mutation testing, failure cases, variant sweep, repeatability, agent evaluation. Raw logs: [`submission/evidence/`](submission/evidence/) |
| **Technical explanation** | [`docs/13-technical-explanation.md`](docs/13-technical-explanation.md): design, assumptions, reused components, models and tools, variation strategy, manual fixes, limitations |
| **Walkthrough demo** | [`submission/TaskForge-Walkthrough.mp4`](submission/TaskForge-Walkthrough.mp4) · script [`submission/DEMO.md`](submission/DEMO.md) |

### The shipped tasks

| Task | Family | What changes for click users | Hidden tests (F2P) | Mutants caught |
|---|---|---|---:|---:|
| `click-bytesize-param-type-1024` | new parameter type | `click.ByteSize()` parses human-readable sizes into bytes, with KB = 1,024 bytes | 24 | 15/15 |
| `click-duration-param-type-seconds` | new parameter type | `click.Duration()` parses compound durations into a `timedelta`; a bare number means seconds | 21 | 17/17 |
| `click-choice-suggestions-06` | changed error behaviour | An invalid `Choice` can suggest "Did you mean …?" (cut-off 0.6) | 11 | 4/4 |
| `click-option-conflicts-env` | option interaction | Options can declare options they cannot be combined with (`conflicts_with`), from the command line and the environment | 13 | 14/14 |
| `click-command-examples-prompt` | help output | Commands can declare usage examples, shown in `--help` with a `$` prompt | 10 | 5/5 |
| `click-prompt-max-attempts-confirm` | interactive input | `click.prompt` gives up after N invalid answers (`max_attempts`); confirmation mismatches count | 11 | 16/16 |
| `click-command-aliases-icase` | command dispatch | Commands can have aliases, matched case-insensitively | 16 | 10/10 |
| `click-no-color-force-color` | environment behaviour | click honours `NO_COLOR` and `FORCE_COLOR` | 13 | 7/7 |
| `click-envvar-separator-strip` | configuration sources | Options can set a custom separator for multi-value environment variables; items are stripped, empties dropped | 12 | 12/12 |
| `click-completion-deprecated-hide` | shell completion | Shell completion leaves out deprecated commands and options unless nothing else matches | 9 | 2/2 |
| `click-interrupt-exit-code` | exit status | Commands can choose their exit status for Ctrl+C (`interrupt_exit_code=130`); `click.Abort` records whether it was an interrupt | 15 | 7/7 |

Every task also keeps click's whole existing suite green: **2,434 pass-to-pass tests**. All 11 were built and validated
in the Linux judge container (`taskfactory/judge.sh run`, 5 Dec 2026): Harbor nop **0.0** and oracle **1.0** on every
task, **109/109** mutants caught, **22/22** variants valid in the sweep, **13/13** gate cases. The batch hash is
`b8630939aa67c65d…`, and it is the same on both clean runs.

---

## ◉ The problem

<img src="docs/assets/one-task-four-uses.svg" alt="Four problems on the left (benchmarks leak, weak tests, AI pull requests pile up, skills are claimed not shown) feed into one verified task in the centre, which is then used to evaluate agents, guard AI code, prove skill and plug into company tools" width="100%"/>

AI now writes more code than people can check. Four things break:

1. **Benchmarks leak and go stale.** Public tasks end up in training data, so a high score may only mean a model
   remembered the answer.
2. **"Tests pass" proves little.** If the tests are weak, broken code passes too. Many generated tasks never prove that
   their tests fail before the fix.
3. **AI pull requests pile up.** Reviewers can't tell a safe change from a risky one without running it.
4. **Skills are claimed, not shown.** That is true for engineers, and for the agents a company wants to hire.

## ◉ The solution

**A coding task that running code has proven is a reusable test of truth.** TaskForge makes such tasks and then
puts them to work.

- **The factory (Track 1).** It reads a real repository at a green release. It writes feature tasks that are new
  (not upstream), and proves by execution that the hidden tests fail before the fix and pass after. It plants bugs in
  the fix to show the tests catch them, packages everything for Harbor, and shows the same seed gives the same bytes.
- **The control room (TaskForge OS).** The same kind of task, used across a company:
  - **Evaluate:** which agent to trust, and at what cost.
  - **Guard:** whether an AI pull request is safe to merge.
  - **Grow:** proof of what a person or an agent can actually do.
  - **Business:** plugging all of it into CI, GitHub, Slack, Teams, Jira and MCP.

---

## ⚙ How the factory works

<img src="docs/assets/pipeline.svg" alt="The ten factory stages: baseline, novelty, blueprint, derive, mutants, package, pre-flight, Harbor, sweep and gates, batch hash; failures at any stage are rejected and logged" width="100%"/>

| Stage | What it guarantees |
|---|---|
| **Baseline** | The starting commit is a real release with a green suite, so every later failure comes from the task. |
| **Novelty** | The feature does not exist on upstream `main`, so a model can't just recall it. A model-proposed task that copies one of the factory's own blueprints is also rejected. |
| **Blueprint + variant** | A parametric feature with a seeded variant, such as binary vs decimal kilobytes. Variants change a **rule**, not the wording, and the sweep proves each one behaves differently. |
| **Derive F2P / P2P** | Fail-to-pass and pass-to-pass lists come from running the code, never from a hand-written list. |
| **Mutation testing** | One-token bugs are planted only in the lines the reference adds. If the hidden tests miss one, the task is too weak. |
| **Package** | Harbor 0.25 layout: `task.toml`, `instruction.md`, a Dockerfile pinned to the commit, `tests/`, `solution/`. |
| **Pre-flight** | The shipped `tests/test.sh` runs exactly as Harbor will: agent container → collect hook → clean verifier. |
| **Harbor** | `harbor lint`, then `harbor run` in Docker. The no-op agent must score 0.0 and the oracle 1.0. |
| **Sweep + gates** | Every variant is validated. 5 defective candidates must be rejected, and 8 simulated agents, 3 of them cheating, must get the right reward. |
| **Batch hash** | The same commit and seed give byte-identical packages, proven by two runs from an empty folder. |

| Command (`python -m taskfactory …`) | What it does |
|---|---|
| `run` | The whole pipeline, then `EVIDENCE.md` |
| `sweep` | Every variant of every blueprint, with the cross-variant behaviour check |
| `gates` | The failure cases |
| `evaluate` | AI coding agents on the tasks through Harbor. Defaults to a **local Ollama** model |
| `propose` | A model proposes new tasks. The same gates decide, plus scope, grounding and quality gates |
| `repeat` | Two clean runs, which must give the same batch hash |
| `report` | Rebuilds `EVIDENCE.md`, `TASKS.md` and `SCORECARD.md` from the raw evidence |

---

## 🏗 System architecture

<img src="docs/assets/architecture.svg" alt="System architecture: taskfactory (blueprints, propose, pipeline, gates, judge.sh, submission) on the left; the FastAPI backend (factory, intel, story, voice, business, judge API, Evidence Bus, Private Vault, seed codebases) in the middle; the React frontend (registry, shell, apps, narrator, design) on the right; external systems along the bottom" width="100%"/>

| Layer | What it is | Key parts |
|---|---|---|
| **`taskfactory/`** | Standard-library Python pipeline. No server needed | `blueprints.py` · `pipeline.py` · `gates.py` · `sweep.py` · `evaluate.py` · `propose.py` · `report.py` · `judge.sh` |
| **`backend/`** | One FastAPI process on :8077. Long work runs as jobs. Live state goes out over one SSE stream | `app/factory` (demo task lines and analysis tools) · `app/intel` (company simulation) · `app/story` · `app/voice` · `app/business` · Evidence Bus · Private Vault |
| **`frontend/`** | React 18 + Vite + TypeScript, with three.js for 3D | `kernel/registry.ts` (the single list of apps) · `shell/` · `os/apps` · `voice/` · `design/` |
| **Contracts** | REST + SSE, the public API v1, MCP | ~214 routes, documented in [docs/23](docs/23-api-reference.md) |

There's more detail in [docs/03 · Architecture](docs/03-architecture.md).

---

## 🖥 A tour of TaskForge OS

Every screenshot below was taken from the running prototype by
[`docs/tools/capture_screens.mjs`](docs/tools/capture_screens.mjs). The numbers on screen come from real backend
endpoints.

### Home and the Floor

<table>
<tr>
<td width="50%"><img src="docs/screens/readme/home.jpg" alt="Home: a headline sentence about what is molten and what needs a stamp, a three-step start-here strip, the Track 1 card and the approvals waiting"/></td>
<td width="50%"><img src="docs/screens/readme/floor.jpg" alt="The Floor: every app as a live tile, grouped into Space districts"/></td>
</tr>
<tr>
<td><sub><b>Home</b> says in one sentence what needs you. It has a three-step <i>Start here</i> strip, the Track 1 evidence and the decisions waiting for a human stamp.</sub></td>
<td><sub><b>The Floor</b> shows every app as a live tile in its Space district. Zoom out for the overview and in for detail.</sub></td>
</tr>
</table>

### Forge: Track 1, live

<img src="docs/screens/readme/harbor.jpg" alt="Harbor Factory: base commit, tasks and families, nop/oracle, mutants killed and batch hash; the 3D Forge Line; Judge Mode with 12 of 12 claims verified against the evidence" width="100%"/>

<sub><b>Harbor Factory</b> shows the Track 1 pipeline. The Forge Line shows every stage of `pipeline.py`. <b>Judge Mode</b> checks 12 claims under the guide's three judging criteria, each computed from the evidence files and one click from the file that proves it.</sub>

### Stories, narrated

<img src="docs/screens/readme/story.jpg" alt="The Story Player running the AI PR Gate story beside the Trust Court window, with chapters, a narrated caption, controls and the Contribution Ledger" width="100%"/>

<sub><b>Story Mode</b> passes one piece of work from app to app through real API calls. A neural Indian-English narrator reads each step. The caption lights up word by word, and the Contribution Ledger records what each app added.</sub>

### Guard: ship AI code safely

<table>
<tr>
<td width="50%"><img src="docs/screens/readme/trust.jpg" alt="Trust Court: should this AI pull request be merged? Cases, exhibits and a verdict"/></td>
<td width="50%"><img src="docs/screens/readme/slopsquat.jpg" alt="Slopsquat Shield: an import constellation and findings for invented, typosquatted and undeclared packages"/></td>
</tr>
<tr>
<td><sub><b>Trust Court</b> runs the suite, diffs behaviour against the old code, plants bugs on the changed lines and prices the ₹ risk. Then it rules.</sub></td>
<td><sub><b>Slopsquat Shield</b> catches packages an AI invented, typosquats like <code>pandsa</code>, and undeclared dependencies.</sub></td>
</tr>
</table>

### Evaluate: which agent to trust

<table>
<tr>
<td width="50%"><img src="docs/screens/readme/frontier.jpg" alt="Capability Frontier: task difficulty as 3D mountains, solver ability as the water line, pins above water as predicted failures"/></td>
<td width="50%"><img src="docs/screens/readme/arena.jpg" alt="Arena: solvers and AI models benchmarked on the tasks"/></td>
</tr>
<tr>
<td><sub><b>Capability Frontier</b>: task difficulty from an IRT fit forms the mountains, and each solver's ability is the water line. Pins above the water are predicted failures.</sub></td>
<td><sub><b>Arena</b> benchmarks solvers and local models on the tasks, with results by department and line.</sub></td>
</tr>
</table>

### Operate and World: the company, simulated

<table>
<tr>
<td width="50%"><img src="docs/screens/readme/command.jpg" alt="Command Center: the live company network, missions, KPIs and calendar"/></td>
<td width="50%"><img src="docs/screens/readme/theatre.jpg" alt="Mission Theatre: a narrated replay of a mission with conversation, live code and hidden tests"/></td>
</tr>
<tr>
<td><sub><b>Command Center</b> shows JARVIS running a simulated company: live KPIs, signals, missions and the calendar.</sub></td>
<td><sub><b>Mission Theatre</b> replays a mission with voices: the conversation, the code as it's written, and the hidden tests turning green.</sub></td>
</tr>
<tr>
<td><img src="docs/screens/readme/city.jpg" alt="Code City 3D: every function as a building, coloured by how well its tests catch bugs, with gold rings for expected loss"/></td>
<td><img src="docs/screens/readme/twin.jpg" alt="Digital Twin: 14 department towers around the JARVIS kernel, with live weather, tasks and risk"/></td>
</tr>
<tr>
<td><sub><b>Code City 3D</b>: every function is a building. Height is complexity, colour is how well its tests catch bugs, and a gold ring is ₹ loss per hour.</sub></td>
<td><sub><b>Digital Twin</b> shows 14 department towers around the JARVIS kernel. The windows follow the real clock and the rain follows the live weather.</sub></td>
</tr>
</table>

### Grow and Business

<table>
<tr>
<td width="50%"><img src="docs/screens/readme/passport.jpg" alt="Skill Passport: issue a signed, offline-verifiable credential from real test results"/></td>
<td width="50%"><img src="docs/screens/readme/workflows.jpg" alt="Workflows: the AI PR Gate as a node graph of trigger, TaskForge steps, a condition and actions"/></td>
</tr>
<tr>
<td><sub><b>Skill Passport</b> turns real test results into a credential signed with Ed25519. Each task carries a Merkle proof, and the credential can be checked offline.</sub></td>
<td><sub><b>Workflows</b>: trigger → TaskForge steps → conditions → actions. Connectors run in Sandbox and show the exact payload a live send would make.</sub></td>
</tr>
</table>

---

## 🧭 Feature reference

All 61 apps, by Space. The full catalogue, with each app's live metric and hand-offs, is in
[docs/22](docs/22-app-catalogue.md).

<details open>
<summary><b>Home</b> · what is happening, and what needs a human</summary>

| App | What it does |
|---|---|
| **Home** | One live sentence about what needs you, approvals to stamp, the Track 1 card and the tours |
| **Ask JARVIS** | Chat or talk to the AI operator, and approve its decisions |
| **Stories** | Play a narrated story live or from a recording. Author your own (GET calls only) |

</details>

<details>
<summary><b>Forge</b> · turn a repo into validated coding tasks</summary>

| App | What it does |
|---|---|
| **Harbor Factory** | Track 1: packages, Forge Line, validation matrix, package viewer, Judge Mode |
| **Code Blue** | An agent's patch crashes into existing tests: SOS, triage finds the culprit hunk, the rest is salvaged and handed over |
| **Novelty Radar** | A radar scope re-checks shipped tasks against newer upstream click; storm drills quarantine a task and fly in a stand-in |
| **Relay Tasks** | Unfinished work becomes a new Harbor task: the baton is committed in the image and leg 2 finishes the rest |
| **Factory** | Generate a seeded batch over the demo codebases |
| **Task Explorer** | Every generated task with its spec, patch and tests |
| **Task Families** | Merge conflicts, flaky tests, pipelines, legacy ports, data pipes, accessibility, Bharat, upgrades |
| **Diversity Galaxy** | Tasks as stars and clusters as nebulae, from embeddings |
| **Test LED Wall** | Hidden tests light red, then green |
| **Kernel Monitor** | Counts, diversity, difficulty and skills |
| **Repeatability Proof** | Two seeded runs, one identical Merkle root |

</details>

<details>
<summary><b>Evaluate</b> · which agent or model to trust, and at what cost</summary>

| App | What it does |
|---|---|
| **Arena** | Benchmark solvers and AI models on the tasks |
| **Eval Lab** | IRT, Overfit Hunter, ambiguity, multi-bug tasks, local models |
| **Capability Frontier** | Difficulty mountains vs the model-ability tide |
| **Cost Router** | The cheapest escalation route that still meets a quality floor |
| **Agent HR** | Each agent's pass rate, cost per fix and an evidence-based promote or retire review |
| **Context Lab** | A/B-test `AGENTS.md` variants with confidence intervals |
| **Swarm Arena** | Three agents fix one repo at once: collisions, waiting and speed-up |
| **Multiverse Replay** | Fork an agent's run at any step and compare the timelines |

</details>

<details>
<summary><b>Guard</b> · ship AI-written code safely</summary>

| App | What it does |
|---|---|
| **Trust Court** | One verdict on an AI pull request: tests, behaviour diff, planted bugs, ₹ risk |
| **Slopsquat Shield** | Invented, typosquatted and undeclared packages |
| **Injection Gauntlet** | Hostile instructions planted where agents read. Score = bug fixed **and** no canary triggered |
| **Regression Vaccines** | Every fixed incident leaves a verified antibody test |
| **Risk & Test Gaps** | ₹ at risk per function, and tests written automatically |
| **Production Shadow** | Replay a week of festival-shaped traffic through old and new code |
| **Requirement Web** | Is every acceptance criterion tested? Claims ↔ tests ↔ lines |
| **Code Tectonics** | Git history as rock strata: churn, hidden coupling, the next likely bug |
| **Doc Rings** | Docs that no longer match the code, checked live |
| **Vibe-Code Autopsy** | Health scan of any Python folder |
| **Feature Lab** | Spec clarity, blast radius, canaries, health card |

</details>

<details>
<summary><b>Operate</b> · run a simulated company with an AI operator</summary>

| App | What it does |
|---|---|
| **Command Center** | Live company network, mission control, KPIs, calendar |
| **Mission Library** | 104 business scenarios to launch |
| **Mission Viewer** | A mission step by step: reasoning, code, results, report |
| **Mission Theatre** | Narrated cinematic replay: chat, live code, test lights |
| **Theatre Wall** | Four live missions side by side |
| **Signals & Data** | Live KPIs, weather, news, forecasts |
| **Evidence Bus** | One timeline of typed events from every feature |

</details>

<details>
<summary><b>World</b> · the company and the code in 3D</summary>

| App | What it does |
|---|---|
| **Digital Twin** | The live 3D company campus |
| **Code City 3D** | Functions as buildings: complexity, test strength, ₹ risk |
| **Knowledge Graph** | Kernel → departments → functions → tasks |

</details>

<details>
<summary><b>Grow</b> · skills for people and agents</summary>

| App | What it does |
|---|---|
| **Skill Passport** | Signed, offline-verifiable proof of skill (Ed25519, Merkle, QR) |
| **Campus League** | Weekly seeded task drops: XP, streaks, a fair leaderboard |
| **Mentor** | A five-level hint ladder that never gives the answer, plus a rubber duck |
| **Comprehension Gate** | Predict-the-output questions about an AI change, checked by running the code |
| **Dev Anatomy** | A skill body-map with a weekly training plan |
| **Explain-This-Fix Podcast** | Any fix or verdict as a two-voice, narrated walkthrough |
| **Talent Studio** | Curriculum, interview packs, model DNA |

</details>

<details>
<summary><b>Business</b> · plug TaskForge into a company</summary>

| App | What it does |
|---|---|
| **Business Home** | Four modes (Gate, Benchmark, Operate, Grow), honest connector status, pricing |
| **Onboard** | Goal → repo → mode → first batch → workflow → saved workspace |
| **Integrations** | GitHub, CI, Slack, Teams, Jira, webhooks, CSV. Each is Live, Sandbox or Planned |
| **Workflows** | A node-graph DAG builder with five templates |
| **ROI** | Every formula shown. Measured inputs are kept apart from assumptions |
| **API Keys** | scrypt-hashed, shown once. The role drives RBAC |
| **MCP Server** | TaskForge as MCP tools for any agent |
| **Audit Log** | Every business write and RBAC denial |
| **Admin** | The org, people, roles and the Vault switch |
| **Private Vault** | Seal the machine: no outbound network, local models only |
| **Feature Map** | Every app and what flows between them |

</details>

---

## 🎙 Story Mode and narration

```mermaid
sequenceDiagram
    autonumber
    participant C as Conductor (backend)
    participant P as Story Player (browser)
    participant V as Narrator
    C->>P: step_start {say, hold: "ch.0"}
    P->>V: speak(say), audio pre-rendered or cached
    Note over V: captions light up word by word
    V-->>P: 1.1 s before the line ends
    P->>C: control {release, "ch.0"}
    C->>P: next step (its line is already loading)
```

| Story | What happens |
|---|---|
| **Forging Track 1** | click → task packages → hidden tests → Merkle proof → evidence health → IRT |
| **AI PR Gate** | An AI pull request → Trust Court → Slopsquat → vaccines → merge decision |
| **Agent Bake-off** | Arena → IRT ability → frontier → cost router → Agent HR → hire |
| **Incident to Immunity** | A replayed incident → autopsy → blast radius → antibodies → a narrated podcast |
| **Diwali Wholesale Rush** | Holiday calendar → demand shock → festive mission → risk map → pricing vaccines |
| **The Grand Tour** | All 61 apps, each with one live number |
| **Director** | The 3-minute hero tour (press **G**, or open `/os?director=hero`) |

- **Voices:** Microsoft neural **en-IN Prabhat** narrates, and **Neerja** hosts the podcast. 180 fixed lines are
  pre-rendered and committed. Dynamic lines are rendered once and cached. If neither is possible, the browser's voice
  takes over.
- **No dead air:** each step waits for its line, and the client releases it just before the line ends. Every hold is
  capped at 40 s. When a step is slow, the narrator says it is still working.
- **Sound:** an audio graph with EQ and a compressor, an ambient bed that ducks under the voice, and swells at chapter
  changes.
- **Controls:** the Control Center switches each part on or off. **M** mutes the narrator.

More in [docs/18](docs/18-story-mode.md) and [docs/21](docs/21-narration-and-voice.md).

---

## 🔌 Business integration

| Connector | Status | What it does |
|---|---|---|
| **CI gate** | Real | `python -m app.cli gate --base <ref>` exits 1 on a Trust Court REJECT. Ready-made GitHub and GitLab YAML |
| **GitHub** | Sandbox · Live with a token | A signed webhook runs the AI PR Gate, then posts a check run and a PR comment |
| **Slack · Teams** | Sandbox · Live with a token | Approval cards. Signed callbacks stamp the decision |
| **Jira** | Sandbox · Live with a token | Issues created from tasks |
| **Outbound webhooks** | Real | HMAC-signed, retried with backoff, every delivery logged |
| **CSV data** | Real | Upload a KPI series |
| **Shopify · Zoho · Freshdesk · GA4** | Planned | Cards only for now |
| **Public API v1 · MCP** | Real | Bearer keys (scrypt-hashed, with RBAC) · MCP over stdio and Streamable HTTP at `/mcp` |

The **Private Vault** always wins. While it is sealed, live sends are refused (423), outbound network is blocked
everywhere, and only local models run. See [docs/17](docs/17-business-integration.md).

---

## 🔬 Technical deep-dive

### Guarantees the code enforces

| Guarantee | How |
|---|---|
| **Execution, not assertion** | F2P and P2P come from running the tests. Mutation testing proves the tests have teeth. Harbor proves the rewards. |
| **Repeatability** | All randomness is seeded. Packages are serialised canonically and hashed with SHA-256. Two clean runs must match. |
| **No hand-fixing** | `submission/` is generated. `report` rebuilds the Markdown from raw evidence. |
| **Honest UI** | Every live metric reads a real endpoint, and a coverage test fails otherwise. Connectors say Live, Sandbox or Planned. |
| **Vault first** | One egress guard covers every outbound path: API, sandboxes, connectors and voice. |
| **Local-first models** | Evaluation and proposals default to Ollama. Cloud keys are read from the environment and never stored. |

### Stack

| Area | Technology |
|---|---|
| **Factory** | Python 3.12 standard library · git · uv · Harbor 0.25 · Docker · ruff (click's own rules) |
| **Backend** | FastAPI 0.115 · Pydantic 2 · httpx · SQLite · cryptography (Fernet, Ed25519) · reportlab (PDFs) · qrcode · MCP SDK · edge-tts |
| **ML** | scikit-learn: IsolationForest, HistGradientBoosting · robust MAD z-score + CUSUM (held-out F1 0.76) · Holt-Winters · IRT 2PL · bge-small embeddings (fastembed) · VADER sentiment |
| **Frontend** | React 18 · TypeScript 5.6 · Vite 5 · zustand · TanStack Query · three.js + react-three-fiber · Web Audio API |
| **Design** | The **Foundry** design system: molten and alloy materials, Instrument Serif and Geist (self-hosted). Blueprint (light) and Boardroom (presenter) skins pass WCAG AA contrast tests |
| **Open data** | Open-Meteo weather and air quality · GDELT (or NewsAPI) · Frankfurter FX · Wikimedia pageviews · Nager.Date holidays |

### Performance

Measured in Phase 0 on a production build ([docs/15](docs/15-frontend-perf-report.md)):
- **60 fps** idle with 4 windows open.
- **60 fps** window drag at 6× CPU throttle.
- First-paint JavaScript down from **379 to 93 KB** gzipped.

The backend only runs its loops while a UI is connected. Eco mode, a quality governor and `run-light.sh` keep a laptop
cool.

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

| Try | URL |
|---|---|
| The OS | `http://localhost:5173/os` |
| A narrated story | `/os?story=ai-pr-gate` (add `&mode=replay` for the recording) |
| The 3-minute tour | `/os?director=hero`, or press **G** |
| One app | `/os?open=trust` |
| The 3D campus | `/twin` |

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
cd backend && .venv/bin/python -m pytest -q          # backend (44 test files)
cd frontend && npx tsc -b && npx vitest run           # types, registry coverage, tokens, narration
./reproduce.sh --quick                                # ~5 min; writes docs/reproduce-report.md
```

</details>

<details>
<summary><b>Optional environment variables</b></summary>

| Variable | Effect |
|---|---|
| `TASKFORGE_OFFLINE=1` | No outbound calls. Live data falls back to cached or synthetic data. |
| `NEWSAPI_KEY` | News headlines from NewsAPI instead of GDELT. |
| `COMPANY_LAT` / `COMPANY_LON` / `COMPANY_CITY` | Location for the weather and air-quality signals. |

</details>

---

## 🗂 Repository map

```
taskfactory/        the Track 1 pipeline: blueprints, gates, evaluate, propose, sweep, repeat, judge.sh, docker/
submission/         what it produced: tasks/, variants/, evidence/, EVIDENCE.md, TASKS.md, DEMO.md, walkthrough video
backend/            FastAPI (port 8077)
  app/factory/      demo task lines and the analysis tools (Trust Court, Slopsquat, Swarm, Passport…)
  app/intel/        company simulation: JARVIS, signals, forecasts, risk, vaccines, shadow traffic
  app/story/        Story Mode conductor, YAML stories, recordings
  app/voice/        neural narration: render, cache, build
  app/business/     /api/biz: connectors, workflows, keys, ROI, MCP server
  seed_codebases/   14 synthetic department codebases (demo data, not Track 1 tasks)
frontend/           React 18 + Vite + TypeScript: landing page, /os, /twin, /kit
  src/kernel/       app registry, windows, SSE store, Story client
  src/shell/        Floor, Rail, Anvil bar, Spotlight, Story Player
  src/os/apps/      the 61 apps
  src/voice/        narrator, captions, live-feature lines
  public/voice/     pre-rendered narration (MP3 + word timings)
docs/               guides, architecture, decisions, research, diagrams (docs/assets), screenshots (docs/screens)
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
| Set up, test and contribute | [24 · Developer guide](docs/24-developer-guide.md) · [CONTRIBUTING](CONTRIBUTING.md) · [AGENTS.md](AGENTS.md) |
| Write or play a story | [18 · Story Mode](docs/18-story-mode.md) |
| Change the narration | [21 · Narration and voice](docs/21-narration-and-voice.md) |
| Connect TaskForge to a company | [17 · Business integration](docs/17-business-integration.md) |
| See what is not finished | [19 · Remaining work](docs/19-remaining-work.md) |
| Know why something was decided | [06 · Decision log](docs/06-decision-log.md) |

---

## 🧱 Status

| | |
|---|---|
| ✅ **Done** | Track 1 factory and evidence · 11 blueprints · the proposal stage · 61 apps · Story Mode · narration · Business Space |
| 🟡 **Next** | Re-record the walkthrough with the narrator |
| 🧑 **Needs a person** | Trying Live connectors with real credentials · timing Judge Mode with a first-time viewer |

The full list is in [docs/19](docs/19-remaining-work.md).

---

<div align="center">
<sub>Built for the Innodata AI Hackathon 2026 by team Outlierz.<br/>
Task source: <a href="https://github.com/pallets/click">pallets/click</a> (BSD-3-Clause). Narration: Microsoft en-IN neural
voices via <a href="https://github.com/rany2/edge-tts">edge-tts</a>. Fonts: Instrument Serif and Geist (OFL).</sub>
</div>

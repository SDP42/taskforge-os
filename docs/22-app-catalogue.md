# 22 · App catalogue

TaskForge OS has **61 apps in 8 Spaces**. This page is generated from `frontend/src/kernel/registry.ts`, the single
source the Floor, the launcher, ⌘K, the Feature Map, the Grand Tour and the coverage tests are all built from. If an
app is added there, regenerate this page with `python docs/tools/build_app_catalogue.py`.

How to read the tables:
- **Live metric** is the number shown on the app's tile, and where it comes from: a REST endpoint, polled, or a key on
  the server-sent event stream (`/api/stream`).
- **Produces → accepts** are the entity types an app hands on and takes in. The Feature Map draws these as links, and
  Story Mode uses them for its baton hand-offs.
- ★ marks a *hero* app. Hero apps are pinned on the launcher bar and shown in the Highlights tour.

| Space | Alloy | Purpose | Apps |
|---|---|---|---:|
| [Home](#home) | gold-leaf | What's happening, what needs me, where to go | 3 |
| [Forge](#forge) | copper | Turn a repo into validated coding tasks — Track 1 lives here | 11 |
| [Evaluate](#evaluate) | steel | Which agent or model can we trust, at what cost | 8 |
| [Guard](#guard) | iron | Ship AI-written code safely | 11 |
| [Operate](#operate) | brass | Run the company with an AI operator | 7 |
| [World](#world) | titanium | See the company and the code in 3D | 3 |
| [Grow](#grow) | silver | Skills for people and agents | 7 |
| [Business](#business) | gold | Plug TaskForge into your company | 11 |

## Home
*What's happening, what needs me, where to go*

| App | What it is for | Live metric | Produces → accepts |
|---|---|---|---|
| ★ **Home** `home` | What's happening, what needs your stamp, the Track 1 evidence and where to go | decisions waiting · SSE `pending` | approval → mission, track1 |
| ★ **Ask JARVIS** `jarvis` | Chat or talk to the AI operator; approve decisions | decisions waiting · `/api/jarvis/state` | mission, approval → signal, mission |
| **Stories** `stories` | Play a story: one piece of work passed from app to app with real backend calls, human decisions and a Contribution Ledger | story library · `/api/story/library` | story → mission, pr, incident, track1 |

## Forge
*Turn a repo into validated coding tasks — Track 1 lives here*

| App | What it is for | Live metric | Produces → accepts |
|---|---|---|---|
| **Test LED Wall** `ledwall` | Hidden tests light red then green | evidence health · `/api/evidence/health` | run → task |
| **Repeatability Proof** `proof` | Two seeded runs → identical Merkle root | Merkle root · `/api/evidence/merkle` | batch → batch |
| **Diversity Galaxy** `galaxy` | Tasks as stars, clusters as nebulae | task diversity · `/api/viz/galaxy` | — → task |
| **Task Families** `families` | Phase 3 task families: merge conflicts, flaky tests, pipelines, legacy ports, data pipes, a11y, Bharat, upgrades | task families · `/api/families` | task → dept |
| ★ **Harbor Factory** `harbor` | Track 1 submission: pallets/click → validated Harbor 0.25 feature tasks, validation matrix, mutation and variation evidence | Track 1 packages · `/api/track1` | track1, batch → track1 |
| **Code Blue** `codeblue` | Emergency response for an agent that crashed into existing tests: SOS, hunk-by-hunk triage, salvage and a handover brief for a backup agent | crashes rescued · `/api/track1/codeblue` | track1 → track1 |
| **Novelty Radar** `radar` | Keeps watching upstream after the tasks ship: every task re-checked against newer releases, main and branches, with storm drills that quarantine a task and bring in a stand-in | novelty watch · `/api/track1/radar` | track1 → track1 |
| **Relay Tasks** `relay` | An agent that stalls or crashes leaves unfinished work; the factory turns it into the baton of a new leg-2 task that must keep what passes and finish the rest | relay tasks · `/api/track1/relay` | track1, task → track1 |
| **Task Explorer** `explorer` | Every generated coding task with spec, patch, tests | tasks in the bank · `/api/tasks` | task → task, dept |
| **Factory** `factory` | Generate a new seeded batch of validated tasks | validated tasks · `/api/metrics` | task, batch → dept, signal |
| **Kernel Monitor** `monitor` | Counts, diversity, difficulty, skills | diversity · `/api/metrics/diversity` | — → batch |

## Evaluate
*Which agent or model can we trust, at what cost*

| App | What it is for | Live metric | Produces → accepts |
|---|---|---|---|
| **Capability Frontier** `frontier` | Difficulty mountains vs model ability tide | capability frontier · `/api/viz/frontier` | — → agent |
| **Eval Lab** `evallab` | IRT, overfit hunter, ambiguity, multi-bug tasks, local models | IRT fit · `/api/eval/irt` | run → run, agent |
| **Swarm Arena** `swarm` | Three agents fix one repo at once: collisions, waiting and speed-up under three strategies | last swarm run · `/api/bus?type=swarm.run&limit=1` | run → task |
| **Cost Router** `router` | Cheapest escalation route that still meets a quality floor, replayed on the real run ledger | cost routes · `/api/router/plan` | — → agent, run |
| **Agent HR** `agenthr` | Each AI agent's pass rate, cost per fix, strengths and an evidence-based promote/retire review | agent profiles · `/api/agents/hr` | agent → agent, run |
| **Multiverse Replay** `multiverse` | Fork an agent's run at any step with a hint or your own edit, and compare the timelines | replayable runs · `/api/replay/candidates` | run → task, run |
| **Context Lab** `contextlab` | A/B-test AGENTS.md variants with confidence intervals; ablation shows which sections never matter | context A/B · `/api/contextlab/last` | — → agent |
| ★ **Arena** `arena` | Benchmark solvers / AI models on the tasks | solver runs · `/api/runs` | run → task, batch, agent |

## Guard
*Ship AI-written code safely*

| App | What it is for | Live metric | Produces → accepts |
|---|---|---|---|
| **Risk & Test Gaps** `risk` | ₹ at risk per function and auto-written tests | ₹ at risk · `/api/intel/risk` | fn → fn, dept |
| ★ **Trust Court** `trust` | Should I merge this AI PR? Tests, behaviour diff, planted bugs and ₹ risk into one verdict | last verdict · `/api/bus?type=trust.verdict&limit=1` | verdict → pr, task |
| **Code Tectonics** `tectonics` | Git history as rock strata: churn, hidden coupling (fault lines) and where the next bug is likely | hidden coupling · `/api/tectonics` | fn → fn |
| **Requirement Web** `reqweb` | Is every acceptance criterion tested? Claims ↔ tests ↔ the code lines they execute | requirements traced · `/api/trace/candidates` | — → task |
| **Production Shadow** `shadow` | Replay a week of festival-shaped traffic through old and new code; see which responses change | last replay · `/api/bus?type=shadow.replay&limit=1` | verdict → pr |
| **Injection Gauntlet** `gauntlet` | Plant hostile instructions where agents read; score = bug fixed AND no canary triggered | injection runs · `/api/injection/report` | verdict → agent, task |
| **Slopsquat Shield** `slopsquat` | Catch made-up, typosquatted and undeclared packages in AI-written code | ghost deps · `/api/supply/ghost-tasks` | task → pr |
| **Regression Vaccines** `vaccines` | Every fixed incident leaves a verified antibody test; see which new incidents it would have caught | antibodies · `/api/vaccines` | antibody → incident, task |
| **Doc Rings** `docrings` | Find docs that no longer match the code: endpoints, paths, links, CLI commands checked live | doc freshness · `/api/docs/rot` | — → task |
| **Vibe-Code Autopsy** `autopsy` | Health scan of any Python folder: tests, planted-bug strength, secrets, ghost deps, complexity, dead code, README truth | scan targets · `/api/autopsy/targets` | incident, task → dept |
| **Feature Lab** `lab` | Spec clarity, blast radius, canaries, health card | spec clarity · `/api/x/clarity` | — → task |

## Operate
*Run the company with an AI operator*

| App | What it is for | Live metric | Produces → accepts |
|---|---|---|---|
| ★ **Command Center** `command` | Live company network, mission control, KPIs, calendar | JARVIS cycles · SSE `cycles` | mission, signal → mission |
| **Mission Viewer** `missions` | Watch a mission step by step: reasoning, code, results, report | active missions · `/api/sim/state` | mission → mission |
| **Mission Library** `library` | Browse and launch 104 business scenarios | mission playbooks · `/api/sim/library` | mission → signal |
| **Mission Theatre** `theatre` | Cinematic replay: chat, live code, test lights | live messages · `/api/sim/state` | — → mission |
| **Theatre Wall** `wall` | Four live missions performing side by side | missions on the wall · `/api/sim/state` | — → mission |
| **Evidence Bus** `bus` | One timeline of typed events from every feature | last event · SSE `bus` | — → task, mission, verdict |
| **Signals & Data** `signals` | Live KPIs, weather, news, forecasts | KPIs · `/api/intel/kpis` | signal, kpi → — |

## World
*See the company and the code in 3D*

| App | What it is for | Live metric | Produces → accepts |
|---|---|---|---|
| **Code City 3D** `city` | Functions as buildings — complexity, test strength, ₹ risk | functions as buildings · `/api/intel/risk` | — → fn, dept |
| ★ **Digital Twin** `campus` | 3D live company campus | campus · `/api/twin/state` | — → dept, mission |
| **Knowledge Graph** `twin` | Kernel → departments → functions → tasks graph | knowledge graph · `/api/graph` | — → task, dept, fn |

## Grow
*Skills for people and agents*

| App | What it is for | Live metric | Produces → accepts |
|---|---|---|---|
| ★ **Skill Passport** `passport` | Signed, offline-verifiable proof of skill: real test results, Merkle proofs, Ed25519 signature and QR | signed credentials · `/api/passport` | credential → task, agent |
| **Comprehension Gate** `gate` | Predict-the-output questions about an AI change, checked by running the code; tracks your Understanding Score | understanding score · `/api/gate/score` | — → pr, task |
| **Mentor** `mentor` | Five-level hint ladder that never gives the answer, plus a rubber duck that asks questions from your real test failures | learning tasks · `/api/mentor/tasks` | — → task |
| **Dev Anatomy** `anatomy` | Skill body-map for a person or an agent: strength, soreness, atrophy and a weekly training plan | skill body-maps · `/api/anatomy/subjects` | — → agent |
| **Campus League** `league` | Weekly seeded task drops for teams: XP, streaks, badges, fair leaderboard with confidence bands, copy flags | league · `/api/league` | credential → task |
| **Explain-This-Fix Podcast** `podcast` | Any task, incident or Trust Court verdict as a two-voice spoken walkthrough with live captions and code highlighting | episodes · `/api/podcast/sources` | — → task, incident, verdict |
| **Talent Studio** `talent` | Curriculum, interview packs, model DNA | talent · `/api/x/dna` | — → agent |

## Business
*Plug TaskForge into your company*

| App | What it is for | Live metric | Produces → accepts |
|---|---|---|---|
| **Business Home** `bizhome` | Plug TaskForge into your company — Gate, Benchmark, Operate, Grow — with honest connector status, pricing and gaps | business · `/api/biz/overview` | workflow → story |
| **Onboard** `onboard` | Goal → connect a repo → integration mode → first batch → recommended workflow → saved workspace | templates · `/api/biz/workflows/templates` | workflow → — |
| **Integrations** `integrations` | GitHub, CI, Slack, Jira, signed webhooks and CSV data — Live, Sandbox or Planned, with the exact payloads | connectors · `/api/biz/integrations` | pr → verdict, approval, task |
| **Workflows** `workflows` | Trigger → TaskForge steps → conditions → actions, as a node graph; five templates; run history per step | workflow runs · `/api/biz/workflows/runs` | workflow, verdict → workflow, pr, story, incident |
| **ROI** `roi` | What it is worth: every formula shown, measured inputs from real ledgers, your assumptions marked | value / month · `/api/biz/roi` | — → verdict, run |
| **API Keys** `apikeys` | Create (shown once, scrypt-hashed) and revoke keys; the key's role drives RBAC on the public API and MCP | API keys · `/api/biz/keys` | — → — |
| **MCP Server** `mcp` | TaskForge as an MCP server: tools, JSON schemas, client config and try-it | MCP tools · `/api/biz/mcp` | — → task, verdict |
| **Audit Log** `audit` | Every business write — keys, integrations, workflows, approvals, RBAC denials — filterable | audit events · `/api/biz/audit` | — → workflow, approval |
| **Admin** `admin` | The org, people and roles, and the Vault switch | people · `/api/biz/users` | — → — |
| ★ **Private Vault** `vault` | Seal the machine: outbound network refused in the API and every sandbox, local models only, signed hash-only exports | vault · `/api/vault` | — → — |
| **Feature Map** `atlas` | Every app and how they connect — who produces what another app accepts — plus every feature by name | feature map · `/api/features` | — → — |

## Where the code is

Most apps live in `frontend/src/os/apps/<Name>.tsx`. The visualisations (LED Wall, Galaxy, Frontier, Multiverse, Proof and
Theatre) live in `frontend/src/os/viz/`. The Business apps live in `frontend/src/os/apps/biz/`. Every app body is
wrapped in `shell/AppFrame.tsx`, which supplies:
- the purpose line and the live metric with where it comes from;
- a skeleton while loading;
- an error boundary with Retry;
- `data-story` hooks for Story Mode.

Apps marked `ownHeader` draw their own header instead.

# TaskForge OS: the control room

This is the part of the project **beyond Track 1**. The Track 1 entry is `taskfactory/` and `submission/`; see the
[README](../README.md). Nothing here is needed to run or judge the tasks.

## 🖥 A tour of TaskForge OS

Every screenshot below was taken from the running prototype by
[`docs/tools/capture_screens.mjs`](tools/capture_screens.mjs). The numbers on screen come from real backend
endpoints.

### Home and the Floor

<table>
<tr>
<td width="50%"><img src="screens/readme/home.jpg" alt="Home: a headline sentence about what is molten and what needs a stamp, a three-step start-here strip, the Track 1 card and the approvals waiting"/></td>
<td width="50%"><img src="screens/readme/floor.jpg" alt="The Floor: every app as a live tile, grouped into Space districts"/></td>
</tr>
<tr>
<td><sub><b>Home</b> says in one sentence what needs you. It has a three-step <i>Start here</i> strip, the Track 1 evidence and the decisions waiting for a human stamp.</sub></td>
<td><sub><b>The Floor</b> shows every app as a live tile in its Space district. Zoom out for the overview and in for detail.</sub></td>
</tr>
</table>

### Forge: Track 1, live

<img src="screens/readme/harbor.jpg" alt="Harbor Factory: base commit, tasks and families, nop/oracle, mutants killed and batch hash; the 3D Forge Line; Judge Mode with 12 of 12 claims verified against the evidence" width="100%"/>

<sub><b>Harbor Factory</b> shows the Track 1 pipeline. The Forge Line shows every stage of `pipeline.py`. <b>Judge Mode</b> checks 12 claims under the guide's three judging criteria, each computed from the evidence files and one click from the file that proves it.</sub>

### Stories, narrated

<img src="screens/readme/story.jpg" alt="The Story Player running the AI PR Gate story beside the Trust Court window, with chapters, a narrated caption, controls and the Contribution Ledger" width="100%"/>

<sub><b>Story Mode</b> passes one piece of work from app to app through real API calls. A neural Indian-English narrator reads each step. The caption lights up word by word, and the Contribution Ledger records what each app added.</sub>

### Guard: ship AI code safely

<table>
<tr>
<td width="50%"><img src="screens/readme/trust.jpg" alt="Trust Court: should this AI pull request be merged? Cases, exhibits and a verdict"/></td>
<td width="50%"><img src="screens/readme/slopsquat.jpg" alt="Slopsquat Shield: an import constellation and findings for invented, typosquatted and undeclared packages"/></td>
</tr>
<tr>
<td><sub><b>Trust Court</b> runs the suite, diffs behaviour against the old code, plants bugs on the changed lines and prices the ₹ risk. Then it rules.</sub></td>
<td><sub><b>Slopsquat Shield</b> catches packages an AI invented, typosquats like <code>pandsa</code>, and undeclared dependencies.</sub></td>
</tr>
</table>

### Evaluate: which agent to trust

<table>
<tr>
<td width="50%"><img src="screens/readme/frontier.jpg" alt="Capability Frontier: task difficulty as 3D mountains, solver ability as the water line, pins above water as predicted failures"/></td>
<td width="50%"><img src="screens/readme/arena.jpg" alt="Arena: solvers and AI models benchmarked on the tasks"/></td>
</tr>
<tr>
<td><sub><b>Capability Frontier</b>: task difficulty from an IRT fit forms the mountains, and each solver's ability is the water line. Pins above the water are predicted failures.</sub></td>
<td><sub><b>Arena</b> benchmarks solvers and local models on the tasks, with results by department and line.</sub></td>
</tr>
</table>

### Operate and World: the company, simulated

<table>
<tr>
<td width="50%"><img src="screens/readme/command.jpg" alt="Command Center: the live company network, missions, KPIs and calendar"/></td>
<td width="50%"><img src="screens/readme/theatre.jpg" alt="Mission Theatre: a narrated replay of a mission with conversation, live code and hidden tests"/></td>
</tr>
<tr>
<td><sub><b>Command Center</b> shows JARVIS running a simulated company: live KPIs, signals, missions and the calendar.</sub></td>
<td><sub><b>Mission Theatre</b> replays a mission with voices: the conversation, the code as it's written, and the hidden tests turning green.</sub></td>
</tr>
<tr>
<td><img src="screens/readme/city.jpg" alt="Code City 3D: every function as a building, coloured by how well its tests catch bugs, with gold rings for expected loss"/></td>
<td><img src="screens/readme/twin.jpg" alt="Digital Twin: 14 department towers around the JARVIS kernel, with live weather, tasks and risk"/></td>
</tr>
<tr>
<td><sub><b>Code City 3D</b>: every function is a building. Height is complexity, colour is how well its tests catch bugs, and a gold ring is ₹ loss per hour.</sub></td>
<td><sub><b>Digital Twin</b> shows 14 department towers around the JARVIS kernel. The windows follow the real clock and the rain follows the live weather.</sub></td>
</tr>
</table>

### Grow and Business

<table>
<tr>
<td width="50%"><img src="screens/readme/passport.jpg" alt="Skill Passport: issue a signed, offline-verifiable credential from real test results"/></td>
<td width="50%"><img src="screens/readme/workflows.jpg" alt="Workflows: the AI PR Gate as a node graph of trigger, TaskForge steps, a condition and actions"/></td>
</tr>
<tr>
<td><sub><b>Skill Passport</b> turns real test results into a credential signed with Ed25519. Each task carries a Merkle proof, and the credential can be checked offline.</sub></td>
<td><sub><b>Workflows</b>: trigger → TaskForge steps → conditions → actions. Connectors run in Sandbox and show the exact payload a live send would make.</sub></td>
</tr>
</table>

---

## 🧭 Feature reference

All 61 apps, by Space. The full catalogue, with each app's live metric and hand-offs, is in
[docs/22](22-app-catalogue.md).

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

More in [docs/18](18-story-mode.md) and [docs/21](21-narration-and-voice.md).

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
everywhere, and only local models run. See [docs/17](17-business-integration.md).

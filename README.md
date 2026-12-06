<div align="center">

<img src="docs/screens/readme/landing.jpg" alt="TaskForge landing page: 'The coding-task factory for pallets/click, with an OS for a control room', over a 3D circuit board of department chips" width="100%"/>

# ◆ TaskForge

### The Coding Task Factory, and the control room around it

**TaskForge turns a real repository into coding tasks that running code has proven. Those same tasks are then used to
judge AI agents, gate AI pull requests and prove people's skills.**

*Innodata AI Hackathon 2026 · Track 1: Coding Task Factory*

**Team Outlierz** · Swayam Panchal · Jeevesh Bodhani · Rishit Lahoti · Shreyas Kale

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

[**🌐 Live demo**](https://taskforge-os.onrender.com/) ·
[**🖥 Live server**](http://139.99.135.145/) ·
[**🔗 All links**](#-links) ·
[**⚖ Judges: start here**](#-judges-start-here) ·
[**🎬 Prototype tour**](#-the-prototype-in-pictures) ·
[Results](#-results-at-a-glance) ·
[The problem](#-the-problem) ·
[The factory](#-how-the-factory-works) ·
[Architecture](#-system-architecture) ·
[Control room](#-taskforge-os-the-control-room-beyond-track-1) ·
[Tech](#-technical-deep-dive) ·
[Run it](#-run-it) ·
[Docs](#-documentation) ·
[▶ Video](submission/TaskForge-Pitch.mp4) ·
[📄 Report](docs/report/TaskForge-Report.pdf) ·
[⚙ Technical](docs/report/TaskForge-Technical.pdf) ·
[📊 Deck](docs/TaskForge-Deck.pdf)

</div>

---

## 🔗 Links

Click a link, or scan its QR code with a phone camera. The Drive files open in Google Drive; the Render demo may take a minute to wake up.

<table>
<tr>
<td width="25%" align="center" valign="top"><a href="https://taskforge-os.onrender.com/"><img src="docs/deck/img/qr-prototype.png" alt="QR code for taskforge-os.onrender.com" width="120"/></a><br/><b><a href="https://taskforge-os.onrender.com/">🌐 Prototype (Render)</a></b><br/><sub>The light demo: 23 key apps, the Track 1 evidence and every document. It may take a minute to wake up.</sub></td>
<td width="25%" align="center" valign="top"><a href="http://139.99.135.145/"><img src="docs/deck/img/qr-server.png" alt="QR code for 139.99.135.145" width="120"/></a><br/><b><a href="http://139.99.135.145/">🖥 Prototype (live server)</a></b><br/><sub>The full TaskForge OS with all 61 apps.</sub></td>
<td width="25%" align="center" valign="top"><a href="https://github.com/SDP42/taskforge-os"><img src="docs/deck/img/qr-github.png" alt="QR code for github.com/SDP42/taskforge-os" width="120"/></a><br/><b><a href="https://github.com/SDP42/taskforge-os">💻 GitHub</a></b><br/><sub>Source code, the Track 1 submission and the evidence.</sub></td>
<td width="25%" align="center" valign="top"><a href="https://taskforge-os.onrender.com/downloads"><img src="docs/deck/img/qr-downloads.png" alt="QR code for taskforge-os.onrender.com/downloads" width="120"/></a><br/><b><a href="https://taskforge-os.onrender.com/downloads">📥 All documents</a></b><br/><sub>Report, technical document, deck, submission files and technical docs, to download.</sub></td>
</tr>
<tr>
<td width="25%" align="center" valign="top"><a href="https://drive.google.com/file/d/1hgSFFofZQzyaBdDImQuyiOCHtefaKq3T/view?usp=sharing"><img src="docs/deck/img/qr-solution.png" alt="QR code for Watch on Google Drive" width="120"/></a><br/><b><a href="https://drive.google.com/file/d/1hgSFFofZQzyaBdDImQuyiOCHtefaKq3T/view?usp=sharing">🎬 Solution video</a></b><br/><sub>The main submission video: the problem, our solution and the results.</sub></td>
<td width="25%" align="center" valign="top"><a href="https://drive.google.com/file/d/1DKmA8SIlwRGBUtBx2MAZ666Ar8f5FlAw/view?usp=sharing"><img src="docs/deck/img/qr-demo.png" alt="QR code for Watch on Google Drive" width="120"/></a><br/><b><a href="https://drive.google.com/file/d/1DKmA8SIlwRGBUtBx2MAZ666Ar8f5FlAw/view?usp=sharing">▶ Prototype demonstration</a></b><br/><sub>A walk through the working prototype.</sub></td>
<td width="25%" align="center" valign="top"><a href="https://drive.google.com/file/d/1aTB-3t7uOSnWfLendC-MqcWt1k4hZQuB/view?usp=sharing"><img src="docs/deck/img/qr-report.png" alt="QR code for Open on Google Drive" width="120"/></a><br/><b><a href="https://drive.google.com/file/d/1aTB-3t7uOSnWfLendC-MqcWt1k4hZQuB/view?usp=sharing">📄 Project report</a></b><br/><sub>The full write-up, from the problem to the evidence.</sub></td>
<td width="25%" align="center" valign="top"><a href="https://drive.google.com/file/d/1INoBRLNybAbj2gC1ZxDgVGjssCz5WMXD/view?usp=sharing"><img src="docs/deck/img/qr-technical.png" alt="QR code for Open on Google Drive" width="120"/></a><br/><b><a href="https://drive.google.com/file/d/1INoBRLNybAbj2gC1ZxDgVGjssCz5WMXD/view?usp=sharing">⚙ Technical report</a></b><br/><sub>Architecture, pipeline, verifier, tech stack and deployment.</sub></td>
</tr>
</table>

| Link | Address |
|---|---|
| 🌐 Prototype (Render) | [https://taskforge-os.onrender.com/](https://taskforge-os.onrender.com/) |
| 🖥 Prototype (live server) | [http://139.99.135.145/](http://139.99.135.145/) |
| 💻 GitHub | [https://github.com/SDP42/taskforge-os](https://github.com/SDP42/taskforge-os) |
| 📥 All documents | [https://taskforge-os.onrender.com/downloads](https://taskforge-os.onrender.com/downloads) |
| 🎬 Solution video | [Watch on Google Drive](https://drive.google.com/file/d/1hgSFFofZQzyaBdDImQuyiOCHtefaKq3T/view?usp=sharing) |
| ▶ Prototype demonstration | [Watch on Google Drive](https://drive.google.com/file/d/1DKmA8SIlwRGBUtBx2MAZ666Ar8f5FlAw/view?usp=sharing) |
| 📄 Project report | [Open on Google Drive](https://drive.google.com/file/d/1aTB-3t7uOSnWfLendC-MqcWt1k4hZQuB/view?usp=sharing) |
| ⚙ Technical report | [Open on Google Drive](https://drive.google.com/file/d/1INoBRLNybAbj2gC1ZxDgVGjssCz5WMXD/view?usp=sharing) |

---

## ✦ At a glance

| | |
|---|---|
| **Input** | [pallets/click](https://github.com/pallets/click) at release **8.5.1**, commit `cf19179e8e2fd54c601378cec9e0d21bb12b6fb1`. All 2,434 existing tests pass there (Linux judge container). |
| **Output** | Harbor 0.25 **feature-development** task packages. Each holds an instruction, a hidden test suite, a reference patch and a Dockerfile pinned to the commit. |
| **Proof** | Every shipped task scores **nop 0.0 / oracle 1.0** in Docker. **109 of 109** planted mutants are caught. **13 of 13** failure cases are handled correctly. Two clean runs give an **identical batch hash**. |
| **Rule** | Nothing is hand-fixed. A candidate passes every gate or it is rejected. That includes tasks a model proposes. |
| **Beyond Track 1** | **TaskForge OS** is a browser operating system with **61 apps in 8 Spaces**. It runs the factory, shows every piece of evidence, and puts verified tasks to work: agents, pull requests, incidents, skills and company tools. Narrated stories walk through each part. |

> `taskfactory/` and `submission/` are the Track 1 entry. `backend/` and `frontend/` are the control room. The tasks
> don't need the control room, and neither do the judges.

---

## 📊 Results at a glance

<table>
<tr>
<td width="50%"><img src="docs/screens/readme/p-wall.jpg" alt="Result tiles: 11 tasks in 10 families, 22/22 pass in Harbor, 109/109 planted bugs caught, 22/22 variants valid, 13/13 gate cases, same hash b8630939 twice" width="100%"/></td>
<td width="50%"><img src="docs/screens/readme/p-hard.jpg" alt="One-shot answers graded by the shipped verifier: Nemotron 3.5 Super 5/11, Nemotron 3 Ultra 4/11, qwen2.5-coder 1.5B 0/11; 5 answers passed every hidden test but broke click" width="100%"/></td>
</tr>
</table>

| Check | Result | What it proves |
|---|---|---|
| Tasks shipped | **11** in **10** families | Each one changes a different part of click |
| Harbor matrix (tasks + variants) | **22/22**: nop **0.0**, oracle **1.0** | Doing nothing fails; the reference passes, in Docker |
| Hidden feature tests | **155**, all fail-to-pass | Every test fails before the change and passes after it |
| Existing click tests per task | **2,434** pass-to-pass | A task can't be "solved" by breaking click |
| Mutation testing | **109/109** caught (+ **95/95** in variants) | The hidden tests catch wrong code, not just missing code |
| Gate self-test | **13/13** | 5 bad candidates rejected; 8 simulated agents, 3 of them cheating, get the right reward |
| Variant sweep | **22/22** valid, **22** pairs distinct | Variants differ in behaviour, not wording |
| Repeatability | same batch hash on **2** clean runs | Same commit + seed ⇒ byte-identical packages |
| Full build time | **259 s** for 11 tasks | Runs on a laptop; only Docker on the host |

**How hard are the tasks?** One-shot answers, graded by the shipped verifier:

| Agent | Where it ran | Solved | Mean reward |
|---|---|---:|---:|
| Nemotron 3.5 Super | OpenRouter free tier | **5/11** | 0.527 |
| Nemotron 3 Ultra | OpenRouter free tier | **4/11** | 0.464 |
| qwen2.5-coder 1.5B | Ollama, local CPU (terminus-2 in Harbor) | **0/11** | 0.0 |

Five answers passed every hidden feature test but broke an existing click test. They scored **0**, and the verifier
caught all five. The tasks are solvable, but not trivial. Raw runs: [`submission/evidence/agent-eval/`](submission/evidence/agent-eval/).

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
| **Watch / read** | [▶ 4:24 pitch video](submission/TaskForge-Pitch.mp4) · [📄 project report](docs/report/TaskForge-Report.pdf) · [⚙ technical architecture](docs/report/TaskForge-Technical.pdf) · [📊 slide deck](docs/TaskForge-Deck.pdf) ([pptx](docs/TaskForge-Deck.pptx)) |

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
| **Live prototype** | Light demo on Render: [taskforge-os.onrender.com](https://taskforge-os.onrender.com/) · full OS on our server: [139.99.135.145](http://139.99.135.145/) · documents: [/downloads](https://taskforge-os.onrender.com/downloads) |
| **Videos and reports (Google Drive)** | [Solution video](https://drive.google.com/file/d/1hgSFFofZQzyaBdDImQuyiOCHtefaKq3T/view?usp=sharing) · [Prototype demonstration](https://drive.google.com/file/d/1DKmA8SIlwRGBUtBx2MAZ666Ar8f5FlAw/view?usp=sharing) · [Project report](https://drive.google.com/file/d/1aTB-3t7uOSnWfLendC-MqcWt1k4hZQuB/view?usp=sharing) · [Technical report](https://drive.google.com/file/d/1INoBRLNybAbj2gC1ZxDgVGjssCz5WMXD/view?usp=sharing) |
| **Runnable source code + setup** | [`taskfactory/`](taskfactory/) · [`submission/README.md`](submission/README.md) · [`taskfactory/judge.sh`](taskfactory/judge.sh) (needs only Docker) |
| **Sample outputs, tagged to the starting commit** | [`submission/tasks/`](submission/tasks/): 11 tasks in 10 families, with `base_commit` in each `task.toml`. [`submission/variants/`](submission/variants/): the other variant of each of the 11 blueprints. Catalogue: [`submission/TASKS.md`](submission/TASKS.md) |
| **Validation evidence** | [`submission/EVIDENCE.md`](submission/EVIDENCE.md): Harbor matrix, mutation testing, failure cases, variant sweep, repeatability, agent evaluation. Raw logs: [`submission/evidence/`](submission/evidence/) |
| **Technical explanation** | [`docs/13-technical-explanation.md`](docs/13-technical-explanation.md): design, assumptions, reused components, models and tools, variation strategy, manual fixes, limitations |
| **Pitch video (4:24)** | [`submission/TaskForge-Pitch.mp4`](submission/TaskForge-Pitch.mp4): the problem and the brief, then 2:27 of the live prototype with the results explained on screen, how a company plugs in, and scale. Script: [`docs/video/pitch-script.md`](docs/video/pitch-script.md) · chapters: [`docs/video/pitch4/chapters.txt`](docs/video/pitch4/chapters.txt) |
| **Project report (PDF)** | [`docs/report/TaskForge-Report.pdf`](docs/report/TaskForge-Report.pdf): the whole project, from the problem to the evidence, the control room and the architecture |
| **Idea submission (Innodata template)** | [`docs/TaskForge-Idea-Submission.pdf`](docs/TaskForge-Idea-Submission.pdf) ([pptx](docs/TaskForge-Idea-Submission.pptx)): the official 11-slide template, filled in: idea, opportunity, features, process flow, real screens, architecture, technologies, cost and the hackathon requirements with links and QR codes |
| **Slide deck** | [`docs/TaskForge-Deck.pdf`](docs/TaskForge-Deck.pdf) ([pptx](docs/TaskForge-Deck.pptx)): 10 slides covering the problem, existing solutions, our approach, architecture, a prototype walkthrough, features and feasibility |
| **Technical architecture (PDF)** | [`docs/report/TaskForge-Technical.pdf`](docs/report/TaskForge-Technical.pdf): pipeline, verifier, evidence, Code Blue, Radar, Relay, backend, front end and decisions |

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

## 🎬 The prototype in pictures

Every screen below is the real prototype running on a laptop. The numbers come from live endpoints that read
`submission/evidence/`. Nothing is mocked. The [4:24 pitch video](submission/TaskForge-Pitch.mp4) walks through the
same screens with narration.

### Track 1, live in the OS

<table>
<tr>
<td width="50%" valign="top"><img src="docs/screens/readme/home.jpg" alt="1 · Home: The OS opens on what needs a human: the Track 1 card, approvals waiting and a start-here strip." width="100%"/><br/><b>1 · Home</b><br/><sub>The OS opens on what needs a human: the Track 1 card, approvals waiting and a start-here strip.</sub></td>
<td width="50%" valign="top"><img src="docs/screens/readme/harbor.jpg" alt="2 · Harbor Factory: The Track 1 control panel: 11 tasks from click 8.5.1, the ten-stage forge line and Judge Mode." width="100%"/><br/><b>2 · Harbor Factory</b><br/><sub>The Track 1 control panel: 11 tasks from click 8.5.1, the ten-stage forge line and Judge Mode.</sub></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/screens/readme/p-gates.jpg" alt="3 · Five gates: Fail on base, pass with the reference, 2,434 old tests still pass, 109/109 planted bugs caught, same hash twice." width="100%"/><br/><b>3 · Five gates</b><br/><sub>Fail on base, pass with the reference, 2,434 old tests still pass, 109/109 planted bugs caught, same hash twice.</sub></td>
<td width="50%" valign="top"><img src="docs/screens/readme/p-matrix.jpg" alt="4 · Validation matrix: Every package graded in Harbor: nop 0.0, oracle 1.0, with tests and mutants per task." width="100%"/><br/><b>4 · Validation matrix</b><br/><sub>Every package graded in Harbor: nop 0.0, oracle 1.0, with tests and mutants per task.</sub></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/screens/readme/p-package.jpg" alt="5 · Package viewer: What the agent sees (the instruction), next to the hidden tests and the reference patch." width="100%"/><br/><b>5 · Package viewer</b><br/><sub>What the agent sees (the instruction), next to the hidden tests and the reference patch.</sub></td>
<td width="50%" valign="top"><img src="docs/screens/readme/p-hard.jpg" alt="6 · Real agents on the tasks: One-shot answers graded by the shipped verifier. Best free model 5/11; five “perfect” answers caught." width="100%"/><br/><b>6 · Real agents on the tasks</b><br/><sub>One-shot answers graded by the shipped verifier. Best free model 5/11; five “perfect” answers caught.</sub></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/screens/readme/p-judge.jpg" alt="7 · Judge Mode: ./judge.sh replays the evidence: 22/22 packages, nop 0.0, oracle 1.0, batch b8630939." width="100%"/><br/><b>7 · Judge Mode</b><br/><sub>./judge.sh replays the evidence: 22/22 packages, nop 0.0, oracle 1.0, batch b8630939.</sub></td>
<td width="50%" valign="top"><img src="docs/screens/readme/p-codeblue.jpg" alt="8 · Code Blue: An agent crashed into existing tests: SOS, hunk-by-hunk triage, salvage and a handover brief. 18/21 rescued." width="100%"/><br/><b>8 · Code Blue</b><br/><sub>An agent crashed into existing tests: SOS, hunk-by-hunk triage, salvage and a handover brief. 18/21 rescued.</sub></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/screens/readme/p-radar.jpg" alt="9 · Novelty Radar: Every shipped task re-checked against newer upstream code, with storm drills. 11/11 still new." width="100%"/><br/><b>9 · Novelty Radar</b><br/><sub>Every shipped task re-checked against newer upstream code, with storm drills. 11/11 still new.</sub></td>
<td width="50%" valign="top"><img src="docs/screens/readme/p-relay.jpg" alt="10 · Relay Tasks: A stalled run's unfinished work becomes the baton of a new leg-2 task. 10/10 valid." width="100%"/><br/><b>10 · Relay Tasks</b><br/><sub>A stalled run's unfinished work becomes the baton of a new leg-2 task. 10/10 valid.</sub></td>
</tr>
</table>

### Beyond Track 1: putting verified tasks to work

<table>
<tr>
<td width="50%" valign="top"><img src="docs/screens/readme/trust.jpg" alt="Trust Court: Should this AI pull request be merged? Tests, behaviour diff, planted bugs and ₹ risk in one verdict." width="100%"/><br/><b>Trust Court</b><br/><sub>Should this AI pull request be merged? Tests, behaviour diff, planted bugs and ₹ risk in one verdict.</sub></td>
<td width="50%" valign="top"><img src="docs/screens/readme/slopsquat.jpg" alt="Slopsquat Shield: Catches made-up, typosquatted and undeclared packages in AI-written code." width="100%"/><br/><b>Slopsquat Shield</b><br/><sub>Catches made-up, typosquatted and undeclared packages in AI-written code.</sub></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/screens/readme/arena.jpg" alt="Arena: Benchmark solvers and AI models on the verified tasks." width="100%"/><br/><b>Arena</b><br/><sub>Benchmark solvers and AI models on the verified tasks.</sub></td>
<td width="50%" valign="top"><img src="docs/screens/readme/frontier.jpg" alt="Capability Frontier: Task difficulty as mountains, model ability as a rising tide." width="100%"/><br/><b>Capability Frontier</b><br/><sub>Task difficulty as mountains, model ability as a rising tide.</sub></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/screens/readme/passport.jpg" alt="Skill Passport: Signed, offline-checkable proof of skill: real test results, Merkle proofs, Ed25519 and a QR code." width="100%"/><br/><b>Skill Passport</b><br/><sub>Signed, offline-checkable proof of skill: real test results, Merkle proofs, Ed25519 and a QR code.</sub></td>
<td width="50%" valign="top"><img src="docs/screens/readme/city.jpg" alt="Code City 3D: Functions as buildings, sized and lit by complexity, test strength and ₹ risk." width="100%"/><br/><b>Code City 3D</b><br/><sub>Functions as buildings, sized and lit by complexity, test strength and ₹ risk.</sub></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/screens/readme/story.jpg" alt="Story Mode: One piece of work passed from app to app, with real backend calls, human decisions and narration." width="100%"/><br/><b>Story Mode</b><br/><sub>One piece of work passed from app to app, with real backend calls, human decisions and narration.</sub></td>
<td width="50%" valign="top"><img src="docs/screens/readme/command.jpg" alt="Command Center: The simulated company, live: network, mission control, KPIs and calendar." width="100%"/><br/><b>Command Center</b><br/><sub>The simulated company, live: network, mission control, KPIs and calendar.</sub></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/screens/readme/workflows.jpg" alt="Workflows: Trigger → TaskForge steps → conditions → actions, as a node graph with run history." width="100%"/><br/><b>Workflows</b><br/><sub>Trigger → TaskForge steps → conditions → actions, as a node graph with run history.</sub></td>
<td width="50%" valign="top"><img src="docs/screens/readme/p-vault.jpg" alt="Private Vault: Seal the machine: outbound network refused in the API and every sandbox; local models only." width="100%"/><br/><b>Private Vault</b><br/><sub>Seal the machine: outbound network refused in the API and every sandbox; local models only.</sub></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/screens/readme/twin.jpg" alt="Knowledge graph in 3D: Kernel → departments → functions → tasks, as a 3D campus." width="100%"/><br/><b>Knowledge graph in 3D</b><br/><sub>Kernel → departments → functions → tasks, as a 3D campus.</sub></td>
<td width="50%" valign="top"><img src="docs/screens/readme/floor.jpg" alt="The Floor: All 61 apps, grouped into 8 Spaces." width="100%"/><br/><b>The Floor</b><br/><sub>All 61 apps, grouped into 8 Spaces.</sub></td>
</tr>
</table>

GitHub, CI, Slack and Jira connectors run in **Sandbox** until a company adds its own keys. The 14 department
codebases are synthetic demo data, not Track 1 tasks.

---

## ◉ The problem

<img src="docs/assets/one-task-four-uses.svg" alt="Four problems on the left (benchmarks leak, weak tests, AI pull requests pile up, skills are claimed not shown) feed into one verified task in the centre, which is then used to evaluate agents, guard AI code, prove skill and plug into company tools" width="100%"/>

<img src="docs/screens/readme/p-doubt.jpg" alt="Three reasons scores cannot be trusted: benchmarks are memorised, generated tests never fail, and two runs give different tasks" width="100%"/>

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

<img src="docs/screens/readme/p-factory.jpg" alt="The pipeline: pallets/click 8.5.1 → blueprint → reference patch → hidden tests → 5 gates → Harbor task" width="100%"/>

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

## 🖥 TaskForge OS: the control room (beyond Track 1)

<img src="docs/screens/readme/home.jpg" alt="TaskForge OS Home: a headline sentence about what needs a human, a start-here strip, the Track 1 card and approvals waiting" width="100%"/>

A browser operating system with **61 apps in 8 Spaces** around the factory. It shows every piece of Track 1 evidence
live (Harbor Factory, **Code Blue**, **Novelty Radar**, **Relay Tasks**) and puts verified tasks to work: agent
evaluation, AI pull-request gates, skills, and company tools. Narrated stories walk through it. Every number on screen
comes from a real endpoint. **The judges don't need any of it to run the tasks.**

The full tour, every app by Space, Story Mode and the Business Space: [docs/25 · TaskForge OS](docs/25-taskforge-os.md).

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
<summary><b>The factory on the host (no OS needed)</b></summary>

Needs Python ≥ 3.11, git, [uv](https://github.com/astral-sh/uv) and, for the Docker stage, Harbor 0.25.x.

```bash
python -m taskfactory run --no-harbor     # ~3 min: generate, validate, package
python -m taskfactory run                 # ~20 min: adds the Harbor nop/oracle matrix in Docker
```

</details>

<details>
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
| Read the whole project in one designed document | [Project report (PDF)](docs/report/TaskForge-Report.pdf) · [Technical architecture (PDF)](docs/report/TaskForge-Technical.pdf) |
| Watch it or present it | [Pitch video, 4:24](submission/TaskForge-Pitch.mp4) · [Slide deck (PDF)](docs/TaskForge-Deck.pdf) |
| Understand the Track 1 design and its limits | [13 · Technical explanation](docs/13-technical-explanation.md) |
| See how the whole system fits together | [03 · Architecture](docs/03-architecture.md) |
| Find an app and what it does | [22 · App catalogue](docs/22-app-catalogue.md) |
| Call the backend | [23 · API reference](docs/23-api-reference.md) |
| Set up, test and contribute | [24 · Developer guide](docs/24-developer-guide.md) · [CONTRIBUTING](CONTRIBUTING.md) · [AGENTS.md](AGENTS.md) |
| Tour the control room | [25 · TaskForge OS](docs/25-taskforge-os.md): every app by Space, Story Mode, Business Space |
| Write or play a story | [18 · Story Mode](docs/18-story-mode.md) |
| Change the narration | [21 · Narration and voice](docs/21-narration-and-voice.md) |
| Connect TaskForge to a company | [17 · Business integration](docs/17-business-integration.md) |
| See what is not finished | [19 · Remaining work](docs/19-remaining-work.md) |
| Know why something was decided | [06 · Decision log](docs/06-decision-log.md) |

---

## 🧱 Status

| | |
|---|---|
| ✅ **Done** | Track 1 factory and evidence · 11 blueprints · the proposal stage · 61 apps · Story Mode · narration · Business Space · pitch video · report and technical PDFs |
| 🟡 **Next** | A second repository through the same gates · multi-turn agent runs on paid tiers |
| 🧑 **Needs a person** | Trying Live connectors with real credentials · timing Judge Mode with a first-time viewer |

The full list is in [docs/19](docs/19-remaining-work.md).

---

## 👥 Team Outlierz

| Member |
|---|
| **Swayam Panchal** |
| **Jeevesh Bodhani** |
| **Rishit Lahoti** |
| **Shreyas Kale** |

---

<div align="center">
<sub>Built for the Innodata AI Hackathon 2026 by Team Outlierz.<br/>
Task source: <a href="https://github.com/pallets/click">pallets/click</a> (BSD-3-Clause). Narration: Microsoft en-IN neural
voices via <a href="https://github.com/rany2/edge-tts">edge-tts</a>. Fonts: Instrument Serif and Geist (OFL).</sub>
</div>

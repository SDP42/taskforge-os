# Remaining work (as of 4 Dec 2026)

One list of everything not finished, from both plans:
- **Frontend + product plan:** v2 master prompt, [`docs/16`](16-master-prompt-v2.md) (and v1, [`docs/14`](14-frontend-master-prompt.md)).
- **Backend features plan:** master prompt N01–N31, notes in [`docs/12`](12-beyond-the-factory.md).

What *is* done is in [`frontend/README.md`](../frontend/README.md#status-3-dec-2026), [`docs/17`](17-business-integration.md) and [`docs/18`](18-story-mode.md).

How to read the tables:
- **Status** is one of: not started · partial (what exists is said) · needs a person.
- **Heavy** means it needs the backend + a browser running. On this laptop, run heavy items one at a time, niced, and stop the servers after each.

---

## 0 · Most important: regenerate `submission/` with the new blueprints

**Done, 5 Dec 2026** (on macOS with Colima, in the Linux judge container): steps 1–4 below. `submission/` now holds
9 tasks in 8 families and 9 variants, batch `f929a37a…` (identical on two clean runs). Harbor nop 0.0 / oracle 1.0 on
all 18 packages, 100/100 mutants caught, 18/18 sweep variants valid, 13/13 gate cases. Step 5 (model proposals) is
still optional and not run. The notes below are kept for the record.

`taskfactory/blueprints.py` has **9 blueprints** (D36), but `submission/` still holds the **6-task batch** (5 families,
4 variants, batch hash `61330c55…`). It is internally consistent and fully validated, but it predates the 3 new
families, the ruff-clean references (D37), and the renamed seed-42 picks `click-option-conflicts-env` and
`click-prompt-max-attempts-confirm` (D43). The README and `submission/README.md` describe what is actually on disk.

**Host dry run, 4 Dec 2026.** Run on Windows with no Docker (`PYTHONUTF8=1 python -m taskfactory run --no-harbor --out <scratch>`).
All 9 blueprints passed:
- derive passed on every task (the hidden tests fail before the fix, pass after, and the 2,356 baseline tests stay green);
- 100/100 mutants killed;
- pre-flight nop 0.0 / oracle 1.0 on every task.

The host batch hash (`798c3dc3…`) is not the one to ship: packages must be built in the Linux judge container, as
before. Docker and WSL are not installed on this laptop yet.

| Step | Command | Needs |
|---|---|---|
| 1 | `taskfactory/judge.sh run` | Docker (WSL + Docker Desktop on this laptop), about 20 min |
| 2 | `taskfactory/judge.sh sweep`, then `gates`, then `repeat` | Docker, about 25 min |
| 3 | `taskfactory/judge.sh report` | Writes `EVIDENCE.md`, `TASKS.md` and `SCORECARD.md` |
| 4 | Update the counts in `README.md`, `submission/README.md` and the badges | — |
| 5 | Optional: `python -m taskfactory propose --model ollama/qwen2.5-coder:7b --n 10`, then `report` | A local Ollama model; fills `submission/proposed/` |

Harbor Factory and Judge Mode in the OS read the evidence files, so they update by themselves.

---

## A · v2 master prompt (docs/16)

### Phase B — shell
| # | Item | Status | Notes |
|---|---|---|---|
| B1 | Perf re-measure against the budgets (≥ 58 fps idle with 4 windows + Floor, no long tasks dragging at 6× CPU, first-paint JS ≤ 300 KB) | not started · heavy | Last run was invalid (backend was busy). `nice -n 15 node scripts/perf.mjs phase-B` on `vite preview`. |
| B2 | Window tabs (§5.4) | **done** | Drop a title bar onto another window, or ⋯ → Add as a tab. The tab strip has move-to-own-window. A group moves, snaps and maximises together and is saved in Workspaces. Store tests in `kernel/__tests__/windows.test.ts`. |
| B3 | Stage view (§5.4) | **done** | ⌥S, the Anvil bar's Stage button or ⌘K. The focused window goes centre stage (scaled to fit, still usable); the others become clickable thumbnails. Transforms only. |
| B4 | Floor readability at 1440×900 | partial | Tiles narrowed to 150×110 (Phase C). Not re-measured after that. |

### Phase C — app redesign
| # | Item | Status | Notes |
|---|---|---|---|
| C1 | 3D Forge Line | **done** | `three/ForgeLine3D.tsx`: a conveyor through the 12 pipeline stages; crates ride to the live stage while a job runs, rejected ones crack and drop. Renders on demand at ≤ 30 fps (20 in Eco), only while a job runs and the window is focused. Eco and the Performance tier start on the 2D rail (a "View in 3D" button switches); the rail stays as labels and for screen readers. |
| C2 | Galaxy / Frontier / Campus material restyle | not started | They get Foundry colours through the token mapping only. |
| C3 | Judge Mode explains Track 1 in < 90 s to a new person | needs a person | 12/12 claims verified automatically; the timing needs a first-time viewer with a stopwatch. |

### Phase D — Story Mode
| # | Item | Status | Notes |
|---|---|---|---|
| D1 | Story Author (§7.7, stretch) | partial | Author tab + `POST/DELETE /api/story/library` are done. Limits, some deliberate: one chapter; GET-only calls (by design, for safety); no decisions in authored stories. |

### Phase E — Business Integration
| # | Item | Status | Notes |
|---|---|---|---|
| E1 | Live connector tests | **done** | `tests/test_connectors_live.py`: GitHub / Slack / Teams / Jira live paths against mocked provider APIs, signed webhooks to a real local receiver with retries. |
| E2 | Jira live send | **done** | Basic auth, ADF description, site-slug guard, Vault refusal; `POST /api/biz/jira/issue {"send": true}`. |
| E3 | Try Live with real credentials | needs a person | Needs the user's own GitHub token / App, Slack bot token, Teams incoming-webhook URL, Jira token. Vault must be open. Secrets are entered write-only in Integrations. |
| E4 | Data connectors (Shopify, Zoho Books, Freshdesk, GA4) | Planned by design | Cards only. CSV upload is the real path today (docs/16 §8.3 lists them as Planned). |

### Phase F — polish and demo
| # | Item | Status | Notes |
|---|---|---|---|
| F1 | axe re-run after the fixes | partial · heavy | First run found 7 serious issues. Fixes are committed (b31b23f) but not re-verified. `node frontend/scripts/axe.mjs` needs backend + `vite preview` on :4173. |
| F2 | Lighthouse ≥ 85 on `/os` (desktop, prod build) | not started · heavy | Skipped at the user's request (perf checks hang the laptop). |
| F3 | Re-record the walkthrough video via Director replay | not started · heavy | Director now runs the `director-hero` story in replay (deterministic). `docs/video/record.mjs` still needs switching to `data-story` selectors and `?director=hero`. |
| F4 | Screenshots for Phases D, E, F in `docs/screens/` (both skins) | not started · heavy | — |
| F5 | Root README "Design, Stories & Business" section | **done** | README now opens with the Track 1 deliverables; the OS is the control room. |
| F6 | Per-phase report (§12) for D, E, F | partial | Commit messages + docs/06 D26–D33 cover it; no separate report file. |

### Done in the last session, for reference
- Story Mode: 6 stories + Director story, Player, baton flight, Author.
- Business backend: `/api/biz`, public API v1, MCP server, Teams.
- Business Space: 9 apps.
- Landing in the Foundry skin, sound cues, the accessibility fixes.

---

## B · Backend master prompt (N01–N31) — honest gaps

Every N-feature is built, tested and in the OS. These are the limits written down while building (docs/12), still open:

| # | Feature | Not built yet |
|---|---|---|
| G1 | Local models (`app/llm.py`) | `qwen2.5-coder:1.5b` (Apache-2.0) is not pulled, so every LLM path shows "not installed" and the deterministic agents run. No real LLM results in the ledgers (N07, N12, N13). |
| G2 | N25 Skill Passport | Issuer key rotation; gyro tilt on the card. |
| G3 | N09 Swarm Arena | Per-agent git worktrees and LLM agents (today: 3 scripted coordination agents; merges and the final test run are real). |
| G4 | N07 Injection Gauntlet | The "test names" injection vector. A real LLM agent run (the `obedient` control is scripted). |
| G5 | N05 Requirement Web | Using the mutation kill-matrix signal; 3D force graph (SVG today). |
| G6 | N06 Production Shadow | Streaming over `/stream` (results are JSON, animated client-side). |
| G7 | N11 Multiverse Replay | Full sandbox tar snapshots (today: the edited file per step); 3D river view. |
| G8 | N14 merge-conflict family | "Clean merge but tests fail" and rename-vs-edit variants. |
| G9 | N15 flaky-test family | Timing / race flakiness (order and unseeded randomness are built). |
| G10 | N16 pipeline family | actionlint / hadolint / Terraform verifiers (not installed; the offline PyYAML checker is used). |
| G11 | N17 upgrade family | More downgrade kinds beyond f-strings and index loops. |
| G12 | N26 Code Tectonics | Full r3f 3D strata (SVG cross-section over a WebGL2 shader today). |
| G13 | **done** — Batch hash vs imported repos | The RAG index behind "related" requirements covers imported repos, so registering one changes the batch hash. `reproduce` works around it by running repeatability first; the index should ignore imported repos. |
| G14 | **done** (clock pinned; root cause: per-minute 0.4× incident) — Test suite | `tests/test_kernel.py::test_jarvis_scenario_creates_prescriptions` failed once in a full run and passed alone and on rerun — intermittent, not yet diagnosed. |

---

## Done on 3 Dec (second pass)
- E1, E2, F5, G13, G14 above.
- Repo consistency: `track1/` → `taskfactory/`, no Track-1-named paths (D34).
- Laptop smoothness: Eco mode, staggered Floor loads, backend thread cap, `run-light.sh` (D35).
- B2 window tabs, B3 Stage view, C1 3D Forge Line; Docker judge check after the rename (image rebuilt; nop 0.0 / oracle 1.0 on click-option-conflicts).

## Done on 3 Dec (handoff pass: Track 1 factory)
- **Three new blueprint families:**
  - `command-aliases` (command dispatch; variant: case-insensitive aliases).
  - `no-color` (environment behaviour; variant: `FORCE_COLOR`).
  - `envvar-separator` (configuration sources; variants: strip vs exact).
  - Each has 10–16 hidden tests. Each is F2P, breaks no existing tests, kills 100% of mutants and is cross-variant distinct (checked natively against click 8.5.1).
- **All 22 reference implementations pass `ruff format` and `ruff check` under click's own config.** An equivalent mutant in alias resolution was removed.
- **Proposal stage (`python -m taskfactory propose`):** a model proposes a task and the factory's gates decide.
  - Gates: schema, scope, apply, grounding, novelty, derive, quality, package and pre-flight.
  - Backends: fake, Ollama, Anthropic, OpenAI-compatible, and replay.
  - Writes `evidence/proposals.json` with the acceptance rate.
  - 30 unit tests use the fake model.
- `submission/SCORECARD.md` is now generated from the evidence by `report`.
- The sweep mutation-tests the extra variants, and a full `run` prunes stale packages.
- Renamed tasks (`click-option-conflicts` → `-env`, `click-prompt-max-attempts` → `-confirm`) are updated in the READMEs, demo.sh and the backend test.
- **Still needs Docker on this laptop (WSL + Docker Desktop):**
  - regenerate `submission/` with `judge.sh run`, `sweep`, `gates`, `repeat` and `report`;
  - agent eval with a local Ollama model.

## Done on 4 Dec (narration)
- **Neural narration across the OS** ([docs/21](21-narration-and-voice.md), D48–D50):
  - Microsoft en-IN Prabhat (narrator) and Neerja (podcast host). 180 pre-rendered lines are committed.
  - Dynamic lines are rendered on demand. The browser voice is the fallback.
  - Every story has `intro` / `say` lines.
  - The conductor holds each step until its line is nearly done, so speech is continuous. Holds are capped at 40 s.
  - Captions light up word by word.
  - An ambient bed with swells at chapter changes and endings.
  - "Still working" lines when a live step is slow.
  - The Podcast and Mission Theatre are voiced.
  - Short live-feature lines in 22 apps.
  - Control Center toggles.
  - Tests: `backend/tests/test_voice.py` and `frontend/src/voice/__tests__/narrator.test.ts`.
- **Docs refresh:**
  - A new root README, `docs/README.md` (index), `AGENTS.md` and `CONTRIBUTING.md`.
  - New docs 21 (narration), 22 (app catalogue, generated), 23 (API reference, generated) and 24 (developer guide).
  - Docs 03, 17, 18 and 19, `frontend/README.md` and `submission/README.md` brought up to date.
- **Still open for narration:**
  - Re-record the walkthrough video with the narrator (F3).
  - A local TTS model, so the voice also works fully offline for dynamic lines (today these fall back to the browser
    voice).

## Done on 5 Dec (after-shipping features)

- **Code Blue** (`python -m taskfactory codeblue`, app *Code Blue*): a crashed patch is graded (SOS); leave-one-hunk-out
  triage finds the culprit; the rest is salvaged; a handover brief goes to a second agent. Official evidence comes from
  the Linux judge container.
- **Novelty Radar** (`python -m taskfactory radar`, app *Novelty Radar*): re-checks shipped tasks against every newer
  upstream ref, with storm drills. It found that Apple git ignores `\b` in `git grep -E`; `pipeline.git_grep` uses PCRE.
- **Relay Tasks** (`python -m taskfactory relay`, app *Relay Tasks*): stalled or salvaged work becomes a leg-2 Harbor
  task. The baton is tagged in the image and collect diffs against it.
- 61 apps in 8 Spaces. Grand Tour and catalogue regenerated.

## Suggested order
0. Regenerate `submission/` (section 0). It needs Docker but matters most for judging.
1. Light, no servers:
   - E1 + E2 (mocked live tests, Jira live send)
   - F5 (README section)
   - G13, G14
2. Heavy, one at a time, servers stopped after each: F1 axe → F4 screenshots → B1 perf → F2 Lighthouse → F3 video.
3. Needs a person: C3 (Judge Mode timing), E3 (real credentials), G1 (pull the local model if wanted — ~1 GB download).

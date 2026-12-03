# TaskForge OS — Master Prompt v2 for Claude Code
<!-- doc-rings: spec -->
### New OS design ("The Foundry") · every app visible · Business Integration as a real backend + frontend product · Story Mode

> **How to run this**
> 1. Save as `docs/16-master-prompt-v2.md` in the repo root. It **replaces** `docs/14-frontend-master-prompt.md`
>    for design and adds two new systems (Business Integration, Story Mode). The performance rules from v1 still apply
>    (condensed in §3).
> 2. In Claude Code: *"Read docs/16-master-prompt-v2.md completely. Summarise your understanding in 15 bullets,
>    list the files you will create/change for Phase A, then do Phase A only and stop."*
> 3. Review → commit → *"Proceed to Phase B."* One phase at a time. Every phase ends with a working build.
>
> **Team note (3 Dec 2026):** free, open-source-licensed dependencies only (MIT / Apache-2.0 / BSD / ISC / OFL for
> fonts); record each new one with its licence in `docs/07-data-sources-and-apis.md`. Phase 0 of v1 (performance) is
> done — see `docs/15-frontend-perf-report.md`.

---

## 0 · Mission

You are the lead **product designer + frontend architect + backend engineer** for TaskForge OS (Innodata AI
Hackathon, Track 1 — Coding Task Factory; finalist presentation **20 Dec 2026**). The team ran the previous prompt;
the result works but **the OS design is not good enough**. Your job:

1. **Replace the OS design** with a new, distinctive design language and shell called **The Foundry** (§4–§6).
   It must not look like a generic neon "AI dashboard", a macOS clone, or a template.
2. **Every app must be visible.** No feature hidden behind menus. A user should see all apps on the main screen and
   understand what each one does and how it connects (§5).
3. **Business Integration becomes a first-class product feature with real backend + frontend** — connectors,
   webhooks, API keys, MCP server, workflow engine, ROI from real data, audit log, onboarding (§8).
4. **Story Mode:** pick a scenario, and the OS **plays it** — automatically switching between apps, executing real
   backend calls, passing the same piece of work ("the baton") from app to app, and showing what each app
   **contributed** to the outcome (§7).

Before each phase: read the files you'll touch, write a short plan, implement, verify (§11), report (§12).

---

## 1 · Context you must read first

* `README.md`, `submission/README.md`, `submission/TASKS.md`, `submission/EVIDENCE.md`, `docs/13-technical-explanation.md`
  — the Track 1 deliverable: `taskfactory/` turns **pallets/click 8.5.1** (`cf19179e…`) into Harbor 0.25 feature tasks
  (6 submitted + variants), F2P/P2P by execution, mutation testing, novelty vs upstream, gate self-test, nop 0.0 /
  oracle 1.0, repeatable batch hash.
* `docs/08-business-and-market.md`, `docs/12-beyond-the-factory.md` — buyers, pricing, features N01–N31.
* `frontend/src/os/Desktop.tsx` (the `APPS` registry, 47 apps), `Window.tsx`, `holo.tsx`, `styles.css`,
  `Director.tsx` + `directorScenes.ts` (existing deterministic tour — Story Mode builds on its ideas), `three/*`.
* `backend/app/api/routes.py` (151 endpoints incl. SSE `/api/stream`), `backend/app/intel/orchestra.py`
  (104 mission playbooks, `/api/sim/library`), `backend/app/intel/calendar.py` (Diwali etc.),
  `backend/app/factory/trustcourt.py` (sample AI PR `pr-bulk`: "add a 60+ unit wholesale tier"),
  `backend/app/factory/tickets.py`, `backend/app/vault.py`, `backend/app/bus.py`.
* If the repo already contains work from the v1 prompt (zustand store, registry, Spaces, Quality Governor…), **reuse
  it**; don't rebuild what works. Replace only the visual layer and the shell layout.

---

## 2 · Guardrails (non-negotiable)

1. Never modify `taskfactory/`, `submission/`, `backend/seed_codebases/`, evidence files. Batch hash must stay identical.
2. Backend: **additive only** — new packages `backend/app/business/` and `backend/app/story/`, new routers mounted in
   `main.py`. Do not change existing response shapes. Every new endpoint has pytest tests.
   `cd backend && .venv/bin/pytest -q` stays green; `./reproduce.sh --quick` still passes.
3. **Honesty:** every connector shows its true state — `Live` (real credentials configured server-side and a
   successful test call), `Sandbox` (runs against local fixtures/recorded payloads), `Planned`. Never fake "Live".
   Simulated numbers keep the `simulated` tag and provenance popover.
4. Secrets only in server env vars or the encrypted local store (§8.3); never in the browser, never in git.
5. **Private Vault respected:** when the vault is sealed, every outbound connector refuses and logs a refused attempt
   (reuse the existing egress guard). Story Mode and workflows must still run in Sandbox mode while sealed.
6. Accessibility: keyboard everything, focus rings, `prefers-reduced-motion` path for all motion/3D, contrast ≥ 4.5:1.
7. No feature removed. Director Mode keeps working (it becomes a "fixed-timing" Story, §7.8).
8. Small commits; decisions logged in `docs/06-decision-log.md`.

---

## 3 · Performance rules (condensed from v1 — must hold after the redesign)

No React state updated per animation frame (parallax/packets via refs + CSS variables or canvas) · one shared SSE
store instead of per-app polling; TanStack Query with visibility-aware refetch · window drag/resize via transform refs,
commit on pointerup · window bodies memoised per app · one shared WebGL `<Canvas>` (drei `<View>`) or
`frameloop="demand"` + pause when hidden; postprocessing only on the focused 3D view · ≤ 3 live `backdrop-filter`
surfaces · Quality Governor (High / Balanced / Performance) · Perf HUD on `Shift+P` · lazy chunks for three, r3f,
postprocessing, force-graph, motion.
**Budgets:** ≥ 58 fps idle with 4 windows + the Floor visible; no long tasks > 50 ms during drag at 6× CPU throttle;
first-paint JS ≤ 300 KB gz; Story Mode app switches ≤ 400 ms (prefetch the next scene's chunk and data while the
current scene plays).

---

## 4 · The new design language: **The Foundry**

### 4.1 Concept
TaskForge **forges** code tasks. So the OS is a **foundry**, not a spaceship: raw work goes in hot, gets shaped,
tested and **cooled into verified steel**. The metaphor gives every state a physical meaning and makes the product
instantly memorable:

| State | Material | Visual |
|---|---|---|
| Raw / incoming (repo, signal, request) | ore | matte, grainy, desaturated |
| In progress (generating, running, agent working) | **molten** | warm amber→orange glow, slow heat-shimmer edge, ember particles (High tier only) |
| Verified (tests pass, oracle 1.0, verdict merge-safe) | **tempered steel** | cool blue-white sheen, crisp hairline highlight, a single "quench" flash when it turns verified |
| Failed / rejected | **cracked** | red hairline fracture pattern, stops glowing |
| AI-generated | **etched** | fine violet engraving line on the left edge + ✦ |
| Human decision needed | **stamped** | a seal/stamp mark with amber ring, gently breathing |

This replaces the cyan/violet neon "holo" look. Holo-era components keep working; restyle them through tokens.

### 4.2 Themes
* **Foundry (dark, default):** warm graphite base (`#121110` → `#1B1917` → `#24211E` layers — never pure black, never
  navy), bone-white ink (`#EDE7DD`), molten accent (`#FF7A1A` → `#FFB547`), steel accent (`#9CC3E6` → `#DCEBF7`),
  crack red (`#E5484D`), etch violet (`#A78BFA`), stamp amber (`#F5B83D`). Accents ≤ 10 % of any screen.
* **Blueprint (light):** cyanotype paper (`#F4F1EA` paper, `#123A63` ink, linework `#2F6DB5`), molten becomes a
  red-orange pencil highlight, verified becomes ink-filled. Designed for projectors and the judges' room.
* **Boardroom (presenter):** Blueprint palette, +20 % type, no particles, high contrast, cursor spotlight. Used
  automatically by Story Mode when "Presenter" is on.
* Each **Space** has a signature alloy tint (copper, bronze, steel, brass, iron, titanium, silver, gold) used only for
  its rail plate, window top edge and tile accents — so users always know where they are.

### 4.3 Typography (self-host with `@fontsource/*` so Vault/offline works)
* Display: **Instrument Serif** (italic for hero numbers and story titles — gives it an editorial, crafted feel).
* UI: **Geist** (or Inter if unavailable) 13/14 px, tabular numerals for every metric.
* Mono: **Geist Mono / JetBrains Mono** for ids, hashes, code, commit SHAs.
* Scale: 11 · 12 · 13 · 14 · 16 · 20 · 28 · 40 · 64 · 96. Tight tracking on display, +2 % on small caps labels.
* Labels are small caps "stamped" style (`letter-spacing:.08em; text-transform:uppercase; font-size:11px`).

### 4.4 Materials, texture, depth
* Surfaces are **solid** translucent graphite with a 1 px inner top highlight and a soft long shadow — not blurry glass.
  Blur only on: top rail, bottom Anvil bar, Story HUD.
* A very subtle static **grain + blueprint grid** texture (pre-rendered PNG/SVG, not computed) on the Floor.
* Window frame = "forged plate": 1 px bevel, the Space alloy on the top edge (2 px), rivet-dot details at the title
  bar corners (tiny, 4 px, decorative, hidden on Performance tier).
* Icons: custom line set (1.5 px) + each app has a **die-cast app badge**: rounded square, alloy gradient, engraved
  glyph (SVG, generated from a single component with props — no emoji anywhere).

### 4.5 Motion language
* **Pour:** windows open by "pouring" — a molten-coloured outline draws the frame from the origin tile (FLIP from the
  tile rect, 300 ms spring), content fades in once the frame "cools" to the theme surface (120 ms).
* **Quench:** when anything becomes verified, a 400 ms cool-white sweep across it + a soft hiss sound cue (sound off
  by default).
* **Crack:** failure = a 250 ms fracture-line draw, then static.
* **Baton flight:** in Story Mode and drag-drop, the entity chip flies along a curved path between windows with a
  short ember trail (canvas overlay, one rAF loop, no React state per frame).
* Durations 120 / 240 / 480 / 900 ms; exits faster than entries; stagger 30 ms (cap 8); reduced motion → cross-fades.

### 4.6 3D in the new language (quality-aware)
* **The Crucible** (replaces the Kernel wallpaper on Home): a slowly rotating crucible/furnace core; the 14 department
  satellites are ingots around it whose temperature = live department activity (SSE `pulse`). Pending approvals →
  that ingot gets a breathing stamp ring. Instanced meshes, one bloom pass on High only, `frameloop="demand"` at 30 fps.
* **Forge Line** (Forge Space, Harbor Factory, and Story Mode Track 1 chapter): a 3D conveyor of the real Track 1
  pipeline stages named after `taskfactory/pipeline.py`: `prepare → environment → baseline → novelty → generate →
  derive (F2P/P2P) → mutants → package → preflight (nop 0.0 / oracle 1.0) → harbor_lint → harbor_run → batch hash`.
  Task packages are crates that glow molten while processing and quench to steel when they pass a gate; rejected
  ones crack and drop off. Driven by `/api/track1` and real job log lines (`derive …`, `mutate …`, `preflight …`,
  `harbor …`, `done: … batch …`). 2D stepper fallback on Performance tier.
* **Code City** restyled as a foundry yard (buildings = cast blocks; hot = churn/risk; cool = well-tested).
* Keep Campus, Galaxy, Frontier — restyle materials to the palette; pause when not visible.

---

## 5 · Shell layout: every app visible

### 5.1 The Floor (main desktop)
The desktop is **The Floor**: a **zoomable map of the whole product** that is always behind the windows. It is the
answer to "all apps must be seen".

```
┌ RAIL ─────────────────────────────────────────────────────────────────────────────────────┐
│ ◆ TaskForge   Home  Forge  Evaluate  Guard  Operate  World  Grow  Business │ ▶ Story  ⌕  ⚙  12:41 │
├───────────────────────────────────────────────────────────────────────────────────────────┤
│  FORGE (copper)              EVALUATE (steel)            GUARD (iron)                      │
│  ┌──────┐┌──────┐┌──────┐   ┌──────┐┌──────┐┌──────┐   ┌──────┐┌──────┐┌──────┐┌──────┐   │
│  │Harbor││Factory│Families│   │Arena ││EvalLab│Frontier│  │Trust ││ReqWeb││Shadow││Gauntl│   │
│  │6 ✓ 1.0│ seed42│ 8 fam  │   │3 live││IRT    │        │  │0.82  ││94%   ││2 diff││0 brch│   │
│  └──────┘└──────┘└──────┘   └──────┘└──────┘└──────┘   └──────┘└──────┘└──────┘└──────┘   │
│        ╲ flow lines (entities moving between apps, from the Evidence Bus) ╱                │
│  OPERATE (brass)             WORLD (titanium)  GROW (silver)        BUSINESS (gold)       │
│  …                            …                 …                    Onboard Integrations… │
├ ANVIL BAR ────────────────────────────────────────────────────────────────────────────────┤
│ running: [Harbor] [Trust Court]      ● 3 approvals   ⟲ last batch 61330c55   ▶ Play a story │
└───────────────────────────────────────────────────────────────────────────────────────────┘
```

* **Semantic zoom** (CSS transforms on one layer, wheel/pinch/`+`/`-`, not WebGL):
  * Zoom 1 — *Overview*: 8 Space "districts" with name, purpose line, alloy tint, health, number of apps.
  * Zoom 2 — *Default*: **every app as a live tile** (badge, name, one-line purpose, one live metric with provenance,
    status material: molten/steel/cracked/stamped, last activity time).
  * Zoom 3 — *Detail*: a tile expands into a mini-view (sparkline, last 3 events, primary action button).
* **Flow lines** between tiles show real interconnections: when the Evidence Bus reports that an entity moved (a task
  generated in Factory then benchmarked in Arena), a glowing line pulses from tile to tile. Static faint lines show
  the designed relationships (from the registry's `produces`/`accepts`). This makes "how apps connect" visible.
* Clicking a tile pours its window open. Windows float above the Floor; the Floor dims to 40 % behind focused windows.
* **Coverage rule (tested):** every app in the registry appears on the Floor, in Spotlight, in the Feature Map and in
  at least one Story. Add `frontend/src/kernel/__tests__/coverage.test.ts` (vitest) that fails if any app is missing.

### 5.2 Rail (top)
Space plates (click = fly the Floor camera to that district and filter windows to that Space); **▶ Story** button;
Spotlight `⌘K`; Control Center; tray: approvals count (stamped), Vault state, Track 1 status (steel when evidence is
green), quality tier, clock in its own component.

### 5.3 Anvil bar (bottom)
Running windows (with live material state), approvals, last batch hash chip, "Play a story", Workspaces menu.
No 47-icon dock.

### 5.4 Windows
Forged-plate frame (§4.4), breadcrumb `Space › App › Entity`, provenance ⓘ, `⋯` (copy deep link, send to Space, pin
to Floor, open in Story). Snap layouts (edges, corners, thirds, hover-green layout picker), tabs by dropping a title
bar onto another, Stage view, Workspaces save/restore, Mission Control (`F3`) showing windows grouped by Space.

### 5.5 Spotlight (`⌘K`), Inspector (`⌘I`), interconnect
* Spotlight indexes apps, Spaces, entities (tasks, Track 1 tasks, missions, depts, functions, agents, passports,
  runs, workflows, integrations, stories) and actions; `>` actions, `@` entities, `?` JARVIS, `▶` stories.
* Inspector shows the selected entity: provenance, relations, "Open in…", and **"Its story so far"** (every app that
  touched this entity, from the bus — the same Contribution Ledger used by Story Mode).
* Entity URIs `tf://task/…`, `tf://track1/…`, `tf://mission/…`, `tf://fn/<dept>/<fn>`, `tf://pr/…`,
  `tf://workflow/…`, `tf://story/…`. Every chip is draggable; drop onto any window that `accepts` the type.

### 5.6 Space → app mapping (all 47 existing + new)
| Space (alloy) | Apps (`id`) |
|---|---|
| Home (gold-leaf) | `home` (new: company state, "Needs you", Track 1 card, story shortcuts), `jarvis` |
| Forge (copper) | `harbor`, `factory`, `families`, `explorer`, `proof`, `ledwall`, `galaxy`, `monitor` |
| Evaluate (steel) | `arena`, `evallab`, `frontier`, `agenthr`, `router`, `contextlab`, `multiverse`, `swarm` |
| Guard (iron) | `trust`, `reqweb`, `shadow`, `gauntlet`, `slopsquat`, `vaccines`, `docrings`, `autopsy`, `risk`, `tectonics`, `lab` |
| Operate (brass) | `command`, `missions`, `library`, `theatre`, `wall`, `signals`, `bus` |
| World (titanium) | `campus`, `city`, `twin` |
| Grow (silver) | `passport`, `gate`, `mentor`, `anatomy`, `league`, `talent`, `podcast` |
| Business (gold) | new: `onboard`, `integrations`, `workflows`, `roi`, `apikeys`, `mcp`, `audit`, `admin`; existing: `vault`, `atlas` (→ "Feature Map") |
| Stories (cross-Space) | new: `stories` (Story Library), `storyplayer` (HUD, not a normal window) |

Registry entry shape: `{ id, title, space, purpose, badgeGlyph, size, load, liveMetric: {endpoint|sseKey, format},
produces: EntityType[], accepts: EntityType[], intents, storyCameo: {caption, action} }`.
`storyCameo` is required — it's what Story Mode uses for the Grand Tour (§7.6).

---

## 6 · Redesign every app with the Foundry kit

Build primitives once (`design/`): `Plate` (panel), `Metric` (with provenance), `MaterialBadge` (raw/molten/steel/
cracked/etched/stamped), `EntityChip`, `Stat`, `Sparkline`, `DataTable` (virtualised), `CodeView` (shiki, diff),
`Stepper/PipelineRail`, `Tabs`, `Split`, `Empty`, `Skeleton`, `ErrorPlate` (retry), `Toast`, `Tooltip`, `Kbd`,
`StampButton` (for approvals), `ContributionCard` (§7.4).

Every app gets: header (title, one-line purpose, primary action), loading skeleton, empty state, error with retry,
provenance on numbers, draggable entity chips, and a `data-story="<step-hook>"` attribute on the elements Story Mode
highlights. Priority order for redesign: Home → Harbor Factory → Trust Court → Command Center → Arena → Business apps
→ the rest.

* **Harbor Factory:** left task list (6 submitted + variants, material state), centre Forge Line + validation matrix
  (task × nop / oracle / mutation kill rate / novelty / F2P / P2P), right Package Viewer tabs (`instruction.md`,
  `feature.patch` diff, `tests/` + F2P/P2P JSON, `Dockerfile`, `task.toml` with `base_commit` highlighted).
  **Judge Mode** button → checklist mapped to the three judging criteria, each item linked to evidence (read-only
  additive endpoint `GET /api/track1/file?path=` restricted to `submission/`, with path-traversal tests).
* **Trust Court:** a case file; exhibits from Requirement Web, Production Shadow, Injection Gauntlet, Slopsquat,
  mutation results; the verdict is a forged seal "MERGE-SAFE 0.82" or a cracked seal.
* **Command Center:** company network as a foundry floor plan; packets animate on a canvas (no per-frame React state).

---

## 7 · Story Mode (new system — backend + frontend)

### 7.1 What it is
The user picks a **story** (a business scenario). The OS then **performs** it: it opens the right app, runs the real
backend call, highlights what changed, narrates it, and **hands the result (the baton) to the next app**, until
the scenario reaches its outcome. A **Contribution Ledger** builds up on the side showing what every app added.
It is the best way to show judges and businesses that 47 apps are one connected system.

Difference from Director Mode: Director plays fixed screens with timed clicks. Story Mode follows **one piece of
work through the system with real data flow**, waits for real results, can branch on decisions, and can be paused for
the user to take over and explore live.

### 7.2 Story script format (`backend/app/story/stories/*.yaml`)
```yaml
id: diwali-wholesale
title: "The Diwali Wholesale Rush"
logline: "Bulk orders spike before Diwali. Watch the company detect it, build the feature, prove it safe and ship it."
persona: ["Ops leader", "VP Engineering"]
duration_hint_s: 300
seed: 42
baton: { type: signal, label: "Bulk-order spike" }   # what travels between apps
chapters:
  - id: detect
    title: "1 · Detect"
    space: operate
    steps:
      - app: signals
        call: { method: GET, path: /api/intel/kpis }
        expect: { path: "$[?(@.metric=='orders_per_hour')]" }
        highlight: "[data-story=kpi-orders]"
        caption: "Orders per hour jumped {delta}% vs forecast — {city} weather and Diwali calendar both explain it."
        contribution: { label: "Detected the spike", value: "{delta}% above forecast" }
        baton_out: { type: signal, id: "{signal_id}" }
      - app: command
        call: { method: POST, path: /api/sim/missions, body: { template: "{playbook}" } }
        wait_for: { sse: missions, match: { id: "{mission_id}", status: [awaiting_approval, done] }, timeout_s: 40 }
        caption: "JARVIS opens a mission and pulls Sales, Finance and Engineering into it."
        contribution: { label: "Planned the response", value: "mission {mission_id}, {steps} steps" }
  - id: decide
    title: "2 · Decide"
    steps:
      - app: jarvis
        decision:                                   # branch point (HITL)
          prompt: "Approve a 60+ unit wholesale tier? ₹ at risk: {risk_inr}"
          options:
            - { label: "Approve", goto: build, call: { method: POST, path: "/api/hitl/{approval_id}", body: { decision: approve } } }
            - { label: "Reject",  goto: reject-ending }
          autoplay_choice: Approve                  # used when Story Mode runs unattended / presenter mode
  # … build (factory → arena), prove (trust → reqweb → shadow → gauntlet → slopsquat),
  #   ship (vaccines, missions report), learn (agenthr, passport), business (integrations: GitHub check + Slack)
endings:
  - id: shipped
    title: "Shipped, safely"
    summary_from: ledger
```
Rules: `{placeholders}` resolve from previous step outputs (JSONPath into responses) and story variables;
every step declares `contribution`; steps may `call`, `wait_for` (SSE/job), `decision`, `narrate`, `camera` (3D),
`layout` (snap two apps side by side for comparisons), or `baton_out`.

### 7.3 Backend: the Conductor (`backend/app/story/`)
* `GET /api/story/library` — stories with title, logline, personas, chapters, apps used, duration.
* `POST /api/story/runs` `{story_id, mode: "live"|"replay", seed?, presenter?: bool}` → `{run_id}`.
* `GET /api/story/runs/{id}/stream` (SSE) — events: `chapter_start`, `step_start {app, caption, highlight, layout}`,
  `step_result {outputs, contribution, baton}`, `decision_required {prompt, options}`, `step_error {retryable,
  fallback}`, `ending`.
* `POST /api/story/runs/{id}/control` `{action: pause|resume|next|prev|speed|choose|takeover|rejoin, value?}`.
* `GET /api/story/runs/{id}/ledger` — the Contribution Ledger (ordered list of app contributions with evidence links,
  timings, and the baton's transformations).
* `GET /api/story/runs/{id}/report.pdf` — "What happened" one-pager (reuse the existing reports/PDF code).
* **Execution:** the Conductor calls existing functions **in-process** (not HTTP to itself) through a small adapter
  table `path → function`, so it's fast and testable. Long steps (factory generate, Trust Court evaluate, Harbor) use
  the existing jobs system and stream progress.
* **Determinism & safety net:** live mode uses the story seed. Every successful live run is recorded to
  `backend/app/story/recordings/<story>.json`; **replay mode** plays the recording with identical captions and
  timings (for offline demos, sealed Vault, or when Docker/Harbor isn't available). If a live step fails, the
  Conductor emits `step_error` and falls back to the recorded output for that step, clearly marked "replayed".
* All Conductor actions emit Evidence Bus events (`story.step`, `story.decision`, `story.ending`).
* Tests: schema validation of every story file; a fast "dry run" of each story in replay mode; placeholder
  resolution; decision branching; coverage test (§7.6).

### 7.4 Frontend: the Story Player
```
┌ RAIL (dimmed) ───────────────────────────────────────────────────────────────── ● LIVE · Presenter ┐
│                                                                        ┌ CONTRIBUTION LEDGER ──┐ │
│   ┌──── Signals ─────────────┐   baton ✦━━━━━━━━━▶   ┌──── Command Center ───┐  │ ✓ Signals          │ │
│   │  orders/hr  ▲ +38%  ◉    │   (ember trail)       │ mission M-0142 molten │  │   spike +38%       │ │
│   │  [highlighted plate]     │                       │                       │  │ ◐ Command Center   │ │
│   └──────────────────────────┘                       └───────────────────────┘  │   planning…        │ │
│                                                                                 │ ○ Factory          │ │
│                                                                                 │ ○ Arena … (dimmed) │ │
├ STORY HUD ───────────────────────────────────────────────────────────────────── └────────────────────┘ │
│ The Diwali Wholesale Rush · 1 Detect ━━●━━ 2 Decide ── 3 Build ── 4 Prove ── 5 Ship ── 6 Learn ── 7 Business │
│ “JARVIS opens a mission and pulls Sales, Finance and Engineering into it.”      ⏮ ⏯ ⏭  1×  🔊  ✋ Take over │
└──────────────────────────────────────────────────────────────────────────────────────────────────────┘
```
* **Scene transitions:** the Floor camera flies to the next app's tile (Space district), the tile pours open into a
  window, the previous window shrinks to the side (or `layout: split` keeps both), the **baton chip flies** from the
  output element of the last app to the input element of the next.
* **Highlight:** a molten outline + soft spotlight on `[data-story=…]`; everything else dims to 60 %.
* **Captions** with live values filled in; **narration** via the existing podcast voices or `speechSynthesis`
  (toggle); captions always on for accessibility.
* **Contribution Ledger** (right): one `ContributionCard` per app — badge, what it added, the evidence (click →
  Inspector), time taken, material state. At the end it becomes the **Impact Summary**: before/after KPI, tasks
  generated, tests proven (fail-before/pass-after), verdict, ₹ protected, agent cost, credential issued, integration
  events sent.
* **Controls:** play/pause (Space), prev/next step (← →), speed 0.5×–2×, chapter jump, mute, **Take over** (freezes the
  story, the user explores any app; **Rejoin** resumes), choose at decision points (or auto-choose in presenter mode).
* Entry points: ▶ Story on the Rail, Story Library app, Home "Play a story" cards, Spotlight `▶`, deep link
  `/os?story=diwali-wholesale&mode=replay&presenter=1`.
* Ending screen: Impact Summary + "Replay", "Try the other branch", "Download report", "Run this as a workflow in your
  company" (→ Business Workflows with the same steps prefilled — Story → Workflow is the bridge to business).

### 7.5 Story library (ship these; each must run in live and replay mode)
1. **The Diwali Wholesale Rush** (company end-to-end, ~5 min): `signals` detect → `command`/`missions` plan →
   `jarvis` decision → `factory` generates the pricing-tier task in `sales/storefront/pricing.py` → `explorer` shows
   spec/patch/tests → `arena` agents attempt it → AI PR → `trust` verdict (sample `pr-bulk`) with exhibits from
   `reqweb`, `shadow` (festival traffic replay), `gauntlet`, `slopsquat` → `risk` ₹ at risk → ship → `vaccines`
   antibody → `agenthr` reviews the agent → `passport` credential → `integrations` posts GitHub check + Slack
   summary (Sandbox) → `bus` recap.
2. **Forging Track 1** (judge story, ~3 min): click 8.5.1 → `harbor` Forge Line (prepare … batch hash) →
   validation matrix → package viewer → mutation evidence → gate self-test failure cases → `proof` repeatability hash
   → `galaxy` diversity → Judge Mode checklist. Uses replay by default (Harbor in Docker is slow), live optional.
3. **The AI Pull Request Gate** (business story): a PR arrives via the GitHub integration webhook (fixture) →
   workflow "AI PR Gate" runs → `trust` + `slopsquat` + `gauntlet` → check run posted → reviewer opens Inspector →
   `gate` comprehension quiz for the reviewer → `audit` log.
4. **The Agent Bake-off** (procurement story): fresh private batch from `factory` → `arena` three agents →
   `frontier` + `evallab` IRT → `router` cheapest route meeting quality floor → `agenthr` promote/retire → `roi`.
5. **Incident to Immunity:** incident in `command` → `autopsy` scan → fix task → `vaccines` antibody verified →
   `docrings` docs updated → `podcast` explains the fix → `mentor` turns it into a learning task → `league` drop.
6. **The Grand Tour** (§7.6).

### 7.6 The Grand Tour — every app contributes
One continuous story with **eight chapters, one per Space**, in which **every registered app gets a cameo** using its
registry `storyCameo` (a caption + one real action + a contribution line). The baton is a single task that grows
through the tour (from signal → task → attempts → verdict → credential → integration event). Presenter can choose
"Full (≈12 min)" or "Highlights (≈4 min, hero apps only)".
**Coverage test (backend + frontend):** every app id in the registry must appear in the Grand Tour script; CI fails
otherwise. This guarantees "all the apps are seen" stays true as apps are added.

### 7.7 Story authoring
`stories` app has an **Author** tab (stretch goal): pick apps on the Floor in order, choose the call/caption/
contribution per step from that app's intents, preview, save YAML via `POST /api/story/library` (validated). Businesses
use this to build their own internal demos/onboarding.

### 7.8 Director Mode
Keep `G` and `?director=hero`. Implement Director as `mode: replay` + fixed timings over a story (Forging Track 1 +
highlights), so the walkthrough video can be re-recorded deterministically (`docs/video/record.mjs` — update to use
`data-story` selectors).

---

## 8 · Business Integration (new product area — backend + frontend)

### 8.1 Why (use in the Business Space home and pitch; sources at the end)
Public coding benchmarks are contaminated (OpenAI stopped reporting SWE-bench Verified in Feb 2026) and agents score
much lower on private code (SWE-Bench Pro's commercial subset; Real-SWE, Sept 2026, best agent ~39 %). Companies need
**fresh, private, execution-verified tasks and checks on their own code**, inside their existing workflow. MCP is the
standard way agents reach enterprise tools in 2026, so TaskForge ships as an MCP server too.

### 8.2 How a business uses it — the four integration modes (show this as the Business home)
| Mode | Who | Where it plugs in | What they get |
|---|---|---|---|
| **Gate** | Platform / DevEx | GitHub/GitLab PRs, CI | Trust Court verdict as a check run + PR comment; block merges under a threshold |
| **Benchmark** | CTO, AI labs, procurement | nightly/monthly schedule | Fresh private task batches from their repo, agent bake-offs, IRT, cost routing, exports (Harbor, SWE-bench JSONL) |
| **Operate** | Ops / business leaders | Slack/Teams, Jira, data connectors | Detect → decide (approvals in Slack) → build → prove → ship, with before/after impact |
| **Grow** | EMs, L&D, hiring | LMS / HR tools, email | League seasons, Mentor, signed Skill Passports |

### 8.3 Backend (`backend/app/business/`, router prefix `/api/biz`)
* **Store:** SQLite (`backend/data/business.db`, gitignored) via stdlib `sqlite3` or SQLModel. Tables: `orgs`, `users`
  (role: admin/reviewer/developer/viewer), `api_keys` (hashed with scrypt/argon2, prefix shown), `integrations`
  (type, mode live/sandbox/planned, config JSON, secrets encrypted with a key from `TASKFORGE_SECRET_KEY`, last
  test result), `webhooks` (url, events, HMAC secret), `deliveries` (status, attempts, response code, latency),
  `workflows` (DAG JSON, schedule, enabled), `workflow_runs` + `step_runs`, `audit_log`.
* **Auth (simple, demo-grade but real):** API keys via `Authorization: Bearer tfk_…` for `/api/biz/v1/*`; the local
  UI uses a session for the seeded demo org. RBAC checks per route. Every write → `audit_log` + Evidence Bus event.
* **Connectors** (each implements `test()`, `send(event)`, `receive(payload)`; Sandbox uses fixtures in
  `backend/app/business/fixtures/`; Live only when env/config provides credentials **and** Vault is open):
  1. **GitHub** — `POST /api/biz/github/webhook` (verifies `X-Hub-Signature-256`), handles `pull_request` →
     runs the "AI PR Gate" workflow → creates a check run + comment (Live: GitHub REST with a token/App; Sandbox:
     returns and stores the exact JSON it would send, shown in the UI as a PR preview).
  2. **CI** — `taskforge gate` CLI command added to `app/cli.py` (additive) + generated GitHub Actions/GitLab YAML;
     exit code non-zero under threshold.
  3. **Slack / Teams** — approval messages for HITL items with approve/reject callbacks
     (`POST /api/biz/slack/actions`, signature verified); Sandbox renders the Block Kit preview.
  4. **Jira / Linear** — create tickets from tasks using existing `factory/tickets.py`; status sync endpoint.
  5. **Outbound webhooks** — events `task.validated`, `batch.completed`, `verdict.issued`, `approval.requested`,
     `workflow.completed`, `story.ending`; HMAC-SHA256 signed, retries with backoff, delivery log, "send test event".
  6. **Data connectors** (Shopify, Zoho Books, Freshdesk, GA4) — `Planned` cards with a CSV upload path that is real:
     `POST /api/biz/data/upload` maps a CSV to KPI series so Operate uses the company's own numbers instead of
     synthetic ones (mark the series as "uploaded").
* **Workflow engine:** DAG of nodes — triggers (`webhook.pull_request`, `schedule.cron`, `incident.closed`,
  `manual`, `story.completed`), TaskForge steps (wrapping existing functions: `factory.generate`, `track1.validate`,
  `trust.evaluate`, `supply.scan`, `injection.run`, `vaccines.vaccinate`, `arena.evaluate`, `router.plan`,
  `passport.issue`), conditions (`score < x`, `any_failed`), actions (`github.check`, `slack.post`, `jira.create`,
  `webhook.emit`, `email.preview`). Runs in a background worker thread using the existing jobs system; every step
  stored in `step_runs`. Five shipped templates: **AI PR Gate, Agent Bake-off, Fresh Private Benchmark,
  Incident → Vaccine, Hiring & Upskilling**. `POST /api/biz/workflows/from-story/{run_id}` converts a Story run
  into a workflow.
* **MCP server** (`backend/app/business/mcp_server.py`, official `mcp` Python SDK; stdio entry
  `python -m app.business.mcp_server` and Streamable HTTP mounted at `/mcp`): tools `generate_tasks`,
  `list_tasks`, `get_task_package`, `validate_task`, `trust_verdict`, `scan_supply_chain`, `run_workflow`,
  `get_evidence`, `play_story` (returns ledger). Auth by API key. Respect Vault.
* **ROI:** `GET /api/biz/roi?inputs…` computes from **real ledgers where available** (Trust Court verdict history,
  Vaccines catch rate, Cost Router savings, Arena cost per fix) plus user inputs (engineers, PRs/week, review minutes,
  incident cost, currency ₹/$). Response includes every formula and which inputs were measured vs assumed.
* **Public API v1:** `/api/biz/v1/tasks`, `/batches`, `/verdicts`, `/workflows/{id}/run`, `/stories/{id}/run`,
  documented via FastAPI OpenAPI tags.
* **Tests:** signature verification (valid/invalid), RBAC, key hashing, webhook retries, each template run in Sandbox,
  Vault-sealed refusal, MCP tool listing + one call, ROI formula correctness.

### 8.4 Frontend (Business Space)
* **Business home:** the four modes as large forged plates, each with "Set up" and "Watch the story" (opens the
  matching Story), honest status of every connector, pricing (open-core free / Team per seat / Enterprise per task
  volume) and an "Honest gaps" plate.
* **Onboard** wizard: goal → connect repo (`/api/repos/import`) → choose integration mode → first batch on the Forge
  Line → first result + recommended workflow → saved Workspace.
* **Integrations:** marketplace grid (badge, mode Live/Sandbox/Planned, last event, test button, setup drawer with
  fields, secret inputs that are write-only, "View payload" for Sandbox).
* **Workflows:** node-graph canvas (SVG, drag nodes, connect ports), template gallery, run history with per-step
  material states, "Run now", live run view that reuses the Story HUD style.
* **ROI:** inputs left, live outputs right, formula panel, measured-vs-assumed badges, export one-pager PDF.
* **API Keys, MCP, Audit, Admin:** key create (shown once) / revoke; MCP tool list + JSON schemas + client config
  snippet + try-it; audit table (virtualised, filter by actor/event); roles and org settings, Vault toggle.

---

## 9 · Home screen
Editorial layout: big Instrument Serif headline sentence of the company's state ("Three missions are molten, one
needs your stamp."), the Crucible 3D, "Needs you" stamped approvals, Track 1 card (repo, `cf19179` short SHA,
6 tasks, nop 0.0/oracle 1.0, batch hash, Judge Mode), **Story shelf** (cards for the 6 stories with duration and
personas), Business mode plates, and a compact Floor minimap.

## 10 · Landing (`/`)
Restyle to Foundry/Blueprint. Sections: the contamination & private-code problem (sourced) → the Forge Line →
live proof numbers (`/api/track1`, `/api/metrics`) → "Watch a story" (embedded replay of Story 1 or 2 in a frame)
→ how businesses integrate (four modes) → Enter the OS. Same perf rules; one Canvas, paused offscreen.

---

## 11 · Phases, acceptance and verification

Run after every phase: `cd frontend && npm run build && npx vitest run` · `cd backend && .venv/bin/pytest -q` ·
`./reproduce.sh --quick`. Then check the production preview in Foundry + Blueprint with the Perf HUD on.

| Phase | Scope | Acceptance |
|---|---|---|
| **A · Foundation** | Confirm/complete v1 perf fixes (§3); registry with `space, purpose, liveMetric, produces, accepts, storyCameo` for all apps; tokens + fonts + primitives; coverage test | Budgets met; coverage test passes for all 47 apps; no visual regressions in function |
| **B · The Foundry shell** | Rail, Floor with semantic zoom + live tiles + flow lines, Anvil bar, new window frame + pour/quench/crack motion, Spotlight, Inspector, Mission Control, Workspaces, 3 themes | Every app visible on the Floor at default zoom on a 1440×900 screen (scroll/zoom allowed for detail), opens in ≤ 2 interactions; reduced-motion path works |
| **C · App redesign** | Home, Harbor Factory (+ Judge Mode + Forge Line), Trust Court, Command Center, Arena first; then all others with the kit and `data-story` hooks | Every app has header/loading/empty/error states and provenance; Judge Mode explains Track 1 in < 90 s to a new person |
| **D · Story Mode** | Conductor backend, story YAML schema, 6 stories (live + replay), recordings, Story Player HUD, baton flight, Contribution Ledger, decisions, take over/rejoin, report PDF, Director on top of Story | All 6 stories complete in replay mode with zero errors; Stories 1–3 complete in live mode on a laptop; Grand Tour covers every app (test) |
| **E · Business Integration** | `/api/biz` store, auth/RBAC, connectors (GitHub, CI CLI, Slack, Jira, webhooks, CSV data), workflow engine + 5 templates, Story→Workflow, ROI, public API v1, MCP server; Business Space UI | Each template runs end-to-end in Sandbox and writes audit + bus events; Vault-sealed refuses Live sends; MCP tools list and run; ROI shows formulas and measured/assumed badges |
| **F · Polish & demo** | Landing, sound cues, a11y audit (axe), Lighthouse, re-record walkthrough via Director/Story replay, docs (`README` "Design, Stories & Business" section, `docs/17-business-integration.md`, `docs/18-story-mode.md`) | Lighthouse perf ≥ 85 on `/os` (desktop prod build); axe no serious issues; video re-recorded |

## 12 · Report after each phase
Files changed (≤ 15 bullets) · verification output summaries · perf numbers · screenshots in
`docs/screens/<phase>/` (both themes) · what is mocked/Sandbox and why · max 3 open questions.

---

## Sources
* OpenAI — Why SWE-bench Verified no longer measures frontier coding capabilities (Feb 2026):
  https://openai.com/index/why-we-no-longer-evaluate-swe-bench-verified/
* Scale AI — SWE-Bench Pro (private commercial subset is harder): https://scale.com/blog/swe-bench-pro
* The New Stack — Real-SWE: best coding agent fails >60 % on private code (Sept 2026):
  https://thenewstack.io/real-swe-coding-benchmark/
* SWE-rebench — automated, decontaminated SWE task pipeline (NeurIPS 2025): https://arxiv.org/abs/2505.20411
* CData — enterprise MCP adoption in 2026: https://www.cdata.com/blog/2026-year-enterprise-ready-mcp-adoption
* Innodata AI Hackathon — Participant Guide & Technical Specifications (Track 1 rules, Harbor 0.25, judging)

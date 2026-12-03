# TaskForge OS — Master Prompt for Claude Code
<!-- doc-rings: spec -->
### Frontend re-architecture · OS design system · 3D & motion · performance · business integration layer

> **How to use this file**
> 1. Copy it to the repo root as `docs/14-frontend-master-prompt.md` (and optionally reference it from `CLAUDE.md`).
> 2. Open Claude Code in the repo root and say:
>    *"Read `docs/14-frontend-master-prompt.md` end to end. Then do Phase 0 only and stop for my review."*
> 3. After each phase, review, commit, and say *"Proceed to Phase N."* Do not let it run all phases in one go —
>    every phase ends in a working, demo-able build.
>
> **Team note (2 Dec 2026):** use free, open-source-licensed dependencies only (MIT / Apache-2.0 / BSD / ISC);
> record each new one with its licence in `docs/07-data-sources-and-apis.md`.

---

## 0 · Your role and mission

You are a **senior frontend architect, motion/3D designer and product engineer** joining the TaskForge OS team for the
Innodata AI Hackathon (Track 1: Coding Task Factory). Finalists present live on **20 December 2026**, so every phase
must leave the app working and demo-ready.

Your mission has four parts, in this priority order:

1. **Make it smooth.** The OS currently stutters and "hangs" as more apps open. Remove the root causes (listed in §3,
   with file names). Target: 60 fps idle and while dragging windows on a mid-range laptop, with 4 windows open.
2. **Make it navigable.** There are **47 apps** and **151 API endpoints**. Most features can't be found from the dock or
   taskbar. Redesign the information architecture into an OS with **Spaces**, a universal launcher, deep links and
   cross-app connections (§5–§6).
3. **Make it unforgettable.** A coherent design system, 3D components and motion language that feel like a
   premium spatial OS, not a dashboard with effects bolted on (§7–§8, §12).
4. **Make it a business.** Add a **Business Hub** that shows how a company plugs TaskForge into its real workflow
   (GitHub, CI, MCP, Slack/Teams, Jira), with an ROI story and onboarding (§11).

Before writing code in any phase: **read the files you are about to change**, state your plan in 5–10 bullets, then
implement. After each phase run the verification commands in §14 and report the results honestly, including anything
that failed or that you stubbed.

---

## 1 · Project context (read these first)

| Read | Why |
|---|---|
| `README.md` | Overall product: 14 department codebases, factory, JARVIS simulation, eval science |
| `submission/README.md`, `submission/TASKS.md`, `submission/EVIDENCE.md` | **The actual Track 1 deliverable**: pallets/click 8.5.1 → Harbor 0.25 task packages |
| `docs/13-technical-explanation.md` | Pipeline design, variation strategy, gates, mutation testing |
| `docs/03-architecture.md`, `docs/12-beyond-the-factory.md` | Architecture and the N01–N31 features behind the apps |
| `docs/08-business-and-market.md` | Existing business thinking (buyers, pricing, honest gaps) |
| `frontend/src/os/Desktop.tsx` | The window manager, the `APPS` registry (47 apps), dock, menus, palette |
| `frontend/src/os/Window.tsx`, `holo.tsx`, `ui.tsx`, `styles.css` | Window chrome, design tokens, Holo/Aurora themes |
| `frontend/src/three/KernelScene.tsx`, `twin/Campus.tsx`, `os/viz/*` | Existing 3D |
| `backend/app/api/routes.py` | All 151 endpoints (`/api/*`), including SSE `/api/stream` |

### 1.1 The problem statement in one paragraph (Track 1)
Build an **automated task factory** that reads one of three allowed repos (pallets/click, colinhacks/zod,
open-source-parsers/jsoncpp) at a real, green commit and continuously produces **feature-development** task packages
(no bug-fix tasks) in **Harbor 0.25.x** format: `instruction.md`, `solution/` patch, `tests/` with
`fail_to_pass.json` / `pass_to_pass.json`, `environment/Dockerfile`, `task.toml` with the 40-char `base_commit`.
Five tasks must differ in behaviour, not wording. Validation: Harbor **nop → reward 0.0**, **oracle → reward 1.0**.
Judging: implementation & repeatability (run in Docker), validity & validation evidence, task quality & novelty.
Deliverables include a walkthrough demo video and a live finalist presentation.

### 1.2 What the team already built
* `taskfactory/` — the real pipeline (click @ `cf19179…`, 6 submitted tasks + variants, mutation testing, novelty check,
  gate self-test, sweep, repeatability hash, AI-agent evaluation via Harbor, `judge.sh` Docker-only path).
* `backend/` — FastAPI app on :8077 with the factory over 14 seed department codebases, JARVIS company simulation
  (29 KPIs, 104 missions, HITL approvals), eval science (IRT, overfit hunter, HOMs), and features N01–N31
  (Trust Court, Skill Passport, Swarm Arena, Injection Gauntlet, Slopsquat Shield, Vaccines, Vault, Podcast…).
* `frontend/` — Vite + React 18 + TS, react-three-fiber/drei/postprocessing, framer-motion, gsap, lenis,
  react-force-graph-3d. Routes: `/` landing, `/os` desktop, `/twin` full-screen campus. Holo (dark) + Aurora (light).

---

## 2 · Non-negotiable guardrails

1. **Do not touch** `taskfactory/`, `submission/`, `backend/seed_codebases/`, or the evidence files. The Track 1 score
   depends on them being byte-identical (batch hash). Frontend work must never change a task package.
2. **Backend changes are additive only**: new routes in a new module (e.g. `backend/app/api/business.py`) mounted
   alongside the existing router; never change the response shape of an existing endpoint. Add pytest tests for every
   new endpoint. `cd backend && .venv/bin/pytest -q` must stay green.
3. `./reproduce.sh --quick` must still pass (it builds the frontend). `npm run build` must have **zero TS errors**.
4. **Honesty in the UI.** Anything simulated, synthetic or a demo connector is labelled (the existing `simulated` tag
   in `holo.tsx` `Metric`). Never show an integration as "connected" when it is a mock. Judges and businesses will
   check. Every number keeps its provenance popover (endpoint, seed, file, time).
5. **No secrets in the frontend.** API keys stay server-side in env vars. No network calls from the browser to
   anything but `/api`.
6. **Accessibility:** keyboard reachable everything, visible focus, `prefers-reduced-motion` respected (all 3D and
   transitions have a reduced path), contrast ≥ 4.5:1 for text in both themes.
7. **Keep every existing feature reachable.** You may regroup, rename in the UI, merge windows into tabs, or hide
   behind "More" — you may not delete a feature or break its endpoint usage. Director Mode (`G`, `/os?director=hero`)
   must keep working and must be updated to the new shell.
8. Work in small commits per sub-step with clear messages. If something is ambiguous, choose the option that is
   easiest to reverse and note it in `docs/06-decision-log.md`.

---

## 3 · Diagnosis: why the OS hangs (fix all of these in Phase 0)

These were found by reading the code. Verify each one with the React Profiler and the Chrome Performance panel
before and after, on a **production build** (`npm run build && npm run preview` — dev mode + StrictMode doubles work).

| # | Where | Problem | Fix |
|---|---|---|---|
| P1 | `Desktop.tsx` — `requestAnimationFrame` loop calling `setPar(...)` every frame for mouse parallax | Re-renders the **entire Desktop, every Window and every open app's `render()` 60×/s**. This is the main cause of the hang, and it grows with every open window. | Store pointer in a ref; write CSS custom properties (`--px`, `--py`) on the desktop root in the rAF loop; windows read them in CSS `transform`. Zero React renders for parallax. Stop the loop when the tab is hidden or reduced motion is on. |
| P2 | `CommandCenter.tsx` — rAF loop `force(x => x+1)` | Forces a full React re-render of the network graph every frame. | Animate packets imperatively: one `<canvas>` (or SVG with refs) updated in rAF, React only for structural changes. Or CSS `offset-path` animations keyed per packet. |
| P3 | `Desktop.tsx` `setClock` every 1 s (+ separate clocks in `Widgets.tsx`, `LockScreen.tsx`) | Whole desktop re-renders every second. | A tiny `<Clock/>` component owns its own timer; nothing else re-renders. |
| P4 | `KernelScene` mounted as the live wallpaper behind windows | Always-on WebGL with `EffectComposer` (Bloom + ChromaticAberration + Noise + Vignette), `MeshDistortMaterial` on a detail-12 icosahedron, Stars, Sparkles — rendering at full rate even when fully covered. | Wallpaper renders with `frameloop="demand"` and invalidates at ≤ 30 fps; pauses when a maximised window covers it, when the tab is hidden, or in "Performance" mode; drop ChromaticAberration and Noise; lower distort detail; static poster image fallback for low tier. |
| P5 | Up to 5 independent WebGL contexts (KernelScene, Campus, Galaxy, Frontier, CodeCity) + `react-force-graph-3d` | Each `<Canvas>` is a GPU context with its own render loop and postprocessing; browsers cap contexts and they fight for GPU. | One shared `<Canvas>` at the desktop root using drei `<View>` portals, *or* at minimum: each 3D app uses `frameloop="demand"`, pauses when its window is not visible/focused (IntersectionObserver + window state), and unmounts its Canvas when minimised. Postprocessing only on the focused 3D window. |
| P6 | 24 `setInterval` pollers (CommandCenter 1.5 s `/sim/state`, MissionViewer 2 s, TwinPage 2.5 s, TheatreWall 3 s ×5, Vault, EvidenceBus, Jarvis, Notifications, Widgets, Signals, CodeCity…) **plus** `/api/stream` SSE which already pushes `cycles, activity, feed, bus, agents, missions, pulse, pending` every 2 s | Duplicate network + JSON parse + setState storms; work continues for hidden windows. | One **SSE store** (single `EventSource`, shared) feeds everything that SSE covers. Remaining reads go through **TanStack Query** with `refetchInterval` only while the window is visible and the tab is focused, deduped by key. |
| P7 | Window dragging: `onPointerMove → onMove → setWins` | Re-renders the whole desktop on every pointer move. | During drag, move the element with `transform` via a ref; commit `x,y` to state once on `pointerup`. Same for resize. |
| P8 | `app.render({...})` called inline in Desktop's render for every window | Any Desktop state change re-renders every app. | Each window body is a `memo` component keyed by app id that subscribes only to the store slices it needs. |
| P9 | 17 `backdrop-filter` rules, `filter: brightness()` on every unfocused window, perspective 3D transforms on every window | Very expensive compositing, especially stacked blurs over a live WebGL layer. | Limit live blur to ≤ 3 surfaces (menu bar, dock, focused window chrome). Unfocused windows use opacity/tint, not `filter`. `will-change: transform` only during drag/animation. Spatial 3D tilt is a toggle that defaults ON only on the "High" tier. |
| P10 | Palette rebuilds a command array including all missions on each render; MissionViewer types code every 45 ms via setState | Unnecessary work. | `useMemo` the index; typewriter via CSS/`ch` width animation or a ref-driven text node. |
| P11 | Minimised windows `return null` → app state is lost and fetches restart on restore | Feels slow on every restore. | Keep window state in the store; minimised windows stay mounted but `content-visibility: hidden` and paused (no queries, no rAF); unmount only after N minutes or memory pressure. |

**Add a Quality Governor** (`frontend/src/os/perf/quality.ts`): detects GPU tier (e.g. `detect-gpu`), measures real fps
for 2 s after boot, and picks **High / Balanced / Performance**. It controls: DPR cap, postprocessing on/off, shadow
maps, particle counts, spatial window tilt, wallpaper mode (live / 30 fps / static), blur count. It drops a tier
automatically if fps < 45 for 3 s, and the user can override in Control Center. The existing `FpsOverlay` becomes a
proper Perf HUD (fps, frame ms, React commits/s, open WebGL contexts, active queries, JS heap) toggled with `Shift+P`.

**Performance budgets (acceptance):**
* Idle desktop with 4 windows open (Command Center, Harbor Factory, Code City minimised, Trust Court): ≥ 58 fps,
  React commits ≤ 2/s when nothing changes.
* Window drag: no dropped frames on a mid-range laptop (Chrome Performance panel, 6× CPU throttle shows no long tasks
  > 50 ms during drag).
* Cold load of `/os` on production build: JS for first paint ≤ 300 KB gzipped; three.js and each 3D app in lazy chunks
  (`build.rollupOptions.output.manualChunks`: `three`, `r3f`, `postprocessing`, `force-graph`, `motion`).
* Time from Launchpad click to window interactive ≤ 400 ms for non-3D apps (prefetch the chunk on hover).

---

## 4 · Target architecture (frontend)

```
frontend/src/
  app/            routes, providers (QueryClient, store, theme, quality, motion)
  shell/          OS chrome: SystemBar, Dock, Spaces, Launchpad, Spotlight, MissionControl, ControlCenter,
                  NotificationCenter, Inspector, WindowManager, Window, Snap, Switcher, Boot, Lock
  kernel/         store (zustand slices), sse.ts, query.ts (TanStack), entities.ts (URI scheme), registry.ts (apps),
                  intents.ts (cross-app actions), commands.ts (palette index), perf/quality.ts
  design/         tokens.css, themes (holo, aurora, + "boardroom" high-contrast presenter theme), primitives
                  (Panel, Metric, Stat, Chip, Tabs, Table, Split, Empty, Skeleton, Toast, Tooltip, Kbd), icons
  three/          SharedCanvas (drei View), scenes (Kernel, ForgeLine, ValidationGate, CodeCity, Galaxy, Campus),
                  materials (holo glass, scanline, emissive grid), quality-aware effects
  spaces/         one folder per Space with its apps (moved from os/apps, os/viz — keep file names, update imports)
  business/       Business Hub apps (§11)
```

* **State:** `zustand` with slices: `windows`, `spaces`, `sse` (live data), `selection` (current entity),
  `prefs` (theme, density, motion, quality), `notifications`. Selectors everywhere; no prop-drilling of live data.
* **Data:** TanStack Query for request/response endpoints (typed wrappers per endpoint group in `kernel/api/*.ts`);
  SSE store for live data; job polling (`pollJob`) becomes a query that streams logs.
* **App registry (`kernel/registry.ts`):** each app declares `{ id, title, space, icon, desc, keywords, size,
  load: () => import(...), entityTypes: [...accepts], intents: [...provides], pinned?, heavy3D? }`.
  The dock, launchpad, palette, Director scenes and Feature Atlas are all **generated from this one registry**.
* **Entity URIs:** `tf://task/<id>`, `tf://mission/<id>`, `tf://dept/<key>`, `tf://fn/<dept>/<fn>`,
  `tf://track1/<task_id>`, `tf://agent/<name>`, `tf://passport/<cred>`, `tf://run/<file>`. Every list row and chip in
  every app is a draggable, right-clickable entity. This is the backbone of interconnectivity (§6.6).
* **Routing / deep links:** `/os?open=harbor&entity=tf://track1/click-option-conflicts&space=forge` restores a full
  layout. "Copy link to this view" in every window menu. Layouts are serialisable (Workspaces, §6.3).

Allowed new deps (keep the list short and justify each in the decision log): `zustand`, `@tanstack/react-query`,
`detect-gpu`, `cmdk` (or keep the custom Palette), `@use-gesture/react`, `fuse.js`, `shiki` (lazy, for code),
`react-resizable-panels`. Do not add a UI kit that fights the custom design system.

---

## 5 · Information architecture: from 47 flat apps to Spaces

The OS gets **8 Spaces** (like macOS Spaces + Stage Manager, each with its own wallpaper accent, default layout,
dock section and a "Space home" overview). Every existing app id is mapped below — implement exactly this mapping
(rename titles in the UI only where noted).

| Space | Purpose (one line, shown in UI) | Apps (existing `id` → UI title) |
|---|---|---|
| **⌂ Home** | "What's happening, what needs me, where to go" | new `home` overview (KPIs, approvals, last factory run, Track 1 status, quick links per Space), `jarvis` (Ask JARVIS — also a global orb) |
| **⚒ Forge** | "Turn a repo into validated coding tasks" — **Track 1 lives here** | `harbor` (Harbor Factory — hero), `factory`, `families` (Task Families), `explorer` (Task Explorer), `proof` (Repeatability Proof), `ledwall` (Test LED Wall), `galaxy` (Diversity Galaxy), `monitor` (Kernel Monitor) |
| **⚖ Evaluate** | "Which agent/model can we trust, at what cost" | `arena`, `evallab`, `frontier` (Capability Frontier), `agenthr` (Agent HR), `router` (Cost Router), `contextlab`, `multiverse` (Multiverse Replay), `swarm` (Swarm Arena) |
| **🛡 Guard** | "Ship AI-written code safely" | `trust` (Trust Court — hero), `reqweb`, `shadow` (Production Shadow), `gauntlet` (Injection Gauntlet), `slopsquat`, `vaccines`, `docrings`, `autopsy`, `risk` (Risk & Test Gaps), `tectonics` (Code Tectonics), `lab` (Feature Lab) |
| **◉ Operate** | "Run the company with an AI operator" | `command` (Command Center — hero), `missions`, `library`, `theatre`, `wall`, `signals`, `bus` (Evidence Bus) |
| **🌐 World** | "See the company and the code in 3D" | `campus` (Digital Twin), `city` (Code City 3D), `twin` (Knowledge Graph) |
| **🎓 Grow** | "Skills for people and agents" | `passport`, `gate` (Comprehension Gate), `mentor`, `anatomy` (Dev Anatomy), `league` (Campus League), `talent` (Talent Studio), `podcast` |
| **💼 Business** | "Plug TaskForge into your company" (new, §11) | new: `onboard`, `integrations`, `workflows`, `roi`, `admin`, `api` (API & MCP console); existing: `vault` (Private Vault), `atlas` (Feature Atlas → becomes "Feature Map") |

Rules:
* The **dock** shows: Home, the 7 Space icons (click = switch Space; long-press/hover = mini app list), a divider,
  running apps, Launchpad, Trash-styled "Close all". Max ~14 items; never 47.
* Each Space home is a **bento grid** of live tiles (one per app: live mini-metric + "open" + last activity),
  so a user sees every feature of that Space at a glance. This is how "not all features are in the taskbar" is solved.
* **Launchpad** = all apps grouped by Space, searchable, with descriptions and a "new" badge.
* Feature Atlas becomes **Feature Map**: an interactive constellation/graph of all features and how they connect
  (which app produces which entity, which consumes it), generated from the registry.

---

## 6 · OS shell specification

### 6.1 Boot → Lock → Desktop
* **Boot** (≤ 2.5 s, skippable with any key, skipped on repeat visits in a session): kernel core ignites, 14
  department nodes snap into orbit, a terminal line types real data from `/api/health` and `/api/track1`
  (e.g. "click 8.5.1 · 6 tasks · nop 0.0 / oracle 1.0 ✓"). Real numbers, not lorem.
* **Lock screen**: large clock, live "since you left" summary (approvals pending, missions finished, last batch hash).
  Unlock with click/Enter or Face-ID-style scan animation. Keep `sessionStorage` behaviour.

### 6.2 System bar (top)
Left: logo menu, current Space name, focused app menus (File/View/Window/Help generated from the app).
Right: live tray — kernel cycle pulse, **Track 1 status chip** (green when evidence present), approvals 🛂 count,
Vault lock state, quality tier, notifications, Control Center, Spotlight, clock. Each tray item opens a popover.

### 6.3 Window manager
* Open animation: window **grows from the dock/launchpad icon** (FLIP: measure icon rect → animate to final rect
  with a spring, 280 ms), content fades in after the frame lands. Close shrinks back to its dock origin. Minimise =
  genie-like scale + skew toward the dock (CSS transforms only).
* **Snap layouts**: drag to edges/corners (halves, quarters, thirds), hover the green light to pick a layout grid
  (like Windows 11). Keyboard: `⌘/Ctrl + ←/→/↑`.
* **Tabs**: drag one window's title onto another to group as tabs (good for Guard's many small tools).
* **Stage Manager mode**: focused window centre, recent windows as tilted 3D thumbnails on the left.
* **Workspaces**: save/restore named layouts per Space ("Judge demo", "Morning ops", "Agent bake-off"). Stored in
  localStorage (try/catch) and encodable in the URL.
* **Mission Control (F3)**: all windows of all Spaces, Spaces strip on top, drag windows between Spaces.
* **Switcher (Ctrl+`)** keeps working; add `⌘/Ctrl+Tab`-style live previews.
* Window chrome: traffic lights, title, entity breadcrumb (e.g. `Forge › Harbor Factory › click-option-conflicts`),
  provenance "ⓘ" button opening the Inspector, "⋯" menu (copy link, pop out to full screen, send to Space, pin).

### 6.4 Spotlight (⌘K) — the universal brain
One index across: apps, Spaces, **entities** (tasks, Track 1 tasks, missions, departments, functions, agents,
passports, runs), **actions** ("generate batch seed 7", "run oracle on click-option-conflicts", "explain this verdict
as a podcast", "open Trust Court for PR sample 2"), docs headings, and keyboard shortcuts. Fuzzy (fuse.js),
grouped, with a right-hand preview pane (live mini-view of the entity). Natural language falls through to JARVIS
(`/api/jarvis/command`). Recents and pinned. `>` prefix = action mode, `@` = entity mode, `?` = ask JARVIS.

### 6.5 Inspector (right sidebar, `⌘I`)
Shows the currently selected entity anywhere in the OS: metadata, provenance (endpoint, seed, file, time,
"↻ reproduce"), relations (this task → its department → its tests → its Trust Court verdicts → its Passport
credentials), and "Open in…" buttons for every app that accepts this entity type.

### 6.6 Interconnectivity (the feature that makes 47 apps feel like one product)
* **Drag & drop entities between windows.** Drop a task on Arena → benchmark it. On Trust Court → evaluate. On Podcast
  → narrate it. On Mentor → hint ladder. On Comprehension Gate → quiz. On Code City → fly camera to its function.
  Drop a mission on Theatre → replay. Implement via `kernel/intents.ts`: each app registers
  `accepts: EntityType[]` and an `onDrop(entity)` handler that calls its existing endpoint.
* **Right-click any entity → "Open in…"** lists every app that accepts it.
* **Linked selection:** selecting a function in Code City highlights it in Risk & Test Gaps, Tectonics and the
  Knowledge Graph if those windows are open (store `selection` slice).
* **Evidence Bus as the nervous system:** every app action emits a typed event (already exists: `/api/bus`). Show it as
  a thin live "nerve line" along the bottom of the screen with glowing pulses travelling from the source app's dock
  icon to the target; clicking a pulse opens the event in the Inspector.
* **Universal timeline scrubber** (`⌘T`): scrub time across the bus; windows that support time (Command Center,
  Theatre, Multiverse, Tectonics) follow the scrubber.

### 6.7 Control Center
Theme (Holo / Aurora / Boardroom), density (Calm / Standard / Mission-Control — the existing `D` key), motion
(Full / Reduced / Off), quality tier (Auto / High / Balanced / Performance), sound cues, spatial tilt, Vault toggle,
Director Mode, "Presenter mode" (bigger type, hides dev chrome, cursor spotlight).

### 6.8 JARVIS everywhere
A floating orb (bottom right) that can be summoned with `Space`-hold or `⌘J`. Text + voice (existing `voice.ts`).
JARVIS can **drive the OS**: "show me the Track 1 evidence side by side with the Harbor matrix" → it calls
`open('harbor')`, `open('proof')`, snaps them left/right. Implement as a client-side tool layer: the backend reply may
include `actions: [{type:'open', app}, {type:'snap', ...}, {type:'select', entity}]`; if the backend doesn't return
these yet, add a small additive endpoint or a client-side intent parser for common phrases. Approvals (HITL) appear
as interactive Decision Cards inside the JARVIS panel and as actionable notifications.

---

## 7 · Visual design system

**Concept name: "Holo Forge."** A dark, deep-space control room where light = evidence. Things that are *verified*
glow steady cyan/green; *uncertain* things shimmer amber; *failed* things pulse red once and settle; *AI-generated*
things carry a violet ✦ edge. This semantic light language already exists in `holo.tsx` (`HoloState`) — make it the
rule for the whole OS.

* **Tokens** (`design/tokens.css`, CSS custom properties, both themes):
  * Color: `--bg-0/1/2` (layered deep navy, not pure black), `--ink-1/2/3`, `--line-1/2`, accents
    `--verified` (teal-cyan), `--ai` (violet), `--warn` (amber), `--fail` (red), `--info` (sky), plus 14 department
    colors (existing `DEPTS`). Accents used sparingly — ≤ 10 % of any screen.
  * Type: Display = Space Grotesk (existing) at tight tracking; UI = Inter or Space Grotesk 14/13 px; Mono =
    JetBrains Mono for code, ids, hashes. Numeric tabular figures for all metrics. Type scale 12/13/14/16/20/24/32/48/72.
  * Spacing 4-pt grid; radii 8 (controls) / 14 (cards) / 20 (windows); elevation via 3 shadow levels + inner
    1px highlight, not via blur.
  * Materials: `glass-strong` (chrome, one blur), `panel` (solid translucent, no blur), `holo-edge` (1px gradient
    border animated only on hover/focus), subtle grid/scanline texture as a static image.
* **Primitives** to build once and use everywhere: `Panel`, `Metric` (keep provenance), `Stat`, `Sparkline`,
  `Chip/EntityChip` (draggable), `Tabs`, `DataTable` (virtualised, sortable), `CodeView` (shiki, diff mode),
  `Split`, `Empty`, `Skeleton`, `Toast`, `Tooltip`, `Kbd`, `StatusLight`, `ProgressRing`, `Stepper` (for pipelines).
* **Iconography:** one consistent line icon set (extend `lib/Icon.tsx`), 1.5px stroke, plus a filled "app icon" style
  for the dock: each app icon is a rounded square with a Space-tinted gradient and a glyph — generated as SVG, not
  emoji. Replace the emoji in tray items (🛂 🔔 ◐) with icons.
* **Aurora (light) theme** must be equally polished (judges may present on a projector — test both). Add a
  **Boardroom** theme: high contrast, larger type, reduced effects, for business demos and projectors.
* **Data viz:** consistent chart styling across apps (axis, gridlines, tooltip, legend), colour by semantic state or
  department, never random. Every chart has an accessible table fallback.

---

## 8 · Motion and 3D language

### 8.1 Motion tokens (extend existing `DUR`, `EASE`, `SPRING` in `holo.tsx`)
* Durations: 120 ms (micro), 240 ms (UI), 480 ms (scene), 900 ms (cinematic, Director/boot only).
* Springs: `snappy` (window open/close), `soft` (panels), `heavy` (3D camera).
* Choreography rules: parent before children, 30–40 ms stagger for list items (cap 8), exits are faster than
  entries, nothing animates layout on every data tick — live numbers use a rolling digit/count-up only on change.
* Shared-element transitions with framer-motion `layoutId`: a task card in Explorer morphs into the Task Inspector;
  a Space tile morphs into the opened app window; a Track 1 task row morphs into its package viewer.
* Space switch: horizontal slide with slight depth parallax (wallpaper moves 20 %, windows 100 %) + accent colour
  cross-fade, 480 ms.
* Reduced motion: replace movement with opacity cross-fades; disable camera flights; keep state colours.

### 8.2 3D components (all in `three/`, all quality-aware, all `frameloop="demand"` unless actively animating)
1. **Kernel Core (wallpaper + Home)** — refined existing scene: core + 2 shells + 14 department satellites whose glow
   = live department health from SSE `pulse`. Approvals pending → a satellite pulses amber. Cheap: instanced meshes,
   one bloom pass on High only.
2. **Forge Line (Forge Space hero, inside Harbor Factory)** — a 3D assembly line that visualises the *real* Track 1
   pipeline stages, named after the functions in `taskfactory/pipeline.py`: `prepare` (clone, pin base commit) →
   `environment` → `baseline` (existing suite green) → `novelty` (feature must not exist upstream) → generate from
   blueprint → `derive` (F2P/P2P by execution) → `mutants` (kill rate) → `package` → `preflight` (nop 0.0 / oracle 1.0)
   → `harbor_lint` → `harbor_run` (nop, oracle) → batch hash. Parse these stage names from the job log lines
   (`derive …`, `mutate …`, `preflight …`, `harbor …`, `done: … batch …`) so the animation reflects a real run. Each task package is a
   glowing crate moving along the belt; at each gate it gets stamped (✓ or ✕). Clicking a crate opens the package.
   Driven by `/api/track1` data and, when a run is active, by job logs (`/api/track1/run` + `/api/jobs/{id}`).
   This is the single most important visual for judges — it makes the pipeline *legible* in 5 seconds.
3. **Validation Gate** — a holographic portal: candidate tasks fly in; rejected ones (from `gates` failure cases)
   shatter into particles with the rejection reason as a label; accepted ones pass and turn cyan.
4. **Code City (World)** — keep, but instanced buildings (one draw call per material), LOD, labels only on hover,
   camera flights to an entity on selection/drop.
5. **Diversity Galaxy (Forge)** — instanced points, nebula sprites; selecting a star opens the task.
6. **Campus (World)** — keep; ensure shadows only on High, bloom only at night, pause when hidden.
7. **Holo window tilt** — spatial arc as CSS 3D (not WebGL), only on High tier.
8. **Trust Court verdict** — 2.5D scales of justice built from the evidence weights (tests, behaviour diff, planted
   bugs, ₹ risk) that tip to "merge / don't merge". SVG + framer-motion is enough; no WebGL needed.

Technical rules: one shared `<Canvas>` via drei `<View>` where practical; `dpr={[1, tier.maxDpr]}`; `<AdaptiveDpr>`,
`<PerformanceMonitor>` from drei to step down; dispose geometries/materials on unmount; no per-frame `new
THREE.Vector3()` (the current `CameraRig` allocates every frame — reuse vectors); textures compressed and lazy.

---

## 9 · Space-by-space redesign briefs

Keep each app's logic and endpoints; redesign its layout with the primitives. Minimum per app: consistent header
(title, one-line purpose, primary action), loading skeleton, empty state, error state with retry, provenance on numbers,
entity chips that drag.

* **Home:** greeting + one-sentence state of the company; "Needs you" (HITL approvals with approve/reject inline);
  Track 1 card (repo, base commit short hash, tasks, nop/oracle matrix, batch hash, "open evidence"); last factory
  batch; agent leaderboard top 3; Space tiles. This is the screen the demo opens on.
* **Forge / Harbor Factory (hero):** three-pane layout — left: task list (6 submitted + variants) with status lights;
  centre: Forge Line 3D (collapsible to a 2D stepper on low tier) and the **validation matrix** (task × {nop, oracle,
  mutation score, novelty, F2P count, P2P count}); right: **Package Viewer** with tabs `instruction.md` (rendered
  markdown), `solution/feature.patch` (diff view), `tests/` (files + F2P/P2P JSON), `environment/Dockerfile`,
  `task.toml` (highlight `base_commit`). Buttons: "Copy harbor command", "Re-run oracle" (if backend supports),
  "Show variation matrix" (how the 5+ tasks differ in behaviour, rules, interactions — from `TASKS.md`).
  Add **Judge Mode** (§10).
* **Evaluate:** Arena as a live race track (agents as lanes, tasks as checkpoints, pass/fail lights, cost meter);
  Agent HR as "employee cards"; Cost Router as a Sankey of escalations; Frontier keeps mountains vs tide.
* **Guard:** Trust Court is the hub — a PR verdict screen fed by the other Guard tools (Requirement Web coverage,
  Production Shadow diff, Injection canaries, Slopsquat packages, Vaccines). Show it as a "case file" with evidence
  exhibits; each exhibit opens the tool that produced it.
* **Operate:** Command Center as the live company network (fixed per P2), missions as cards with progress rings,
  Theatre/Wall as cinematic replays; approvals bubble up to Home and notifications.
* **World:** full-bleed 3D with a floating HUD; World windows default to maximised.
* **Grow:** Passport as a wallet of credential cards (QR flips on hover), League as a season board, Mentor/Gate as a
  focused learning flow (step 1 read → 2 predict → 3 run → 4 score).

---

## 10 · Track 1 showcase: Judge Mode and the 3-minute demo

Judges score the pipeline, not the OS — so the OS must make the pipeline's strengths **obvious and verifiable**.

* **Judge Mode** (button on Home + `/os?judge=1`): opens Forge in a fixed layout — Harbor Factory left 60 %, Evidence
  (matrix, mutation testing, gate self-test failure cases, repeatability hash) right 40% — with a checklist overlay
  mapped 1:1 to the guide's criteria:
  - Implementation & repeatability → batch hash, `judge.sh run`, "same commit + seed ⇒ identical packages".
  - Validity & validation evidence → nop 0.0 / oracle 1.0 per task, no null rewards, mutation kill rate, gates.
  - Task quality & novelty → feature (not bug-fix) tasks, behaviour-level variation matrix, novelty check vs upstream.
  Each checklist item links to the exact file/evidence (render the markdown from `submission/` via a read-only
  additive endpoint if one doesn't exist, e.g. `GET /api/track1/file?path=...` restricted to `submission/` with path
  traversal protection + tests).
* **Director Mode update:** rewrite `directorScenes.ts` HERO tour for the new shell: Boot (5 s) → Home (15 s) →
  Judge Mode / Forge Line run (60 s) → Package Viewer (20 s) → Evaluate Arena (20 s) → Guard Trust Court (20 s) →
  Business Hub integration flow (25 s) → Feature Map finale (15 s). Deterministic timings (existing rule).
* Make the walkthrough video re-recordable: keep `docs/video/record.mjs` working against the new UI (update selectors
  to stable `data-testid`s that you add).

---

## 11 · Business Hub: how a company actually uses TaskForge

Research context (cite in the Feature Map / landing copy, see Sources at the end): public coding benchmarks are being
contaminated (OpenAI stopped reporting SWE-bench Verified in Feb 2026 and recommends SWE-bench Pro), and agents score
far lower on **private** code (Scale's private commercial subset and Specific Labs' Real-SWE, where the best agent
resolved ~39 % in Sept 2026). Enterprises therefore need **fresh, private, execution-verified tasks on their own
code** — exactly what the factory makes. MCP has become the standard way agents connect to enterprise tools, so
TaskForge should expose itself as an MCP server.

### 11.1 Personas and the job each one hires TaskForge for
| Persona | Job to be done | Primary Space / app |
|---|---|---|
| VP Engineering / CTO | "Which coding agent do we buy, and is it safe on *our* code?" | Evaluate → Arena, Agent HR, Cost Router; Business → ROI |
| Platform / DevEx lead | "Gate AI-written PRs before merge; keep a private benchmark fresh" | Guard → Trust Court; Forge; Business → Integrations, Workflows |
| AI lab / model evaluator | "Uncontaminated, repeatable eval tasks at scale" | Forge → Harbor Factory, Families; export JSONL/Harbor |
| Engineering manager / L&D | "Upskill and assess people with real tasks; verifiable credentials" | Grow → League, Mentor, Passport |
| Ops / business leader | "Detect, decide, approve, measure" | Operate → Command Center, approvals |
| Security / compliance | "No data leaves; audit everything" | Business → Vault, Admin (audit log) |

### 11.2 Integration surfaces (build the UI for all; build real backends only where marked)
1. **GitHub App / Check Run** — on every PR, TaskForge runs Trust Court and posts a check ("Merge-safe: 0.82 —
   2 behaviour changes, 0 canaries, 1 ghost dependency") + a PR comment with the case file link.
   *UI:* Integration card + a realistic PR preview mock showing the check. *Backend:* additive
   `POST /api/integrations/github/webhook` that accepts a PR payload (sample JSON fixture) and returns the verdict
   by calling the existing Trust Court code. Labelled "demo payload" until a real app is installed.
2. **CI step / CLI** — `taskforge gate --repo . --base main` for GitHub Actions/GitLab CI; fails the job under a
   threshold. *UI:* copyable YAML snippet generated from the user's settings. (Can wrap existing CLI.)
3. **MCP server** — expose tools `taskforge.generate_tasks`, `taskforge.validate_task`, `taskforge.trust_verdict`,
   `taskforge.scan_supply_chain`, `taskforge.get_evidence` so any MCP client (Claude Code, IDE agents) can use the
   factory. *UI:* "API & MCP" console listing tools, schemas, a try-it panel, and the client config snippet.
   *Backend (stretch, additive):* a small MCP server module wrapping existing functions.
4. **Webhooks & REST** — outgoing webhooks for `task.validated`, `verdict.issued`, `approval.requested`; API keys
   page (keys shown once, stored hashed server-side; demo mode generates non-functional demo keys clearly labelled).
5. **Slack / Microsoft Teams** — HITL approvals as interactive messages ("Approve promo code rollout? ₹ at risk …").
   *UI:* message preview + mapping of which approvals go to which channel. Mock connector, labelled.
6. **Jira / Linear** — every generated task can become a ticket (endpoint `/api/tasks/{id}/ticket` already exists);
   two-way status. *UI:* field mapping screen.
7. **Data connectors for Operate** (Shopify, Zoho Books, Freshdesk, GA4 — from `docs/08`) — replace synthetic KPIs.
   UI only, labelled "planned".
8. **Exports** — SWE-bench JSONL (exists: `/api/evidence/export.jsonl`), Harbor packages, signed evidence card PDF
   (exists), Passport credentials (exists).

### 11.3 Business Hub apps
* **Onboard (`onboard`)** — a 5-step wizard: 1) choose goal (evaluate agents / gate PRs / private benchmark /
  upskill team) → 2) connect repo (uses existing `POST /api/repos/import` for a local path or sample) → 3) pick
  departments/blueprints → 4) generate first batch (live Forge Line) → 5) see first results + recommended next
  integration. Ends with a saved Workspace for that goal.
* **Integrations (`integrations`)** — marketplace grid of the surfaces above with status (Live / Demo / Planned),
  setup drawer, test button, last event.
* **Workflows (`workflows`)** — node-graph builder (simple, SVG): Trigger (PR opened, nightly, incident closed) →
  TaskForge step (generate, validate, trust verdict, vaccinate, benchmark agents) → Condition (score < x) → Action
  (block merge, post Slack, open Jira, notify approver). Ships with 5 templates (§11.4). Runs in simulation against
  the existing backend and writes events to the Evidence Bus.
* **ROI (`roi`)** — calculator with transparent inputs: engineers, AI-PRs/week, review minutes saved per PR,
  incident cost, % regressions caught (pull real catch rate from Vaccines/Trust Court data, label as "from your
  sandbox"), agent spend saved via Cost Router. Outputs ₹/$ per month, payback period, and a one-page exportable
  summary. Show formulas; no magic numbers.
* **Admin (`admin`)** — org, roles (Admin / Reviewer / Developer / Viewer), SSO (UI only, labelled), audit log (from
  Evidence Bus), data residency + Vault mode, model allow-list (local Ollama vs cloud).
* **API & MCP (`api`)** — endpoint explorer generated from FastAPI's `/openapi.json` (grouped by Space), MCP tools,
  webhooks, keys.

### 11.4 Five workflow templates (each must run end-to-end in demo mode)
1. **AI PR Gate** — PR opened → Trust Court + Slopsquat + Injection canaries → score < 0.7 → block + comment.
2. **Agent Bake-off** — monthly → generate fresh private batch → Arena runs agents A/B/C → Agent HR report → email.
3. **Fresh Private Benchmark** — nightly → factory new seed → validate (nop/oracle) → export JSONL/Harbor → version.
4. **Incident → Vaccine** — incident closed → generate regression test → verify fail-before/pass-after → add to suite.
5. **Hiring & Upskilling** — new hire → League season + Mentor ladder → Passport credential on completion.

### 11.5 Business model display (Business Space home + landing)
Open-core: free local factory; **Team** per seat (hosted, connectors, SSO, audit export); **Enterprise** per evaluated
task volume (on-prem sandbox, private model eval, custom blueprints) — from `docs/08`. Plus an "Honest gaps" card
(synthetic KPIs, single-tenant, no auth yet) — judges respect this.

---

## 12 · "Wow" features (pick in priority order; P0 must ship)

| P | Feature | What it is | Built on |
|---|---|---|---|
| P0 | **Forge Line 3D** | Live 3D pipeline of the real Track 1 run (§8.2) | `/api/track1`, jobs |
| P0 | **Judge Mode** | One click → criteria checklist linked to evidence (§10) | `submission/` |
| P0 | **Spotlight brain** | Apps + entities + actions + JARVIS in one bar (§6.4) | registry, all endpoints |
| P0 | **Drag-entity interconnect** | Drop any task/mission/function on any app (§6.6) | intents |
| P1 | **Nerve line** | Evidence Bus pulses flying between dock icons (§6.6) | `/api/bus`, SSE |
| P1 | **JARVIS drives the OS** | Voice/text arranges windows and runs actions (§6.8) | `/api/jarvis/command` |
| P1 | **Time scrubber** | Scrub the whole OS through time (§6.6) | bus timestamps |
| P1 | **Trust Court scales** | Evidence-weighted merge verdict animation (§8.2) | `/api/trust/*` |
| P1 | **Workflow builder** | Business automation graph with templates (§11.3) | existing endpoints |
| P2 | **Holodeck mode** | Fullscreen Space where windows become floating 3D panels around the Kernel (High tier only, drei `Html` transform) | shared canvas |
| P2 | **Boardroom presenter** | Big-type theme + cursor spotlight + auto-captions from Podcast TTS | themes, `podcast` |
| P2 | **tfsh terminal app** | A terminal window with commands mapped to the API (`tf generate --seed 7`, `tf trust pr-2`, `tf open harbor`) — great for live demos | API |
| P2 | **Replay Snapshot** | "Share this moment": serialise layout + selected entities + scrubber time into a URL | deep links |
| P2 | **Ambient sound design** | Optional subtle UI cues (exists, off by default) mapped to semantic states | `holo.tsx` U4 |

Do not start P2 until P0 and P1 pass acceptance.

---

## 13 · Landing page (`/`)
Keep the scroll-driven Kernel story but: fix its own perf (same rules as P4/P5, Lenis + one Canvas, pause offscreen);
restructure sections to **Problem (contamination & private-code gap, with sources) → What TaskForge does (Forge Line
animation) → Proof (live numbers from `/api/track1`, `/api/metrics`) → For business (personas + integrations + ROI) →
Enter the OS**. Replace the custom cursor with the system cursor on touch devices and when reduced motion is on.

---

## 14 · Phased plan, acceptance criteria and verification

Run after **every** phase:
```bash
cd frontend && npm run build                    # zero TS errors, check chunk sizes in output
cd ../backend && .venv/bin/pytest -q            # all green (existing + new)
cd .. && ./reproduce.sh --quick                 # still passes
```
Plus a manual pass on the production preview (`npm run preview`) in both themes, with the Perf HUD on.

| Phase | Scope | Acceptance |
|---|---|---|
| **0 · Stabilise (do first, ~1 day)** | Fix P1–P11; Quality Governor; Perf HUD; SSE store + TanStack Query; manualChunks; `data-testid`s on shell | Budgets in §3 met; before/after profiler screenshots + numbers in `docs/15-frontend-perf-report.md`; no visual regressions; Director Mode still runs |
| **1 · Kernel & registry** | zustand store, registry, entity URIs, intents, deep links, Space mapping (§5), new folder structure | All 47 apps open from Launchpad and Spotlight; `/os?open=…&entity=…` works; nothing lost |
| **2 · Shell & design system** | Tokens, primitives, icons, System bar, Dock with Spaces, Space homes (bento), Window manager (FLIP open/close, snap layouts, tabs, workspaces), Mission Control, Control Center, Inspector, Spotlight | Every app reachable in ≤ 2 clicks from Home; both themes + Boardroom pass contrast; reduced motion path works |
| **3 · Forge & Judge Mode** | Harbor Factory redesign, Package Viewer, validation matrix, Forge Line 3D, Validation Gate, Judge Mode, read-only `submission/` file endpoint + tests, updated Director HERO | A new viewer understands the Track 1 pipeline and its evidence in < 90 s (test with a teammate, write the result down) |
| **4 · Interconnect & wow P0/P1** | Drag-drop intents across apps, linked selection, nerve line, time scrubber, JARVIS OS actions, Trust Court scales, restyle remaining apps with primitives | Each of the 5 example drops in §6.6 works; every app has loading/empty/error states |
| **5 · Business Hub** | Onboard, Integrations, Workflows (+5 templates), ROI, Admin, API & MCP console; additive backend endpoints + tests; landing restructure | Each template runs end-to-end in demo mode and writes to the Evidence Bus; every mock is labelled; ROI shows formulas |
| **6 · Polish & demo** | P2 features if time, motion tuning, sound, a11y audit (axe), Lighthouse, updated video recording script, docs | Lighthouse perf ≥ 85 on `/os` production build (desktop); axe: no serious issues; README "Design & Business" section updated |

---

## 15 · What to report back after each phase
1. What changed (files, components), in ≤ 15 bullets.
2. Verification output (build, pytest, reproduce) — paste the summary lines, not "it works".
3. Perf numbers before/after (fps, commits/s, bundle KB) where relevant.
4. Anything stubbed, mocked or deferred, and why.
5. Screenshots/GIFs of new screens (both themes) saved under `docs/screens/phase-N/`.
6. Open questions for the team, max 3.

---

## Sources (for copy in Feature Map / landing / pitch)
* OpenAI, "Why SWE-bench Verified no longer measures frontier coding capabilities" (Feb 2026) —
  https://openai.com/index/why-we-no-longer-evaluate-swe-bench-verified/
* Scale AI, "SWE-Bench Pro" (private commercial subset is harder) — https://scale.com/blog/swe-bench-pro
* The New Stack, "AI's best coding agent fails 60% of the time" (Real-SWE, private codebases, Sept 2026) —
  https://thenewstack.io/real-swe-coding-benchmark/
* Badertdinov et al., "SWE-rebench: automated pipeline for decontaminated SWE evaluation" (NeurIPS 2025) —
  https://arxiv.org/abs/2505.20411
* CData, "Why 2026 is the critical year for enterprise-ready MCP adoption" —
  https://www.cdata.com/blog/2026-year-enterprise-ready-mcp-adoption
* Innodata AI Hackathon — Participant Guide & Technical Specifications (Track 1 rules, Harbor 0.25, judging criteria)

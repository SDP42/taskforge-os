# TaskForge OS — frontend

Vite + React 18 + TypeScript. Routes: `/` landing · `/os` the OS · `/twin` full-screen campus · `/kit` the Foundry kit
(design review page). The plan is [`docs/16-master-prompt-v2.md`](../docs/16-master-prompt-v2.md) (The Foundry design,
Story Mode, Business Integration); v1 is [`docs/14`](../docs/14-frontend-master-prompt.md).

```bash
npm install
npm run dev            # http://localhost:5173  (backend on :8077)
npm run build          # tsc + vite (zero TS errors)
npx vitest run         # registry coverage + token contrast tests
TF_LIVE=1 npx vitest run   # + every app's live metric against the running backend
node scripts/perf.mjs <label>   # perf probe on `npx vite preview` → docs/perf/<label>.json
```

## Status (3 Dec 2026)

| Phase | State |
|---|---|
| v1 Phase 0 · Stabilise | ✅ done — see [`docs/15-frontend-perf-report.md`](../docs/15-frontend-perf-report.md) |
| v2 Phase A · Foundation | ✅ done |
| v2 Phase B · The Foundry shell | 🟡 **in progress — components written, not wired in yet** |
| v2 Phases C–F | ⬜ not started |

### Done

**Phase 0 (performance)** — idle 20.7 → 60 fps with 4 windows, React commits 46 → ~0.4–3.6/s (data-driven), window
drag at 6× CPU throttle 15.9 fps → 60 fps with no long tasks, first-paint JS 379 → 93 KB gz. Parallax as direct
transforms, imperative Command Center packets, minute clocks, drag via `translate`, memoised window bodies,
demand-rendered wallpaper, 3D paused when unfocused/unmounted when minimised, one SSE store + TanStack Query with
per-endpoint visibility-gated polling, ≤ 3 live blurs, Quality Governor, Perf HUD (`Shift+P`), lazy routes + chunks.

**Phase A (foundation)**
- `src/kernel/registry.ts` — all 47 apps: Space (docs/16 §5.6), purpose, badge glyph, live metric (real endpoint or
  SSE key), produces/accepts entity types, intents, Story cameo. Launcher, ⌘K palette and Director tours are generated
  from it.
- `src/kernel/__tests__/coverage.test.ts` — fails if an app is missing a field, uses an endpoint the backend does not
  have, loads a missing file, or is absent from the palette / launcher / Director tour.
- `src/design/tokens.css` — Foundry (dark), Blueprint (light), Boardroom (presenter) skins, Space alloys, materials,
  type, motion; contrast test (WCAG AA) in `src/design/__tests__/tokens.test.ts`.
- Self-hosted OFL fonts (`src/design/fonts.ts`) — Instrument Serif, Geist Sans/Mono, JetBrains Mono + the Holo-era
  faces; no Google Fonts request.
- `src/design/foundry.tsx` — primitives: Plate, MaterialBadge (quench/crack), AppBadge, Metric (+ provenance),
  EntityChip, Tabs, Split, DataTable (virtualised), CodeView, PipelineRail, StampButton, ContributionCard,
  Empty/Skeleton/ErrorPlate/Toast/Tooltip/Kbd. `/kit` shows them all on live data.

**Phase B (written, not yet connected — `/os` still runs the previous desktop)**
- Kernel stores: `kernel/windows.ts` (window manager, snap layouts, Space filter, selection, workspaces + deep links
  `/os?open=…&space=…&ws=…`), `kernel/activity.ts` (Evidence Bus → per-app material + hand-offs),
  `kernel/prefs.ts` (skin, motion, presenter), `kernel/floor.ts` (Floor bands/districts, Feature Map graph).
- `shell/Floor.tsx` — every app as a live tile in its Space district; semantic zoom (overview / tiles / detail) on a
  ref-driven CSS transform; hover shows designed relations; live hand-off pulses on a canvas.
- `shell/Rail.tsx` (Space plates, Story menu, tray, Control Center), `shell/Anvil.tsx` (running/pinned chips,
  approvals, batch hash, Mission Control, Workspaces), `shell/Spotlight.tsx` (apps, Spaces, entities, actions,
  `> @ ? ▶` prefixes, preview pane), `shell/Inspector.tsx` (provenance, relations, "Open in…", story so far),
  `shell/FWindow.tsx` (forged-plate window: pour/close/minimise animations, quench/crack, snap picker, ⋯ menu),
  `shell/Shell.tsx` (assembly, Mission Control, keyboard).
- New shell icons in `lib/Icon.tsx`.

### Left to do

**Phase B (finish)**
1. Write `src/shell/shell.css` (currently a placeholder): Floor/districts/tiles, Rail, Anvil, forged window frame
   (alloy top edge, rivets, pour outline), snap picker, Spotlight, Inspector, Control Center, Mission Control,
   presenter spotlight, Director hide rules for the new chrome; all three skins + reduced motion.
2. Route `/os` to `shell/Shell.tsx` (in `main.tsx`); then delete the old `os/Desktop.tsx`, `os/MenuBar.tsx`,
   `os/Palette.tsx`, `os/Widgets.tsx`, `os/perf/parallax.ts`; make `os/Window.tsx` the new frame (`shell/FWindow.tsx`).
3. Feature Map: turn the `atlas` app into the registry-driven graph (`featureMap()`), title "Feature Map".
4. Coverage test: replace the `todo`s for the Floor and Feature Map with real checks (`floorLayout()`, `featureMap()`);
   add a Spotlight index check.
5. Verify in the production preview: all 47 tiles visible at default zoom on 1440×900, any app opens in ≤ 2
   interactions, Director still runs, reduced-motion path, both skins; re-run `scripts/perf.mjs` (budgets: ≥ 58 fps
   idle with 4 windows + Floor, no long tasks while dragging at 6×, first-paint JS ≤ 300 KB); screenshots in
   `docs/screens/phase-B/`.
6. Deferred from §5.4 (not in Phase B scope): window tabs (drop a title bar onto another) and Stage view.

**Phase C · App redesign** — Home (new), Harbor Factory (+ Forge Line 3D, validation matrix, Package Viewer,
Judge Mode with `GET /api/track1/file`), Trust Court as a case file, Command Center on a canvas, Arena; then every
other app with the Foundry kit (header / loading / empty / error / provenance / `data-story` hooks). The Crucible 3D
replaces the Kernel wallpaper on Home.

**Phase D · Story Mode** — Conductor backend (`backend/app/story/`, YAML stories, SSE run stream, ledger, report PDF,
recordings + replay), 6 stories incl. the Grand Tour (coverage test: every app has a cameo), Story Player HUD, baton
flight, Contribution Ledger, decisions, take over/rejoin; Director rebuilt on top of Story replay.

**Phase E · Business Integration** — `/api/biz` (SQLite store, API keys, RBAC, audit), connectors (GitHub webhook +
check run, CI `taskforge gate`, Slack, Jira, outbound webhooks, CSV data upload), workflow engine + 5 templates,
Story → Workflow, ROI from real ledgers, public API v1, MCP server; Business Space apps (Onboard, Integrations,
Workflows, ROI, API Keys, MCP, Audit, Admin). Live / Sandbox / Planned labelled honestly; Vault-sealed refuses Live.

**Phase F · Polish** — landing in Foundry/Blueprint, sound cues, axe a11y audit, Lighthouse ≥ 85 on `/os`,
re-record the walkthrough via Director/Story replay, docs (`docs/17-business-integration.md`, `docs/18-story-mode.md`,
README section).

## Layout
```
src/kernel/   registry, sse store, query (usePoll), windows, activity, prefs, floor   (+ __tests__)
src/design/   tokens.css, fonts.ts, foundry.tsx/.css primitives, Kit.tsx (/kit)       (+ __tests__)
src/shell/    Phase B shell (Floor, Rail, Anvil, Spotlight, Inspector, FWindow, Shell)  — not routed yet
src/os/       current desktop + every app (apps/, viz/), Director, perf (quality, PerfHud, use3D)
src/landing/, src/twin/, src/three/   landing page, campus, 3D scenes
```

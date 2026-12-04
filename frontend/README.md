# TaskForge OS — frontend

Vite + React 18 + TypeScript. Routes: `/` landing · `/os` the OS · `/twin` full-screen campus · `/kit` the Foundry kit
(design review page). The plan is [`docs/16-master-prompt-v2.md`](../docs/16-master-prompt-v2.md) (The Foundry design,
Story Mode, Business Integration); v1 is [`docs/14`](../docs/14-frontend-master-prompt.md).

```bash
npm install
npm run dev            # http://localhost:5173  (backend on :8077)
npm run build          # tsc + vite (zero TS errors)
npx vitest run         # registry coverage, token contrast, windows, narration key parity
TF_LIVE=1 npx vitest run   # + every app's live metric against the running backend
node scripts/perf.mjs <label>   # perf probe on `npx vite preview` → docs/perf/<label>.json
```

**More docs:**
- [docs/22](../docs/22-app-catalogue.md): every app.
- [docs/21](../docs/21-narration-and-voice.md): narration.
- [docs/24](../docs/24-developer-guide.md): setup and recipes.

## Status (4 Dec 2026)

**58 apps in 8 Spaces.** Guard, Grow and Business were redesigned on the district kit (4 Dec). Every story, tour and
live feature is narrated by a neural voice.

| Phase | State |
|---|---|
| v1 Phase 0 · Stabilise | ✅ done — see [`docs/15-frontend-perf-report.md`](../docs/15-frontend-perf-report.md) |
| v2 Phase A · Foundation | ✅ done |
| v2 Phase B · The Foundry shell | 🟢 **live on `/os`** — window tabs and Stage view done; perf re-measure open |
| v2 Phase C · App redesign | 🟢 **done** — app frame for every app; 3D Forge Line done; Galaxy/Frontier/Campus restyle open |
| v2 Phase D · Story Mode | ✅ **done** — 6 stories + Director story, Player, baton flight, Author tab |
| v2 Phase E · Business Integration | 🟢 **done in Sandbox** — live connector tests with mocked APIs and Jira live send done |
| v2 Phase F · Polish | 🟡 **partial**: landing, sound cues, a11y fixes, docs and README are done. The axe re-run, Lighthouse, video re-record and screenshots are still open. |
| Narration | ✅ **done**: neural en-IN narrator and host, karaoke captions, ambient bed, story holds, live-feature lines ([docs/21](../docs/21-narration-and-voice.md)) |

**Everything still open, from this plan and the backend plan: [`docs/19-remaining-work.md`](../docs/19-remaining-work.md).**

### Done

**Phase 0 (performance)** — idle 20.7 → 60 fps with 4 windows, React commits 46 → ~0.4–3.6/s (data-driven), window
drag at 6× CPU throttle 15.9 fps → 60 fps with no long tasks, first-paint JS 379 → 93 KB gz. Parallax as direct
transforms, imperative Command Center packets, minute clocks, drag via `translate`, memoised window bodies,
demand-rendered wallpaper, 3D paused when unfocused/unmounted when minimised, one SSE store + TanStack Query with
per-endpoint visibility-gated polling, ≤ 3 live blurs, Quality Governor, Perf HUD (`Shift+P`), lazy routes + chunks.

**Phase A (foundation)**
- `src/kernel/registry.ts` — all apps (47 at the time, 58 now): Space (docs/16 §5.6), purpose, badge glyph, live metric (real endpoint or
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

**Phase B (live on `/os`)**
- The Floor: every app as live tiles in their Space districts, visible at default zoom on 1440×900 (checked in both
  skins, `scripts/shots.mjs`); semantic zoom (overview / tiles / detail, `+ − 0`, ⌘/Ctrl-scroll, drag to pan); hover
  shows designed relations; live hand-off pulses from the Evidence Bus.
- Rail (Space plates fly the Floor and filter windows, Story menu, tray: approvals, Vault, Track 1, stream, tier),
  Control Center (skin, presenter, motion, quality, density, sound, Vault, Director, Perf HUD), Anvil bar (running and
  pinned apps with material, approvals, batch hash, Mission Control, Workspaces with share links).
- Forged window frame (`os/Window.tsx`): pour from the tile, fly back on close/minimise, quench/crack, breadcrumb,
  ⓘ → Inspector, ⋯ menu, snap picker on the green light, drag-to-edge/corner snapping, ⌘/Ctrl + arrows.
- Spotlight (⌘K: apps, Spaces, entities, actions, `> @ ? ▶`), Inspector (⌘I), Mission Control (F3, grouped by Space).
- Feature Map (the atlas app): registry graph of every app and its produce/accept connections.
- Coverage test now checks the Floor, the Feature Map and Spotlight for every app (174 tests).
- Director runs on the new shell; reduced motion (OS setting or Control Center) disables the pour and animations.
- Old desktop removed (Desktop, MenuBar, Palette, Widgets, parallax).
- Backend CPU: loops only while a UI is connected, slower defaults, cached forecasts, 2 embedding threads
  (~0.1 % CPU idle, was 110 %).

**Phase C (so far)**
- `GET /api/track1/file` and `/api/track1/files` (backend/app/api/judge.py): read-only `submission/` text files;
  traversal, absolute paths, symlinks out and binaries refused (tests).
- All app interiors restyled at once (`shell/interiors.css`): inside windows the legacy Holo/Aurora variables point
  at Foundry tokens and common legacy classes get plate/material treatments — every skin restyles every app.
- **Home** (new, the OS opens on it): live headline sentence, stampable HITL approvals, Track 1 card (tasks, nop/oracle,
  mutants, batch hash, Judge Mode), running missions, tours, business modes, Spaces.
- **Harbor Factory**: packages list (6 submitted + 4 variants) with materials, Forge Line (stages of
  `taskfactory/pipeline.py`, driven by job log lines during a regenerate), validation matrix (nop / oracle / mutants /
  novelty / F2P / P2P), package viewer showing the exact `submission/` files (base_commit highlighted, copy the harbor
  command), **Judge Mode**: 12 claims under the three judging criteria, each computed from evidence and one click from
  its file (12/12 verified); variant sweep, gate failure cases and agent evaluation kept.
- **Trust Court** as a case file: lettered exhibits linked to the producing tool + a live Slopsquat scan of the PR,
  Foundry scales, forged verdict seal (MERGE-SAFE score / NEEDS WORK stamped / REJECT cracked).
- **Command Center**: packets as ember trails on one canvas; foundry floor-plan styling.
- **Arena**: leaderboard as race lanes, live run log (CPU warning), results by department and line, virtualised inspector.
- Cross-app intents store (`kernel/intents.ts`) — Home → Harbor opens straight into Judge Mode.
- Screenshots: `docs/screens/phase-C/`.

**Phase C (rest)** — every app body wrapped in `shell/AppFrame.tsx` (purpose + live metric with provenance, Foundry
skeleton, error boundary with Retry, `data-story` hooks); the Crucible 3D on Home; Code City as a foundry yard; Floor
tiles narrowed (150×110).

**Phase D · Story Mode** — Conductor (`backend/app/story/`): YAML stories played live (in-process calls) or replayed
from compact recordings, SSE events, controls, Contribution Ledger, PDF report, Evidence Bus events. Stories: Diwali
Wholesale Rush, Forging Track 1, AI PR Gate, Agent Bake-off, Incident to Immunity, the Grand Tour (generated from the
registry — all 58 apps, checked by both test suites) and `director-hero`. Story Player HUD (`shell/StoryPlayer.tsx`):
chapters, captions, decisions, pause / next / speed, take over / rejoin, ledger, baton flight between windows, Impact
Summary + PDF. Entry points: Rail ▶ Story, Home, Spotlight `▶`, Anvil, `/os?story=<id>[&mode=replay]`. Director Mode
(G, `?director=hero`) now plays the `director-hero` story in replay with fixed timings. Stories app with an Author tab
(GET-only, saved as `custom-…`, never over a built-in). Docs: [`docs/18-story-mode.md`](../docs/18-story-mode.md).

**Phase E · Business Integration** — `/api/biz` (SQLite, scrypt API keys, Fernet secrets, RBAC, audit + bus),
connectors (GitHub webhook HMAC + check run, `taskforge gate` CLI + CI YAML, Slack and Teams signed approvals, Jira
from tickets, signed outbound webhooks with retries, CSV KPI upload), workflow engine + 5 templates, Story → Workflow,
ROI with formulas and measured/assumed inputs, public API v1, MCP server (stdio + `/mcp`). Business Space: Business
Home, Onboard, Integrations, Workflows (node-graph canvas), ROI, API Keys, MCP, Audit, Admin. Vault-sealed refuses live
sends. Docs: [`docs/17-business-integration.md`](../docs/17-business-integration.md).

**Phase F (so far)** — landing in the Foundry skin with a Stories & Business section; opt-in sound cues
(`kernel/sound.ts`); axe audit script (`scripts/axe.mjs`, axe-core MPL-2.0) and fixes for its 7 serious findings.

### Left to do

Kept in one place for both master prompts: **[`docs/19-remaining-work.md`](../docs/19-remaining-work.md)**. In short:
- **Open:**
  - perf re-measure
  - Galaxy/Frontier/Campus restyle
  - axe re-run
  - Lighthouse ≥ 85
  - video re-record (now with the narrator)
  - D/E/F screenshots
- **Needs a person:** Judge Mode < 90 s timing; trying Live connectors with real credentials.

## Layout
```
src/kernel/   registry (58 apps), sse store, query (usePoll), windows, intents, story client   (+ __tests__)
src/design/   tokens.css, fonts.ts, foundry.tsx/.css primitives, Kit.tsx (/kit)       (+ __tests__)
src/shell/    the OS shell on /os: Floor, Rail (+ Control Center), Anvil, Spotlight, Inspector, AppFrame, StoryPlayer
src/os/       every app (apps/, apps/biz/, viz/), window frame, Director, perf (quality, PerfHud, use3D)
src/voice/    narrator (audio graph, queue, scenes), Karaoke captions, VoiceChip, live-feature lines (+ __tests__)
public/voice/ pre-rendered narration: <key>.mp3 + manifest.json (built by `python -m app.voice.build`)
src/landing/, src/twin/, src/three/   landing page, campus, 3D scenes
```

# 15 · Frontend performance report — Phase 0 (Stabilise)

Brief: [`14-frontend-master-prompt.md`](14-frontend-master-prompt.md) §3. Measured on a **production build**
(`npm run build && npm run preview`), backend running, with the probe [`frontend/scripts/perf.mjs`](../frontend/scripts/perf.mjs):
headless Chromium on the team's MacBook (Apple M1, ANGLE Metal — a real GPU, not SwiftShader), 1600×900 @2×.
Raw results: [`perf/before.json`](perf/before.json) (the app as committed at `69893d9`, only the preview proxy
added) and [`perf/after.json`](perf/after.json), with screenshots [`perf/before.png`](perf/before.png) /
[`perf/after.png`](perf/after.png).

**Scenario (the budget's):** `/os` with Command Center, Harbor Factory, Code City (minimised) and Trust Court open.
*Idle* = 5 s untouched. *Drag* = 3 s dragging the Trust Court window under **6× CPU throttling** (Chrome DevTools
protocol), after the Quality Governor has settled. React commits are counted through the standard DevTools hook
(works on production builds); fps is real `requestAnimationFrame` frames.

## Results

| Budget (§3) | Before | After | Met? |
|---|---|---|---|
| Idle, 4 windows: ≥ 58 fps | **20.7 fps** (worst frame 83 ms) | **60.2 fps** (worst frame 17 ms) | ✅ |
| Idle: React commits ≤ 2/s when nothing changes | **46.2/s** | **0.4–3.6/s** across runs (see note) | ✅ when idle; data-driven otherwise |
| Drag, 6× throttle: no long tasks > 50 ms | 15.9 fps, 2 long tasks (225 ms) | **59.6 fps, 0 long tasks** | ✅ |
| First-paint JS of `/os` ≤ 300 KB gz | **379 KB** (one bundle) | **93 KB** (react 53 + shell 24 + kernel 13 + entry 2) | ✅ |
| three.js and each 3D app in lazy chunks | no (three in the main bundle) | `three`, `r3f`, `postprocessing`, `force-graph`, `motion`, `landing-motion` chunks | ✅ |
| Launchpad click → window interactive ≤ 400 ms (non-3D) | 110–536 ms | 33–394 ms; Evidence Bus 766 ms (see note) | ⚠️ mostly |

**Commit note.** Idle commits vary with what the live simulation does in the 5 s window. The probe attributes each
commit to the data that preceded it: in the attributed run, 2 of 3 commits came right after a `/api/sim/state`
response (new missions/feed), 1 was unrelated. With nothing arriving, the shell does not commit at all (clocks render
once a minute). Before, the desktop committed ~46 times a second regardless.

**Open-time note.** The probe opens apps through the ⌘K palette (no hover prefetch) and counts until the window body
shows real content, i.e. *including* the app's first API response. Evidence Bus waits for 80 events from `/api/bus`;
the window itself appears in < 100 ms. With hover prefetch (Launchpad/dock now preload the chunk on hover) the code is
already loaded; the remaining time is the backend.

## What caused the hang, and the fix (P1–P11)

| # | Root cause (verified) | Fix |
|---|---|---|
| P1 | Parallax `setPar` in a rAF loop re-rendered Desktop + every app 60×/s | Pointer → ref; the rAF loop writes `transform` directly on the tilting windows and the wallpaper (`os/perf/parallax.ts`), runs only while the value settles, never with reduced motion or a hidden tab. **Found while measuring:** the first version wrote `--px/--py` custom properties on the desktop root; custom properties inherit, so each pointer frame restyled the whole document — `UpdateLayoutTree` was ~80 % of main-thread time during drags (trace in the probe). Writing non-inherited `transform` fixed it. |
| P2 | Command Center forced a React render every frame for packets | Packets are DOM nodes created, moved and removed imperatively in one layer by a rAF loop that runs only while packets fly; React renders only when data changes (one commit per tick). |
| P3 | Desktop clock (+ Widgets, Lock) re-rendered their trees every second | `os/Clock.tsx` owns its timer and renders once a minute (every clock shows hh:mm), aligned to :00. |
| P4 | Live wallpaper always rendering with Bloom + ChromaticAberration + Noise + Vignette, detail-12 distort mesh | `frameloop="demand"` driven at ≤ 30 fps; paused when covered (maximised window, lock screen, Director) or while a window is dragged, and with a hidden tab; ChromaticAberration and Noise removed; core detail 12 → 5; particles scaled by tier; bloom only on High; static poster on Performance; three.js is fetched only after the desktop has painted and the browser is idle. Per-frame `new Vector3()` in `CameraRig` and the packet loop replaced by reused vectors. |
| P5 | Several always-on WebGL loops | `os/perf/use3D.ts`: focused window → `frameloop="always"`, unfocused → `"demand"` (last frame stays, GPU idles), minimised → Canvas unmounted. DPR, shadows and postprocessing follow the tier; postprocessing only on the focused window. Applied to Code City, Galaxy, Frontier, Campus; the force graph pauses/resumes its own loop; the WebGL2 shader backdrop animates only when focused. |
| P6 | ~24 `setInterval` pollers + a separate SSE stream | One shared `EventSource` store (`os/kernel/sse.ts`, zustand) for cycles/pending/feed/bus/pulse and the approval toast. TanStack Query cache with `usePoll`: **one timer per endpoint** at the fastest interval any *visible* subscriber needs (Command Center, Widgets, Code City and Theatre Wall share one `/sim/state` request), zero when all are hidden or the tab is hidden. Apps with custom handling use `useVisibleInterval` (same gating). |
| P7 | Dragging called `setWins` on every pointer move | The window moves with the CSS `translate` property via a ref; x/y commit once on pointer-up. `will-change` only while dragging. |
| P8 | `app.render()` inline in Desktop's render | `AppBody` is `memo`'d with stable `open`/`openMission` (`useCallback`); `missionId` reaches only the Mission Viewer. |
| P9 | 17 `backdrop-filter` rules, `filter: brightness()` on unfocused windows, 3D tilt for everyone | Live blur only on menu bar, dock and the focused window (dropped during drag); cards/widgets/unfocused windows use their fill; unfocused windows get a cheap tint overlay; spatial tilt defaults on only for the High tier (View menu toggle overrides and is remembered). |
| P10 | Palette command list rebuilt on every render; Mission Viewer typed via setState every 45 ms | Palette index `useMemo`'d; code reveal is a CSS stagger (one state change when done). |
| P11 | Minimised windows unmounted (state lost, refetch on restore) | Minimised windows stay mounted, hidden (`visibility/content-visibility: hidden`), with `WindowCtx.visible = false` so polling and 3D pause; the body is evicted after 10 minutes minimised. Verified: Command Center keeps all 17 nodes across minimise → restore. |

## Quality Governor and Perf HUD
* `os/perf/quality.ts` picks **High / Balanced / Performance** from the WebGL renderer string (software renderer →
  Performance), CPU cores and device memory, then watches real fps from 2 s after boot and drops one tier after 3 s
  below 45 fps. It does **not** switch while a window is being dragged (a switch recompiles shaders — the probe caught a
  311 ms task when it did). Tier controls DPR cap, postprocessing, shadows, particle counts, spatial tilt, wallpaper
  mode. Override: View menu → Quality (Auto / High / Balanced / Performance), stored in localStorage; Control Center
  gets this in Phase 2.
* `detect-gpu` was **not** used: it downloads its benchmark data from a CDN at runtime, which breaks guardrail 5 (no
  browser calls except `/api`). Decision log D15.
* Perf HUD (`Shift+P`, `Shift+F` still works; View → Perf HUD): fps, frame ms, React commits/s, live WebGL contexts,
  active queries (+ in flight), JS heap, tier and why. Counters come from a tiny inline script in `index.html`.

## Also in Phase 0
* Routes are lazy (`/`, `/os`, `/twin`), `QueryClientProvider` at the root, `manualChunks` in `vite.config.ts` (and
  Vite's preload helper pinned to the always-loaded chunk — Rollup had put it in `r3f`, which made the entry import
  three.js). `vite preview` proxies `/api` like the dev server.
* `data-testid`s on the shell: `desktop`, `dock`, `dock-<app>`, `dock-launchpad`, `launchpad`, `launch-<app>`,
  `win-<app>`, `win-bar-<app>`, `win-close|min|max-<app>`, `widgets`, `wallpaper` (+ `data-mode`), `notifications`,
  `lock-screen`, `lock-enter`, `perf-hud`. Window lights are now `<button>`s with labels (keyboard reachable).
* Director Mode still runs on the new shell (`G`, `/os?director=hero`): checked in the production preview.

## Not done / honest gaps
* One shared `<Canvas>` with drei `<View>` portals was not done; the brief's "at minimum" path (demand frameloops,
  pause when unfocused, unmount when minimised, postprocessing only when focused) was. Landing-page performance is §13
  (later phase); it keeps its scroll-driven always-on canvas, minus ChromaticAberration and Noise.
* Only the shell got `data-testid`s; `docs/video/record.mjs` still uses its old selectors (Phase 3 updates it).
* Pre-existing: `index.html` loads fonts from Google Fonts — a browser call outside `/api` (guardrail 5). Self-hosting
  the fonts belongs with the design tokens in Phase 2.
* Numbers are from one machine (M1) in headless Chromium; the 6× throttle stands in for a mid-range laptop. Re-run
  `node frontend/scripts/perf.mjs <label>` on the judging hardware to compare.

## Reproduce
```bash
cd frontend && npm run build && npx vite preview        # backend on :8077
```
```bash
node scripts/perf.mjs after                            # → docs/perf/after.json (+ --trace / --profile / --tier performance)
```

## After v2 Phase A (registry, tokens, fonts, kit)
Same probe, [`perf/phase-A.json`](perf/phase-A.json): first-paint JS **99 KB** gz (+10 KB registry), idle **58.7 fps**
(commits 2.8/s, 5 of 7 right after new simulation data), drag at 6× throttle **59.9 fps, 0 long tasks**, app
open-to-ready **32–84 ms** (Command Center is now lazy like every other app). Main CSS 24.8 KB gz with self-hosted
fonts (Latin subsets, separate files).

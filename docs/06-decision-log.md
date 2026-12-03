# 06 · Decision log (what we chose and why)

| # | Decision | Why | Alternatives rejected |
|---|---|---|---|
| D1 | Execution-based validation gate (FAIL_TO_PASS / PASS_TO_PASS) | Only proof that a task is real and solvable; same contract as SWE-bench | LLM self-grading (unverifiable) |
| D2 | Break-a-working-repo synthesis (excavation + AST mutation), idea from SWE-smith | Reference solution is free (the original code) and always correct | Generating code + tests from scratch with an LLM |
| D3 | Source-span mutations instead of `ast.unparse` | Keeps formatting, so the diff does not reveal the bug location | Whole-module unparse |
| D4 | Seeded RNG + canonical JSON SHA-256 | Repeatability is provable; volatile fields (timing) excluded from the hash | Timestamps / uuid ids |
| D5 | Blueprint tests computed by executing the reference on boundary inputs | Expected values are guaranteed consistent; the gate still proves the starter fails | Hand-written expected values per variant |
| D6 | TF-IDF for diversity, BGE-small for intent routing | Diversity needs explainable term overlap; routing needs semantics (+5.5 pts accuracy measured) | Only one embedding everywhere |
| D7 | Seasonal MAD z-score, grid-searched (threshold 5, weekly period) | Robust to the outliers it hunts; held-out F1 0.76 vs 0.45 untuned | Plain z-score; IsolationForest alone (F1 0.30) |
| D8 | Holt-Winters as live forecaster + counterfactual | Best median MAPE in backtest; cheap enough to run every tick | GBM recursive (error growth) |
| D9 | Risk-scored autonomy (auto / escalate / human-required) | Automation where safe, humans where money/customers/people are at stake; fully audited | All-auto or all-manual |
| D10 | Missions change live KPIs (interventions) | Before/after analysis must reflect actions, not noise | Static narrative simulation |
| D11 | Persona panel for offers (idea from TinyTroupe) | Replaces a fixed redemption assumption with segment-aware estimates | Fixed 60% assumption |
| D12 | Hybrid verifier score (idea from R2E-Gym) | Adds an execution-free signal (oracle similarity) to pass/fail | Pass/fail only |
| D13 | Free, keyless APIs with synthetic fallbacks | Runs anywhere, offline demos never break | Paid-only data |
| D14 | SSE stream exits on client disconnect + graceful-shutdown timeout | A stuck stream blocked reloads and made the UI show 0 tasks | — |
| D15 | Phase 0 frontend: zustand + TanStack Query (MIT); no detect-gpu | zustand gives selector subscriptions so a live update re-renders only its consumers (the SSE store, quality tier); TanStack Query dedupes endpoints across windows. `detect-gpu` fetches its benchmark data from a CDN at runtime (breaks "no browser calls except /api"), so the Quality Governor uses the WebGL renderer string + measured fps instead | Redux / context-only state; detect-gpu with self-hosted benchmarks (≈ extra MBs) |
| D16 | Parallax written as `transform` on the few tilting elements, not as CSS custom properties on the root | Custom properties inherit: writing them on the desktop root restyled the whole document every pointer frame (measured ≈ 80 % of main-thread time during drags) | `--px/--py` on `.desktop` |
| D17 | Quality Governor never switches tier during a window drag | A tier switch recompiles shaders (measured 311 ms task); deferring it to after the drag keeps interactions smooth | Switch immediately |
| D18 | App registry in `frontend/src/kernel/registry.ts` (pure data, no React) | One list drives the launcher, palette, Director tours and (Phase B) the Floor; being React-free lets vitest check coverage and the backend-route cross-check without a browser | Keep `APPS` inside Desktop.tsx |
| D19 | vitest pinned to 2.1.9 | vitest 5.x needs Vite 6+; the project is on Vite 5.4 and a Vite major bump is out of scope for Phase A | Upgrade Vite |
| D20 | Self-hosted fonts, Latin subset only, never inlined | Removes the Google Fonts call (guardrail: no browser calls but /api; works sealed/offline); inlining small subsets as base64 tripled the main CSS (23 → 78 KB gz) | Google Fonts; all subsets |
| D21 | Foundry crack red `#EA5257` instead of the brief's `#E5484D` | `#E5484D` is 4.48:1 on the Foundry base surface — just under WCAG AA 4.5:1 (checked in `design/__tests__/tokens.test.ts`) | Keep the brief's value |
| D22 | Doc Rings: `<!-- doc-rings: spec -->` marks a spec/brief | A brief describes planned work top to bottom; its not-yet-built endpoints are planned, not stale docs (docs/14, docs/16) | Per-line wording only |
| D23 | Backend loops run only while a UI is connected; JARVIS 30 s / sim 5 s; forecasts cached 2 min; embeddings 2 threads | The always-on 8 s / 3 s loops re-fitted 29 Holt-Winters models every cycle and the ONNX embedder took every core — the team's laptop hit 110 % CPU and hung. Measured after: ~0.1 % CPU, 228 MB with nobody connected | Always-on loops; `TASKFORGE_ALWAYS_ON=1` keeps that as an opt-in |
| D24 | Holo retired as a selectable theme; app interiors map Foundry → legacy dark, Blueprint/Boardroom → legacy light until Phase C restyles them | The Foundry shell replaces the look, but 47 app interiors still use the Holo/Aurora rules — mapping keeps them readable in every skin | Keep Holo as a fourth skin |
| D25 | Window tabs and Stage view (§5.4) deferred | Not in Phase B's scope list; the snap layouts, Workspaces and Mission Control cover arranging windows for the demo | Build them in Phase B |

# 12 · Beyond the Factory — build map (N01–N31)

Scope: 31 new features + a design layer, built on top of the existing contract (seeded factory, validation gate,
Merkle repeatability, risk-scored HITL). Nothing here duplicates docs/10 (B1–B50, F1–F50) or docs/11 (25 PS additions).
Rules R1–R9 from the master prompt apply. All dependencies are free and OSI-licensed (see docs/07).

## What we reuse
| Existing module | Used by |
|---|---|
| `factory/sandbox.run_tests` (tempdir, stripped PATH, rlimits, timeout) | every feature that executes code (R4) |
| `factory/validator.gate`, `pipeline.build_task`, `store` | N14–N21 new task families (R1) |
| `factory/mutscore`, `factory/gaphunter` (harvest_args, candidate_inputs) | N01, N02, N03, N04, N27 |
| `intel/risk.function_risk` (₹ at risk) | N01, N03 |
| `evidence.merkle/proof` | N25, N31 |
| `factory/solvers` (oracle, null, reverter-k, local/Ollama, run ledger) | N09, N10, N12, N13 |
| `intel/orchestra`, `/api/stream` SSE | Evidence Bus, N06, N27 |
| `os/Window`, Launchpad, ⌘K palette, menu bar | every new app (R6) |
| `os/ui` (Diff, Panel, Md) | shared `<DiffViewer/>` lens modes |

## Build order (each phase ends demo-able)
| Phase | Features |
|---|---|
| 0 · Design layer | U1 Liquid Holo components · U2 ShaderBackdrop (WebGL2, static fallback) · U3 motion tokens · U9 FPS overlay (Shift+F) · U10 provenance popover · Evidence Bus |
| 1 · Wow slice | N02 Behaviour Diff Lens → N01 Trust Court → N03 Heat-Vision · N26 Code Tectonics · N25 Skill Passport · N09 Swarm Arena (3 scripted agents) |
| 2 · Trust & safety | N04 Comprehension Gate · N05 Requirement Web · N06 Production Shadow · N07 Injection Gauntlet · N08 Slopsquat Shield · N11 Multiverse Replay · N12 Context Lab · N13 Cost Router · N10 Agent HR |
| 3 · Task families | N14 Merge-Conflict Dojo · N15 Flaky Test Doctor · N16 Pipeline Surgeon · N17 Legacy Rosetta · N18 Data Pipeline Plumber · N19 Accessibility Lens · N20 Bharat Line · N21 Breaking-Change Bounty |
| 4 · People & health | N22 Hint Ladder + Rubber Duck · N23 Dev Anatomy · N24 Campus League · N27 Regression Vaccines · N28 Vibe-Code Autopsy · N29 Doc Rings |
| 5 · Platform | N30 Explain-This-Fix Podcast · N31 Private Vault · Director Mode scenes · landing flywheel · docs refresh |

## Endpoints (filled in as features ship)
| Feature | Endpoint(s) | Backend module | UI |
|---|---|---|---|
| Evidence Bus | `GET /api/bus`, events in `GET /api/stream` | `app/bus.py` | Command Center · Evidence timeline |
| N02 Behaviour Diff Lens | `POST /api/behavior/diff` | `factory/behaviordiff.py` (+ `sandbox.run_python`) | Trust Court → ◉ Behaviour Lens |
| N01 Trust Court | `GET /api/trust/samples`, `POST /api/trust/evaluate`, CLI `trust --sample pr-bulk --markdown` | `factory/trustcourt.py` | Trust Court app (dock, ⌘K) |
| N03 Reviewer Heat-Vision | `POST /api/review/heat` (also inside `/trust/evaluate`) | `factory/trustcourt.heat` | Trust Court → 🌡 Heat-Vision |
| N26 Code Tectonics | `GET /api/tectonics?min_support=&min_conf=&prefix=` | `factory/tectonics.py` | Code Tectonics (`viz/Strata.tsx`) |
| N25 Skill Passport | `POST /api/passport/issue`, `POST /api/passport/verify`, `GET /api/passport`, `GET /api/passport/{id}`, `GET /api/passport/{id}/qr.svg` | `factory/passport.py` | Skill Passport app; QR deep link `/os?passport=<id>` |
| N09 Swarm Arena | `POST /api/swarm/run` | `factory/swarm.py` | Swarm Arena app |

## Demo order for Director Mode (3 minutes)
1. Command Center: Evidence Bus shows live events (10 s)
2. Trust Court: AI-written PR → scales tip, Behaviour Lens ripples, Heat-Vision greys safe hunks, verdict stamp (60 s)
3. Swarm Arena: 3 agents race, collision shockwave, referee merges (30 s)
4. Injection Gauntlet + Slopsquat Shield (25 s)
5. Code Tectonics: hidden fault line → auto-generated task (25 s)
6. Skill Passport: issue, scan QR, verify offline; Private Vault seal at 0 B (30 s)

## Status
| Phase | Shipped | Deferred |
|---|---|---|
| 0 | Liquid Holo, ShaderBackdrop, motion tokens, FPS overlay, provenance popover, density key, sound cues, Evidence Bus, lazy-loaded apps | WebGPU path |
| 1 | N02, N01, N03 (shared `DiffViewer`), N26, N25, N09 thin — each with pytest, endpoint, UI, ⌘K/Launchpad entry | see below |

## Deferred (honest list)
- WebGPU path for ShaderBackdrop: WebGL2 is used everywhere; WebGPU detection is logged but not used yet.
- Memory / no-network sandbox limits: macOS does not support RLIMIT_AS reliably and has no unprivileged network
  namespace; CPU, file-size and core limits are enforced, network blocking is done at the Python level in Vault mode.
- N01 scales + verdict stamp are SVG + framer-motion springs rather than a physics engine (deliberate: no new dependency).
- N26 strata are an SVG cross-section over the WebGL2 `strata` shader instead of a full r3f 3D scene. Layers are
  equal-commit slices (bursty histories made equal-time slices unreadable). Ownership is trivial on a single-author repo.
- N25 card iridescence = WebGL2 `nebula` shader + CSS colour-dodge sheen; tilt follows the pointer (no gyro yet).
  The demo session plays the holder's submissions with a deterministic solver (marked `demo:<solver>` inside the signed
  credential); real submissions go through `submissions` on `/passport/issue`. The issuer key lives in
  `backend/data/passport_ed25519.pem` (gitignored, created on first use) — key rotation is not built.
- N09 is the thin version: 3 scripted agents that apply reference fixes, so it measures coordination only. Merges
  (`git merge-file`) and the final test run are real; agent durations are seeded and labelled simulated. Bolt and Cy
  are scripted to leave a note line at the top of files they edit — that is what makes same-file work collide. No
  semantic conflicts have appeared in the seed bundles (the scoreboard reports 0 honestly). Uses JSON, not SSE; the UI
  replays the referee timeline. Per-agent git worktrees and LLM agents are not built yet.
- Director Mode scenes for Phase 1 apps are not wired yet (planned with Phase 5).

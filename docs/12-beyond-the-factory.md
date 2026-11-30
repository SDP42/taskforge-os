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
| 0 | in progress | — |

## Deferred (honest list)
- WebGPU path for ShaderBackdrop: WebGL2 is used everywhere; WebGPU detection is logged but not used yet.
- Memory / no-network sandbox limits: macOS does not support RLIMIT_AS reliably and has no unprivileged network
  namespace; CPU, file-size and core limits are enforced, network blocking is done at the Python level in Vault mode.

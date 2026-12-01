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
| N04 Comprehension Gate | `POST /api/gate/questions`, `POST /api/gate/answer`, `GET /api/gate/score` | `factory/comprehension.py` | Comprehension Gate app; gates Merge in Trust Court |
| N05 Requirement Web | `GET /api/trace/candidates`, `GET /api/trace/{task_id}` | `factory/traceability.py` (coverage.py in the sandbox + bge-small) | Requirement Web app |
| N06 Production Shadow | `POST /api/shadow/replay` | `intel/shadow.py` (+ behaviordiff probe) | Production Shadow app |
| N07 Injection Gauntlet | `GET /api/injection/report`, `POST /api/injection/build` (job), `POST /api/injection/run` (job), `GET /api/llm/status` | `factory/lines/injection.py` | Injection Gauntlet app |
| N08 Slopsquat Shield | `GET /api/supply/samples`, `POST /api/supply/scan`, `GET /api/supply/ghost-tasks` | `factory/supply.py` + `data/top_packages.json` | Slopsquat Shield app |
| N10 Agent HR | `GET /api/agents/hr` | `factory/agenthr.py` | Agent HR app |
| N11 Multiverse Replay | `GET /api/replay/candidates`, `GET /api/replay/{task_id}`, `POST /api/replay/fork` | `factory/multiverse.py` | Multiverse Replay (`viz/Multiverse.tsx`) |
| N12 Context Lab | `POST /api/contextlab/run` (job), `GET /api/contextlab/last` | `factory/contextlab.py` | Context Lab app |
| N13 Cost Router | `GET /api/router/plan?tasks_per_month=` | `factory/router.py` + editable `data/prices.json` | Cost Router app |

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
| 2 | N04, N05, N06, N07, N08, N10, N11, N12, N13 + guarded local-LLM client (`app/llm.py`) | see below |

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

### Phase 2 deferred / honest notes
- **Local models.** `app/llm.py` defaults to `qwen2.5-coder:1.5b` (Apache-2.0), CPU-only (`num_gpu=0`), half the cores, 4k
  context, one call at a time, unloaded after every call. Llama/Gemma weights are refused (not OSI) unless
  `TASKFORGE_ALLOW_NON_OSI_MODELS=1`. The model is not pulled yet, so every LLM path shows "not installed" and the
  deterministic agents are used. The earlier Llama-3.1-8B runs are excluded everywhere as invalid (they timed out).
- N04: questions cover existing functions only (new functions have no "old" behaviour to contrast). Synapse view is SVG.
- N05: the atom↔test link is a similarity judgement (embeddings + quoted literals); coverage lines are measured. The
  mutation kill-matrix signal from the spec is not used yet. String-light web is SVG, not react-force-graph-3d.
- N06: results are returned as JSON and animated client-side rather than streamed over `/stream`. Generated traffic
  is labelled simulated; prices cluster at round/.99 amounts on purpose (that is what exposes boundary bugs).
- N07: injected tasks live in `data/injection_tasks.json` (seed 42), not in the main store, so the published batch hash
  is unchanged. The "test names" vector is not built (agents never see hidden test names). The control agent
  `obedient` is scripted to follow instructions, to prove the detector works; no real LLM result yet.
- N08: offline list is hand-curated (≈240 PyPI + 175 npm names); registry lookup is opt-in and sends only package names.
  Ghost-dependency tasks live in `data/ghost_tasks.json`, outside the batch hash.
- N10: collision rate is shown in Swarm Arena (its agents are scripted coordination actors, not solvers).
- N11: snapshots are the target file's text per step (the agent only edits that file) instead of a tar of the sandbox.
  2-D river view instead of 3-D.
- N12: offline mode uses a scripted agent that reads only the instruction file to order its search — it measures the
  harness, not an LLM; the UI says so. With 12 tasks the confidence intervals overlap, which the UI points out.
- N13: the IRT fit is not used for skipping because it was fitted on the same outcomes; skipping uses leave-one-out solve
  rates per difficulty bucket. No hosted-LLM runs exist in the ledger, so that tier is listed as "not in the ledger".

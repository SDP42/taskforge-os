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
| Phase 3 families | `GET /api/families`, `POST /api/families/build?line=` (job) | `factory/families.py` | Task Families app (one tab per family) |
| N14 Merge-Conflict Dojo | (families) | `factory/lines/mergeconflict.py` (real `git merge-file`) | zipper |
| N15 Flaky Test Doctor | `GET /api/families/flaky/{id}/stress?which=&k=` | `factory/lines/flaky.py` + `sales/tests/families/conftest.py` | ECG |
| N16 Pipeline Surgeon | `GET /api/families/pipeline/{id}/check?which=` | `factory/lines/pipeline_fix.py` + `engineering/devops/pipelines/check.py` | subway map |
| N17 Legacy Rosetta | (families) | `factory/lines/legacy.py` (AST downgrader) + `data/analytics/reports/` | Rosetta stone |
| N18 Data Pipeline Plumber | `GET /api/families/datapipe/{id}/flow?which=` | `factory/lines/datapipe.py` + `data/analytics/pipes/` | plumbing |
| N19 Accessibility Lens | `GET /api/families/a11y/{id}/render?which=` | `factory/lines/a11y.py` + `product/roadmap/ui/` | live lens |
| N20 Bharat Line | (families; `requirements.translations`) | `factory/lines/bharat.py` + `finance/ledger/bharat/` | language ribbon |
| N21 Breaking-Change Bounty | `GET /api/families/upgrade/{id}/tree` | `factory/lines/upgrade.py` + `operations/warehouse/vendor/geokit` | dependency cracks |
| N22 Hint Ladder + Rubber Duck | `GET /api/mentor/tasks`, `GET /api/mentor/hints/{task_id}`, `POST /api/mentor/duck`, `GET /api/mentor/starter/{task_id}` | `backend/app/factory/hints.py` | Mentor app |
| N23 Dev Anatomy | `GET /api/anatomy/subjects`, `GET /api/anatomy/{subject}` | `backend/app/factory/anatomy.py` | Dev Anatomy app |
| N24 Campus League | `GET /api/league`, `POST /api/league/team`, `POST /api/league/submit`, `POST /api/league/bots` (job) | `backend/app/league.py` (SQLite) | Campus League app |
| N27 Regression Vaccines | `GET /api/vaccines`, `POST /api/vaccines/vaccinate/{task_id}`, `GET /api/vaccines/check/{task_id}`, `GET /api/vaccines/immunity` | `backend/app/intel/vaccines.py` + `backend/data/antibodies.json` | Regression Vaccines app |
| N28 Vibe-Code Autopsy | `GET /api/autopsy/targets`, `GET /api/autopsy/scan`, `GET /api/autopsy/report.pdf` | `backend/app/factory/autopsy.py` + `backend/samples/vibe-shop/` | Vibe-Code Autopsy app |
| N29 Doc Rings | `GET /api/docs/rot` | `backend/app/factory/docrot.py` | Doc Rings app |
| N30 Explain-This-Fix Podcast | `GET /api/podcast/sources`, `GET /api/podcast/{kind}/{sid}` (`?polish=true`), `POST /api/podcast/verdict` | `backend/app/factory/narrate.py` | Explain-This-Fix Podcast app |
| N31 Private Vault | `GET /api/vault`, `POST /api/vault`, `POST /api/vault/selftest`, `GET /api/vault/export` (`?details=true`), `POST /api/vault/verify`; header `X-TaskForge-Vault` on every response | `backend/app/vault.py` (+ guard in `factory/sandbox.py`, cloud-solver refusal in `factory/solvers.py`) | Private Vault app |
| Director Mode (U7) | — (frontend; key **G**, View menu, ⌘K, or `/os?director=hero` / `/os?director=all`) | `frontend/src/os/Director.tsx`, `frontend/src/os/directorScenes.ts` | 3-minute tour (8 scenes) · every-app tour (one scene per window) |
| Landing flywheel | `GET /api/flywheel` | `backend/app/flywheel.py` | `frontend/src/landing/Flywheel.tsx` (landing section “05½ — The flywheel”) |
| Reproduce everything | CLI `python -m app.cli reproduce [--quick] [--track1]`, `./reproduce.sh` | `backend/app/reproduce.py` | writes `docs/reproduce-report.md` |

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
| 4 | N22, N23, N24, N27, N28, N29 — each with pytest, endpoint(s), app and signature view | see below |
| 5 | N30, N31 — each with pytest, endpoint(s), app and signature view · Director Mode (every app has a scene) · landing flywheel from real counts · reproduce-everything script | see below |
| 3 | N14–N21: 26 gate-validated tasks (3+2+4+3+4+4+4+2); oracle solves all, null solves none; base seed-42 batch hash unchanged; `extended_batch_hash` reproducible | see below |

## Deferred (honest list)
- WebGPU path for ShaderBackdrop: WebGL2 is used everywhere; WebGPU detection is logged but not used yet.
- Memory / no-network sandbox limits: macOS does not support RLIMIT_AS reliably and has no unprivileged network
  namespace; CPU, file-size and core limits are enforced, network blocking is done at the Python level in Vault mode
  (N31: socket `connect`/`connect_ex` + `getaddrinfo` wrappers in the API process and in every sandboxed child).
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

### Phase 3 notes (task families)
- **Batch hash.** Family tasks are stored with the rest but recorded separately in the manifest (`families`), and
  `extended_batch_hash` = sha256(base batch hash + sorted family content hashes). The original seed-42 batch hash is
  byte-identical: family code lives in sub-packages (the original scanners read top-level modules only) and family tests
  live in `tests/families/`, which are kept out of the original lines' pass-to-pass lists.
- **Every family task** passed the normal gate (starter fails ≥1 test, reference passes the full suite) and an
  oracle/null evaluation (oracle solves, null does not); several have an extra family check (recorded on the task).
- N14: only the textual-conflict variant; the "clean merge but tests fail" and rename-vs-edit variants are not built.
- N15: two flakiness kinds (order, unseeded randomness). Timing/race flakiness is not built. Flakiness is made
  reproducible by a seeded reverse-order harness so the normal gate is deterministic; the 30× stress runs both orders.
- N16: actionlint / hadolint / terraform are not installed, so the offline PyYAML checker is the verifier. No Terraform.
- N17: one module, three kinds (format, loops, both); the AST downgrader covers f-strings and index loops only.
- N18: DuckDB is not used — sqlite3 from the standard library covers the SQL variant. No pandas.
- N19: a Python subset of axe-core rules (not axe-core itself, not jsdom). The lens filters are approximate.
- N20: translations are fixed templates written without native-speaker review; no per-language solver runs yet.
- N21: the bumped library versions are hand-written (not produced by AST rewrites); the dependency view is static (AST).
- Each family ships 2–4 seed tasks (the brief's minimum is 1–2; the 4+ target is met for pipeline, datapipe, a11y, bharat).

### Try it (these examples are executed by Doc Rings in the sandbox)

```python
>>> from app.factory.supply import distance
>>> distance("pandsa", "pandas")
1
>>> from app.factory.hints import XP_MAX, XP_COST
>>> XP_MAX - sum(XP_COST[:2])
85
```

### Phase 4 notes (people & health)
- N22: hints and duck questions are deterministic templates built from the reference diff and real failure output; no
  LLM polish yet. The duck is an original SVG drawing. The “3D mountain” is a 2-D SVG.
- N23: muscles group the shared skill tags (every tag in the store maps to one); strength is a smoothed solve rate on
  the logit scale, not a full per-skill IRT fit. Colours are relative to the subject (numbers stay absolute). The body is
  a 2-D procedural figure with a front/back flip rather than an r3f model.
- N24: storage is SQLite (`backend/data/league.sqlite`, gitignored); the demo season's bot teams (Reverter-3/10/30) are
  labelled as bots and play real sandboxed runs. Copy detection compares added-line shingles on equivalent slots.
- N27: antibodies are created on request (or in bulk), not yet automatically on every HITL approval. In the pricing demo
  the antibodies duplicate what existing tests already catch, so immunity before = after — the view shows that honestly;
  their value is the incident check (4 of 8 later pricing incidents would have been caught).
- N28: Python folders only; mutation strength is a sample of up to 8 single-token mutants; secret detection is token
  shapes + entropy (values are masked in output). “Send to factory” uses the existing repo importer; not wired from the UI.
- N29: endpoints, paths, links, CLI commands and Python blocks are checked, and `>>>` examples are executed with doctest
  in the sandbox (the examples above are run on every scan); docstring-vs-signature drift is not checked. It currently
  flags two files named in `docs/11` that were never built.

### Phase 5 notes (platform)
- N30: scripts are deterministic templates from the evidence (reference diff, recorded failure output, validation
  counts, antibody witness, Trust Court reasons and heat). Episodes run about 1–1.5 minutes, shorter than the 2–4 minute
  target, because the templates say only what the data supports. `?polish=true` rewrites lines with the local model;
  a rewritten line is kept only if every number and identifier survives (fact guard), else the template line stays.
  Voices are the browser's SpeechSynthesis voices (Host and Engineer get different voices/pitch); no local TTS engine.
  Trust Court episodes for the sample PRs run the court once per PR source and cache the result in memory.
- N31: enforcement is in-process (Python socket wrappers), not an OS firewall: a child process that does not run Python
  (for example `curl` started from a test) is not covered by the guard; the sandbox already strips PATH to `/usr/bin:/bin`.
  The counter counts refused attempts in the API process; children report theirs as test failures / probe output.
  "0 B egress" is by construction (refused before any bytes are written), not measured at the network interface.
  Exports are signed with the N25 issuer key; the scrubber is regex-based (emails, Indian/international phone numbers,
  PAN/GSTIN-like ids, IPv4, token shapes, secret assignments).
- Director Mode: the 3-minute tour has hand-written captions and presses each app's own buttons at fixed times
  (Trust Court picks the wholesale PR and brings it to court, Swarm releases, Gauntlet runs, Slopsquat scans, Passport
  signs and verifies, Vault seals, self-tests and reopens). The every-app tour gives the other windows a 7-second scene
  captioned with the app's description and no button presses. The camera is a CSS push-in on the desktop (no 3-D path);
  reduced-motion turns it off. Timings are fixed, but scenes that call the backend (Trust Court) show results when the
  run finishes, so the footage is identical only on similar hardware. A hidden browser tab pauses the tour.
- Flywheel: every stage is counted from files the features write (task store, run ledger, Evidence Bus log, passports,
  antibodies, Agent HR profiles). Those files are runtime state and gitignored, so a fresh clone shows small numbers.
  The bus log also contains events written by the test suite.
- Reproduce: steps are backend tests, seed-42 repeatability (full mode regenerates the batch and compares it with the
  published `batch_hash`; quick mode generates a small batch twice), oracle 100% / null 0% (full: every validated task;
  quick: 20), feature checks (Trust Court verdicts, podcast determinism, Vault egress block + signed export, doc
  freshness, flywheel), frontend build, and optionally `python -m taskfactory repeat`. It writes nothing into the task store
  or run ledger.
- Found while building the reproduce script: the batch hash depends on whether imported repos (Repo Importer) are
  registered, because the RAG index behind each requirement's “related” field covers every registered department.
  Fixed (3 Dec 2026): the shared index covers only the seed departments (`BUILTIN_DEPARTMENTS`); each imported repo
  gets its own index, so importing a repo no longer changes the batch hash (`tests/test_rag_isolation.py`).


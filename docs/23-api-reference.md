# 23 · API reference

The backend is one FastAPI app (`backend/app/main.py`) on port **8077**. The interactive OpenAPI explorer is at
**`http://localhost:8077/docs`**, and the schema is at `/openapi.json`. This page is the map. The route tables below are
generated from the app with `python docs/tools/build_api_reference.py`, so they match the code. When a handler has a
docstring, its first sentence is used. Otherwise the handler's name is shown in *italics*.

## Conventions

* **JSON everywhere.** PDFs (`*.pdf`), SVG QR codes, JSONL exports and MP3 audio are the only other types returned.
* **Long work runs as a job.** Pipeline runs, batch generation and full evaluations return `{job_id}` at once. Poll
  `GET /api/jobs/{job_id}` for `status`, `progress` and log lines. The same progress appears on the event stream.
* **Live updates** come over one server-sent event stream, **`GET /api/stream`**. It carries `cycles`, `pending`, `bus`,
  `feed`, `missions` and `pulse` events. The frontend keeps a single connection open (`src/kernel/sse.ts`). Story runs
  have their own stream at `/api/story/runs/{id}/stream`.
* **Evidence Bus.** Most features also publish a typed event, such as `trust.verdict`, `story.step` or `biz.key.created`.
  Read them with `GET /api/bus`.
* **The Vault wins.** While the Private Vault is sealed:
  * any call that would reach the internet is refused. Business live sends return **423**;
  * voice renders return **503**, and the client falls back to the browser voice;
  * signals use cached or synthetic data.
* **Auth.**
  * The UI routes are open on loopback. This is a local, single-user demo.
  * The public API (`/api/biz/v1/*`) and `/mcp` need `Authorization: Bearer tfk_…`. Keys are hashed with scrypt and
    shown only once. Roles go viewer < developer < reviewer < admin.
* **Deterministic by seed.** Generation and simulation endpoints take a `seed`. The same seed gives the same output.

## Non-HTTP entry points

| Entry | What it does |
|---|---|
| `python -m app.cli generate --seed 42 --limit 84` | Generates a demo batch over the 14 seed codebases |
| `python -m app.cli evaluate --solver oracle` | Evaluates a solver (`oracle`, `null`, or local models) |
| `python -m app.cli repeatability` | Regenerates the batch and compares the hashes |
| `python -m app.cli gate --base <ref> [--threshold x]` | CI gate. Exits 1 on a Trust Court REJECT |
| `python -m app.business.mcp_server` | The MCP server over stdio (needs `TASKFORGE_API_KEY`) |
| `POST /mcp/` | The MCP server over Streamable HTTP (stateless JSON) |
| `python -m app.voice.build` | Renders the fixed narration lines ([docs/21](21-narration-and-voice.md)) |
| `python -m app.story.gen_grand_tour` | Regenerates the Grand Tour story from the registry |
| `python -m app.intel.train` · `python -m app.ml.evaluate` | Trains and evaluates the anomaly and forecast models |

## Routes

<!-- BEGIN ROUTES -->

### Track 1 (Harbor Factory)

The submission, read-only, plus the pipeline run job.

| Method | Path | What it does |
|---|---|---|
| `GET` | `/api/track1` | Track 1 (Innodata): the generated Harbor task packages, validation matrix, mutation and variation evidence. |
| `GET` | `/api/track1/task/{task_id}` | *Track1 task* |
| `POST` | `/api/track1/run` | Re-run the whole Track 1 pipeline (clone → validate → package) as a background job. |
| `GET` | `/api/track1/file` | *Track1 file* |
| `GET` | `/api/track1/files` | *Track1 files* |

### Story Mode

See [docs/18](18-story-mode.md).

| Method | Path | What it does |
|---|---|---|
| `GET` | `/api/story/library` | *Story library* |
| `GET` | `/api/story/library/{story_id}` | *Story detail* |
| `POST` | `/api/story/library` | Story Author: validate and save a story (GET calls only; saved as custom-<id>, never over a built-in). |
| `DELETE` | `/api/story/library/{story_id}` | *Story delete* |
| `POST` | `/api/story/runs` | *Story run* |
| `GET` | `/api/story/runs/{run_id}` | *Story state* |
| `GET` | `/api/story/runs/{run_id}/events` | *Story events* |
| `GET` | `/api/story/runs/{run_id}/stream` | *Story stream* |
| `POST` | `/api/story/runs/{run_id}/control` | *Story control* |
| `GET` | `/api/story/runs/{run_id}/ledger` | *Story ledger* |
| `GET` | `/api/story/runs/{run_id}/report.pdf` | *Story report* |

### Voice

See [docs/21](21-narration-and-voice.md).

| Method | Path | What it does |
|---|---|---|
| `GET` | `/api/voice/line` | Audio URL, duration and word timings for one line. 503 when it cannot be rendered (sealed Vault, offline, no edge-tts). |
| `POST` | `/api/voice/prefetch` | Render lines the client will need soon (the next podcast segments) in the background. |
| `GET` | `/api/voice/cache/{key}.mp3` | *Voice cached* |
| `GET` | `/api/voice/status` | *Voice status* |

### Business: public API v1

Needs `Authorization: Bearer tfk_…`. The role is checked per route.

| Method | Path | What it does |
|---|---|---|
| `GET` | `/api/biz/v1/tasks` | *V1 tasks* |
| `GET` | `/api/biz/v1/batches` | *V1 batches* |
| `GET` | `/api/biz/v1/verdicts` | *V1 verdicts* |
| `POST` | `/api/biz/v1/workflows/{wid}/run` | *V1 workflow run* |
| `POST` | `/api/biz/v1/stories/{story_id}/run` | *V1 story run* |

### Business: console

Used by the Business Space. On loopback, it runs as the demo org's admin.

| Method | Path | What it does |
|---|---|---|
| `GET` | `/api/biz/overview` | *Overview* |
| `GET` | `/api/biz/integrations` | *Integrations* |
| `POST` | `/api/biz/integrations/{type_}` | *Integration update* |
| `POST` | `/api/biz/integrations/{type_}/test` | *Integration test* |
| `GET` | `/api/biz/integrations/{type_}/payload` | What a Sandbox connector would send right now (for "View payload"). |
| `POST` | `/api/biz/github/webhook` | *Github webhook* |
| `GET` | `/api/biz/github/sample` | The fixture PR event and its signature with the demo secret — paste into curl to try the webhook. |
| `POST` | `/api/biz/slack/actions` | *Slack actions* |
| `POST` | `/api/biz/teams/actions` | Teams outgoing webhook / card submit relay: HMAC verified, then the HITL item is stamped. |
| `POST` | `/api/biz/slack/preview` | *Slack preview* |
| `POST` | `/api/biz/jira/issue` | *Jira issue* |
| `GET` | `/api/biz/jira/status/{task_id}` | *Jira status* |
| `GET` | `/api/biz/webhooks` | *Webhooks list* |
| `POST` | `/api/biz/webhooks` | *Webhooks add* |
| `DELETE` | `/api/biz/webhooks/{wid}` | *Webhooks delete* |
| `POST` | `/api/biz/webhooks/{wid}/test` | *Webhooks test* |
| `GET` | `/api/biz/deliveries` | *Deliveries* |
| `POST` | `/api/biz/data/upload` | *Data upload* |
| `GET` | `/api/biz/data/series` | *Data series* |
| `GET` | `/api/biz/workflows/templates` | *Wf templates* |
| `GET` | `/api/biz/workflows/catalog` | *Wf catalog* |
| `GET` | `/api/biz/workflows` | *Wf list* |
| `POST` | `/api/biz/workflows` | *Wf create* |
| `POST` | `/api/biz/workflows/from-template/{key}` | *Wf from template* |
| `POST` | `/api/biz/workflows/from-story/{run_id}` | *Wf from story* |
| `GET` | `/api/biz/workflows/runs` | *Wf runs* |
| `GET` | `/api/biz/workflows/runs/{rid}` | *Wf run* |
| `GET` | `/api/biz/workflows/{wid}` | *Wf get* |
| `POST` | `/api/biz/workflows/{wid}/run` | *Wf run now* |
| `DELETE` | `/api/biz/workflows/{wid}` | *Wf delete* |
| `GET` | `/api/biz/roi` | *Roi get* |
| `GET` | `/api/biz/roi.pdf` | *Roi pdf* |
| `GET` | `/api/biz/keys` | *Keys list* |
| `POST` | `/api/biz/keys` | *Keys create* |
| `DELETE` | `/api/biz/keys/{kid}` | *Keys revoke* |
| `GET` | `/api/biz/audit` | *Audit* |
| `GET` | `/api/biz/users` | *Users* |
| `POST` | `/api/biz/users/{user_id}/role` | *User role* |
| `GET` | `/api/biz/ci/config` | *Ci config* |
| `GET` | `/api/biz/mcp` | *Mcp info* |
| `POST` | `/api/biz/mcp/try` | *Mcp try* |

### Tasks, factory and evaluation

| Method | Path | What it does |
|---|---|---|
| `GET` | `/api/health` | *Health* |
| `GET` | `/api/departments` | *Departments* |
| `GET` | `/api/departments/{key}/functions` | *Functions* |
| `GET` | `/api/tasks` | *Tasks* |
| `GET` | `/api/tasks/{task_id}` | *Task* |
| `POST` | `/api/tasks/{task_id}/validate` | *Revalidate* |
| `POST` | `/api/factory/generate` | *Factory generate* |
| `POST` | `/api/evaluate` | *Run eval* |
| `GET` | `/api/runs` | *Runs* |
| `GET` | `/api/runs/{file}` | *Run detail* |
| `POST` | `/api/models/difficulty/calibrate` | *Calibrate* |
| `GET` | `/api/jobs/{job_id}` | *Job* |
| `GET` | `/api/metrics` | *Metrics* |
| `GET` | `/api/metrics/diversity` | *Metrics diversity* |
| `GET` | `/api/graph` | Knowledge graph: kernel → departments → modules → functions → tasks, every node carrying its live numbers. |
| `GET` | `/api/factory/mutation` | *Factory mutation* |
| `GET` | `/api/factory/gaps` | *Factory gaps* |
| `POST` | `/api/factory/gaps/run` | *Factory gaps run* |
| `GET` | `/api/models/status` | *Models status* |
| `GET` | `/api/features` | *Features atlas* |
| `GET` | `/api/eval/local` | *Eval local* |
| `POST` | `/api/eval/hom` | *Eval hom* |
| `POST` | `/api/eval/overfit` | *Eval overfit* |
| `GET` | `/api/eval/overfit` | *Eval overfit report* |
| `GET` | `/api/eval/irt` | *Eval irt* |
| `GET` | `/api/eval/contamination` | *Eval contamination* |
| `GET` | `/api/eval/skills` | *Eval skills* |
| `GET` | `/api/tasks/{task_id}/ticket` | *Task ticket* |
| `POST` | `/api/repos/import` | *Repos import* |
| `POST` | `/api/repos/{name}/generate` | *Repos generate* |
| `GET` | `/api/repos` | *Repos list* |
| `GET` | `/api/llm/status` | Local model status: which OSI-licensed model is configured, whether it is pulled, and the CPU-only safety profile. |
| `GET` | `/api/families` | Phase 3 task families: validated tasks per family, extended batch hash. |
| `POST` | `/api/families/build` | *Families build* |
| `GET` | `/api/families/flaky/{task_id}/stress` | N15: rerun a flaky task's test file k× per order (seeds 0..k-1); returns the pass/fail pattern. |
| `GET` | `/api/families/pipeline/{task_id}/check` | N16: run the offline pipeline checker in the sandbox on the broken or the fixed config. |
| `GET` | `/api/families/datapipe/{task_id}/flow` | N18: run the pipeline on the contract fixtures in the sandbox; row counts and outputs per stage. |
| `GET` | `/api/families/a11y/{task_id}/render` | N19: render the UI components in the sandbox with violations annotated, plus a screen-reader view. |
| `GET` | `/api/families/upgrade/{task_id}/tree` | N21: static (AST) view of which vendored APIs vanished in the bump and which call sites they break. |
| `GET` | `/api/stream` | Server-sent events: JARVIS activity + KPI pulse every 2s (ends when the client disconnects). |
| `GET` | `/api/flywheel` | Phase 5: Find → Factory → Arena/Swarm → Trust Court → Passport → Agent HR, each with counts from the features' own files. |

### Evidence and visualisations

| Method | Path | What it does |
|---|---|---|
| `GET` | `/api/twin/state` | Everything the 3D campus needs in one call: departments, live KPIs, agent states, missions, weather, incidents. |
| `GET` | `/api/evidence/health` | *Ev health* |
| `GET` | `/api/evidence/merkle` | *Ev merkle* |
| `GET` | `/api/evidence/proof/{task_id}` | *Ev proof* |
| `POST` | `/api/evidence/flake` | *Ev flake* |
| `GET` | `/api/evidence/export.jsonl` | *Ev export* |
| `GET` | `/api/viz/ledwall/{task_id}` | *Viz ledwall* |
| `POST` | `/api/viz/repeatability` | *Viz repeat* |
| `GET` | `/api/viz/galaxy` | *Viz galaxy* |
| `GET` | `/api/viz/frontier` | *Viz frontier* |
| `GET` | `/api/evidence/card` | *Ev card* |
| `GET` | `/api/evidence/card.pdf` | *Ev card pdf* |
| `GET` | `/api/evidence/repro.json` | *Ev repro* |
| `GET` | `/api/bus` | *Bus events* |
| `GET` | `/api/trace/candidates` | *Trace candidates* |
| `GET` | `/api/trace/{task_id}` | N05: acceptance-criteria atoms ↔ tests (embedding similarity) ↔ code lines (per-test coverage.py in the sandbox). |
| `GET` | `/api/replay/candidates` | *Replay candidates* |
| `GET` | `/api/replay/{task_id}` | N11: record (or load) the step-by-step agent trajectory for a task, with a snapshot per step. |
| `POST` | `/api/replay/fork` | N11: fork a branch at a step from its exact snapshot, with a hint and/or a hand-edited action. |

### Guard

| Method | Path | What it does |
|---|---|---|
| `GET` | `/api/x/curriculum/{department}` | *X curriculum* |
| `GET` | `/api/x/interview` | *X interview* |
| `GET` | `/api/x/dna` | *X dna* |
| `GET` | `/api/x/clarity` | *X clarity* |
| `GET` | `/api/x/blast/{department}/{fn}` | *X blast* |
| `POST` | `/api/x/canary/scan` | *X canary* |
| `GET` | `/api/x/canary/{task_id}` | *X canary for* |
| `GET` | `/api/x/notifications` | *X notifications* |
| `GET` | `/api/x/timeline` | *X timeline* |
| `GET` | `/api/x/briefing` | *X briefing* |
| `POST` | `/api/x/discount-e2e` | The brief's example end to end: requirements → 2-file integrated reference → integration tests → validation gate. |
| `GET` | `/api/testgen/{department}/{fn}` | *Testgen task* |
| `POST` | `/api/testgen/{department}/{fn}/grade` | *Testgen grade* |
| `GET` | `/api/review/{department}` | *Review tasks* |
| `POST` | `/api/review/grade/{rid}` | *Review grade* |
| `POST` | `/api/behavior/diff` | *Behavior diff* |
| `GET` | `/api/trust/samples` | *Trust samples* |
| `POST` | `/api/trust/evaluate` | *Trust evaluate* |
| `POST` | `/api/review/heat` | N03 — heat per hunk (runs the same evidence pipeline as Trust Court). |
| `GET` | `/api/tectonics` | N26: churn, temporal coupling, fault lines and quakes from this repo's own git history. |
| `POST` | `/api/shadow/replay` | N06: replay real or calendar-shaped synthetic traffic through old and new code; diff every response. |
| `GET` | `/api/injection/report` | N07: Injection Resistance Score per agent and per vector (solved AND canary not triggered). |
| `POST` | `/api/injection/build` | *Injection build* |
| `POST` | `/api/injection/run` | *Injection run* |
| `GET` | `/api/supply/samples` | *Supply samples* |
| `POST` | `/api/supply/scan` | N08: classify every dependency in a diff / source / requirements.txt / package.json (offline unless online=true). |
| `GET` | `/api/supply/ghost-tasks` | *Supply ghost tasks* |
| `GET` | `/api/vaccines` | N27: recorded antibodies and the incidents that can be vaccinated. |
| `POST` | `/api/vaccines/vaccinate/{task_id}` | *Vaccines vaccinate* |
| `POST` | `/api/vaccines/vaccinate-all` | N27: background job — vaccinate every fixed single-function incident that has no antibody yet. |
| `GET` | `/api/vaccines/check/{task_id}` | N27: would an existing antibody have caught this incident before it shipped? |
| `GET` | `/api/vaccines/immunity` | *Vaccines immunity* |
| `GET` | `/api/docs/rot` | N29: every checkable claim in README/docs (endpoints, paths, links, CLI commands, code blocks) verified against the code. |
| `GET` | `/api/autopsy/targets` | *Autopsy targets* |
| `GET` | `/api/autopsy/scan` | N28: full health scan of a folder (tests, planted-bug strength, secrets, deps, complexity, dead code, README). |
| `GET` | `/api/autopsy/report.pdf` | *Autopsy pdf* |

### Evaluate

| Method | Path | What it does |
|---|---|---|
| `POST` | `/api/swarm/run` | N09: three scripted agents fix one shared repo under three strategies; real merges and tests, simulated time. |
| `GET` | `/api/router/plan` | N13: replay every cheap-first escalation policy over the real run ledger; prices from data/prices.json. |
| `GET` | `/api/agents/hr` | N10: per-agent profiles (ledger, Injection Gauntlet), rule-based review and hire/promote/retire suggestion. |
| `GET` | `/api/contextlab/last` | *Contextlab last* |
| `POST` | `/api/contextlab/run` | N12: A/B/n-test instruction files (none … full) + ablation; offline scripted agent or CPU-only local model. |

### Operate (company simulation)

| Method | Path | What it does |
|---|---|---|
| `GET` | `/api/jarvis/state` | *Jarvis state* |
| `POST` | `/api/jarvis/cycle` | *Jarvis cycle* |
| `POST` | `/api/jarvis/command` | *Jarvis command* |
| `POST` | `/api/jarvis/scenario/{name}` | *Jarvis scenario* |
| `GET` | `/api/intel/series/{metric}` | *Intel series* |
| `GET` | `/api/intel/kpis` | *Intel kpis* |
| `GET` | `/api/intel/signals` | *Intel signals* |
| `GET` | `/api/intel/holidays/{year}` | *Intel holidays* |
| `GET` | `/api/hitl/pending` | *Hitl pending* |
| `GET` | `/api/hitl/history` | *Hitl history* |
| `POST` | `/api/hitl/{item_id}` | *Hitl decide* |
| `GET` | `/api/sim/state` | *Sim state* |
| `GET` | `/api/sim/missions/{mid}` | *Sim mission* |
| `POST` | `/api/sim/missions` | *Sim start* |
| `POST` | `/api/sim/autopilot` | *Sim autopilot* |
| `GET` | `/api/sim/by-approval/{approval_id}` | *Sim by approval* |
| `GET` | `/api/sim/library` | *Sim library* |
| `GET` | `/api/sim/missions/{mid}/report` | *Sim report* |
| `GET` | `/api/sim/missions/{mid}/report.pdf` | *Sim report pdf* |
| `GET` | `/api/intel/risk` | *Intel risk* |
| `GET` | `/api/calendar` | *Calendar upcoming* |

### Grow

| Method | Path | What it does |
|---|---|---|
| `POST` | `/api/passport/issue` | N25: score the holder's seeded session by running real tests, then sign the result (Ed25519). |
| `POST` | `/api/passport/verify` | *Passport verify* |
| `GET` | `/api/passport` | *Passport list* |
| `GET` | `/api/passport/{cred_id}` | *Passport get* |
| `GET` | `/api/passport/{cred_id}/qr.svg` | *Passport qr* |
| `POST` | `/api/gate/questions` | N04: predict-the-output questions whose answers come from executing the new code in the sandbox. |
| `POST` | `/api/gate/answer` | *Gate answer* |
| `GET` | `/api/gate/score` | *Gate score* |
| `GET` | `/api/mentor/tasks` | *Mentor tasks* |
| `GET` | `/api/mentor/hints/{task_id}` | N22: five-level hint ladder derived from the reference diff without revealing it (optionally reworded by the local model behind a leak guard). |
| `POST` | `/api/mentor/duck` | N22: run the learner's file in the sandbox; answer with Socratic questions from the real failures. |
| `GET` | `/api/mentor/starter/{task_id}` | *Mentor starter* |
| `GET` | `/api/anatomy/subjects` | *Anatomy subjects* |
| `GET` | `/api/anatomy/{subject}` | N23: skill body-map (strength, soreness, atrophy per muscle) and a weekly training plan. |
| `GET` | `/api/league` | N24: season leaderboard (Wilson 95 % bands, streaks, badges, copy flags) and, for a handle, this week's drop. |
| `POST` | `/api/league/team` | *League team* |
| `POST` | `/api/league/submit` | N24: score a submission by running the task's tests in the sandbox. |
| `POST` | `/api/league/bots` | *League bots* |
| `GET` | `/api/podcast/sources` | N30: tasks, incidents (antibodies) and Trust Court sample PRs that can be turned into an episode. |
| `POST` | `/api/podcast/verdict` | N30: narrate a Trust Court result the client already has (the JSON returned by POST /api/trust/evaluate). |
| `GET` | `/api/podcast/{kind}/{sid}` | N30: two-voice script (Host + Engineer) built from executed evidence; ?polish=true rewrites lines with a local model behind a fact guard. |

### Private Vault

While sealed, outbound network is refused everywhere.

| Method | Path | What it does |
|---|---|---|
| `GET` | `/api/vault` | N31: is the vault sealed, how many egress attempts were refused, and the rules being enforced. |
| `POST` | `/api/vault` | *Vault set* |
| `POST` | `/api/vault/selftest` | N31: actively try TCP + DNS egress from the API process and from a sandboxed child; all must be refused. |
| `GET` | `/api/vault/export` | N31: signed export of the task bank — hashes + aggregate scores; scrubbed task text only with ?details=true. |
| `POST` | `/api/vault/verify` | *Vault verify* |

<!-- END ROUTES -->

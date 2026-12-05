# 03 · Architecture

TaskForge has two halves that share one idea: **a coding task is only worth something if running code proves it.**

1. **The Track 1 factory** (`taskfactory/`). A standalone, standard-library Python pipeline that turns pallets/click
   into Harbor 0.25 task packages. It needs no server and no UI. Its output is `submission/`.
2. **TaskForge OS** (`backend/` + `frontend/`). The control room. It runs and inspects the factory, then uses
   execution-verified tasks for more than benchmarking:
   - judging agents;
   - gating AI pull requests;
   - immunising against incidents;
   - training people.

## System overview

```mermaid
flowchart TB
    subgraph T1["taskfactory/  (Track 1 deliverable)"]
        BP[blueprints.py<br/>11 parametric features] --> PL[pipeline.py<br/>baseline · novelty · derive · mutants · package]
        PR[propose.py<br/>model-proposed tasks] --> PL
        PL --> HB[Harbor 0.25 in Docker<br/>nop / oracle matrix]
        PL --> SUB[(submission/<br/>tasks · variants · evidence)]
        HB --> SUB
    end

    subgraph BE["backend/  FastAPI :8077"]
        API[/api · /api/biz · /api/story · /api/voice · /mcp/]
        FAC[app/factory<br/>demo task lines · Trust Court · Slopsquat · Swarm · Passport…]
        INT[app/intel<br/>JARVIS · signals · forecasts · risk · vaccines · shadow]
        STO[app/story<br/>conductor · YAML stories · recordings]
        VOI[app/voice<br/>edge-tts render · cache]
        BIZ[app/business<br/>connectors · workflows · keys · ROI · MCP]
        BUS((Evidence Bus))
        VAULT{{Private Vault<br/>egress guard}}
        API --> FAC & INT & STO & VOI & BIZ
        FAC & INT & STO & BIZ --> BUS
        VOI -.-> VAULT
        BIZ -.-> VAULT
        INT -.-> VAULT
    end

    subgraph FE["frontend/  React 18 + Vite :5173"]
        REG[kernel/registry.ts<br/>61 apps · 8 Spaces]
        SH[shell/<br/>Floor · Rail · Anvil · Spotlight · Story Player]
        APPS[os/apps · os/viz]
        NAR[voice/narrator.ts<br/>audio graph · captions]
        REG --> SH --> APPS
        SH --> NAR
    end

    SUB -- read-only /api/track1 --> API
    API -- REST + SSE /api/stream --> FE
    STO -- SSE story events --> SH
    NAR -- /voice/*.mp3 · /api/voice/line --> VOI
```

## The Track 1 factory

| Module | Role |
|---|---|
| `blueprints.py` | 11 parametric features for click. Each has variants, a reference implementation, hidden tests and an instruction template. |
| `edits.py` | Anchored find/replace edits (`replace_once`). They fail loudly instead of applying a fuzzy diff. |
| `pipeline.py` | The stages: prepare → environment → baseline → novelty → generate → derive → mutants → package → pre-flight → `harbor lint` → `harbor run` → batch hash. |
| `gates.py` | Failure cases. Defective candidates must be rejected, and cheating agents must score 0. |
| `sweep.py` | Validates every variant, then runs a cross-variant behaviour check. |
| `evaluate.py` | Runs AI agents through Harbor. Defaults to local Ollama. |
| `propose.py` | Model-proposed tasks, judged by the same gates plus scope, grounding and quality. |
| `report.py` | Rebuilds `EVIDENCE.md` and `TASKS.md` from `submission/evidence/`. |
| `judge.sh`, `docker/` | The standard container judges use. It shares the host's Docker socket so Harbor can start task containers. |

The full design, including assumptions and limitations, is in [13 · Technical explanation](13-technical-explanation.md).

## The backend

One FastAPI process. Long work runs in a small job system (`app/jobs.py`). Live state reaches the UI over a single
server-sent event stream. Background loops run only while a UI is connected.

| Package | What it holds |
|---|---|
| `app/api/` | `/api` routes for the OS (`routes.py`) and the read-only Track 1 file API (`judge.py`) |
| `app/factory/` | The **demo** factory over 14 synthetic department codebases (`seed_codebases/`). Task lines: `lines/` holds excavation, mutation, blueprints and the Phase 3 families. Also the sandbox, validator, difficulty, diversity and RAG, plus every analysis tool behind the Guard, Evaluate and Grow apps. |
| `app/intel/` | The company simulation: signals (weather, news, FX, holidays), anomaly detection, forecasts, JARVIS orchestration, human-in-the-loop approvals, ₹ risk, regression vaccines and production shadow traffic |
| `app/story/` | The Story Mode conductor, YAML stories and compact recordings. See [docs/18](18-story-mode.md). |
| `app/voice/` | Neural narration: render, static manifest, on-demand cache. See [docs/21](21-narration-and-voice.md). |
| `app/business/` | `/api/biz`: a SQLite store, connectors, the workflow engine, ROI, the public API v1 and the MCP server. See [docs/17](17-business-integration.md). |
| `app/bus.py` | The Evidence Bus: one typed event timeline from every feature |
| `app/vault.py` | The Private Vault. While sealed, it refuses outbound network in the API and in every sandbox, and makes signed, hash-only exports. |
| `app/evidence.py`, `reports.py` | Merkle proofs, evidence health, PDF reports |

The **demo factory** is separate from Track 1. Its 14 codebases are synthetic and exist to drive the live screens:
84 tasks at seed 42, oracle 100 % and null 0 %.

## The frontend

| Folder | What it holds |
|---|---|
| `src/kernel/` | `registry.ts` (the single list of apps), the window manager, the SSE store, `usePoll`, intents, the Story client |
| `src/shell/` | The OS shell: Floor (all apps as live tiles), Rail, Anvil bar, Spotlight (⌘K), Inspector, AppFrame, Story Player |
| `src/os/apps/`, `src/os/viz/` | The 61 apps (Business apps in `apps/biz/`) |
| `src/design/` | Foundry tokens and skins, self-hosted fonts, primitives such as Plate, Metric, DataTable and StampButton |
| `src/voice/` | Narrator, captions, voice chip, live-feature lines |
| `src/landing/`, `src/twin/`, `src/three/` | The landing page, the full-screen campus, the 3D scenes |

Everything that lists apps is generated from the registry: the Floor, the launcher, ⌘K, the Feature Map, the Grand Tour
and the Director tour. A coverage test fails if any of them misses an app, or if a live metric points at a route that
doesn't exist.

## Cross-cutting guarantees

* **Repeatability.** All randomness comes from seeded `random.Random` instances. Bundles are serialised canonically and
  hashed with SHA-256, excluding run-time fields. The Track 1 batch hash and the demo batch hash are both checked by
  running twice.
* **Vault first.** Every outbound path checks the Vault. While it is sealed:
  - connectors refuse live sends (423);
  - voice renders refuse (the client uses the browser voice);
  - signals use cached or synthetic data.
* **Honest status.** Connectors are labelled Live, Sandbox or Planned, and simulated data is labelled as simulated.
  An app's live metric shows where its number comes from.

## Demo task bundle schema (backend factory)

```json
{
  "id": "sales-mut-3f9a1c",
  "department": "sales",
  "codebase": "storefront",
  "line": "mutation | excavation | blueprint | <family>",
  "title": "Fix: shipping is charged on orders exactly at the free-shipping threshold",
  "requirements": "markdown",
  "acceptance_criteria": ["..."],
  "target_files": ["storefront/shipping.py"],
  "starter_patch": "unified diff applied to the clean codebase to create the task",
  "solution_patch": "unified diff that solves the task (oracle)",
  "tests": {"fail_to_pass": ["tests/test_shipping.py::test_threshold"], "pass_to_pass": ["..."]},
  "difficulty": {"score": 0.42, "bucket": "medium", "features": {}},
  "seed": 42,
  "content_hash": "sha256",
  "validation": {"status": "validated", "starter_failed": true, "oracle_passed": true}
}
```

**The demo validation gate** works in three steps:
1. Apply `starter_patch` to a clean copy and add the generated tests. The fail-to-pass tests **must fail**.
2. Apply `solution_patch` on top and run the full suite. It **must pass**.
3. Anything else is rejected, and the reason is logged.

Track 1 packages use Harbor's format instead: `task.toml`, `instruction.md`, `environment/Dockerfile`, `tests/` and
`solution/`. See [`submission/TASKS.md`](../submission/TASKS.md).

# 24 · Developer guide

How to set up TaskForge, run it, test it, and change it without breaking the evidence. The factory (`taskfactory/`) and
the control room (`backend/` + `frontend/`) are separate. You can work on either one without the other.

## 1 · Prerequisites

| Tool | Version | Needed for |
|---|---|---|
| Python | 3.12 (≥ 3.11 for `taskfactory`) | Backend, factory |
| [uv](https://github.com/astral-sh/uv) | any recent | Creating the backend virtualenv |
| Node.js | 20+ | Frontend |
| git | any | Factory (clones click) |
| Docker + Harbor 0.25.x | `pip install "harbor==0.25.*"` | The Harbor nop/oracle matrix, `judge.sh` |
| Ollama (optional) | any | Local model evaluation (`qwen2.5-coder`) |

## 2 · First run

```bash
# backend: http://localhost:8077 (OpenAPI at /docs)
cd backend
uv venv .venv --python 3.12
uv pip install -p .venv/bin/python -r requirements.txt
.venv/bin/uvicorn app.main:app --port 8077 --timeout-graceful-shutdown 2

# frontend: http://localhost:5173 (landing) and /os (the OS)
cd frontend
npm install
npm run dev
```

On **Windows**, the virtualenv binaries are in `.venv\Scripts\`, for example `.venv\Scripts\python.exe -m pytest`.

On a **laptop**, use `./run-light.sh`:
- It serves a production build with `vite preview` on :4173.
- It runs the backend niced, with 4 threads.
- One Ctrl-C stops both servers.
- `--dev` uses the Vite dev server instead.

Useful URLs:

| URL | What |
|---|---|
| `/os` | The OS. It opens on Home |
| `/os?story=ai-pr-gate` | Plays a story (`&mode=replay` for the recorded run) |
| `/os?director=hero` | The 3-minute Director tour (or press **G** in the OS) |
| `/twin` | Full-screen 3D campus |
| `/kit` | The Foundry design kit on live data |

## 3 · Tests

```bash
cd backend && .venv/bin/python -m pytest -q        # about 44 test files; a few minutes
cd frontend && npx tsc -b                          # zero type errors
cd frontend && npx vitest run                      # registry coverage, tokens, windows, narration
cd frontend && TF_LIVE=1 npx vitest run            # also hits every app's live metric on the running backend
python -m pytest taskfactory/tests -q              # factory unit tests (fake model, no Docker)
./reproduce.sh --quick                             # the claims end to end → docs/reproduce-report.md
```

What the important tests protect:

| Test | Fails when |
|---|---|
| `frontend/src/kernel/__tests__/coverage.test.ts` | An app is missing a registry field, or points at an endpoint the backend doesn't have. It also fails if an app is absent from the launcher, ⌘K, the Floor, the Feature Map or the Director tour. |
| `frontend/src/design/__tests__/tokens.test.ts` | A skin's text/background pair drops below WCAG AA contrast |
| `backend/tests/test_story.py` | A story is invalid, calls a missing route, or the Grand Tour misses an app |
| `backend/tests/test_voice.py` | A fixed narration line has no audio, a feature line is over 32 words, or the hold logic breaks |
| `frontend/src/voice/__tests__/narrator.test.ts` | The frontend line key no longer matches the backend's |
| `backend/tests/test_business.py`, `test_connectors_live.py` | Signatures, RBAC, the Vault refusal or the workflow engine break |

## 4 · Common changes

### Add an app
1. Create `frontend/src/os/apps/MyApp.tsx`. Use the primitives in `src/design/foundry.tsx`, such as Plate, Metric and
   DataTable.
2. Add one entry to `REGISTRY` in `frontend/src/kernel/registry.ts`. Fill in every field:
   - `space`, `purpose` and `liveMetric` (a real endpoint or SSE key);
   - `produces` and `accepts`;
   - `intents` and `storyCameo`.
3. Regenerate the Grand Tour: `cd backend && .venv/bin/python -m app.story.gen_grand_tour`.
4. Regenerate the catalogue: `python docs/tools/build_app_catalogue.py`.
5. Run `npx vitest run`. The coverage test tells you anything you missed.

### Add a backend route
Add it to the matching router:
- `app/api/routes.py` for `/api`;
- `app/business/api.py` for `/api/biz`;
- `app/story/api.py` or `app/voice/api.py` for those features.

Give the handler a one-line docstring, then regenerate the API reference:
`cd backend && .venv/bin/python ../docs/tools/build_api_reference.py`.

### Add or change a story
Edit `backend/app/story/stories/<id>.yaml` (format in [docs/18](18-story-mode.md)). Add `say:` lines for narration
([docs/21](21-narration-and-voice.md)). Then:

```bash
cd backend
git checkout -- app/story/recordings          # live runs and tests rewrite these
.venv/bin/python -m app.voice.build           # render the new lines
.venv/bin/python -m pytest tests/test_story.py tests/test_voice.py -q
git checkout -- app/story/recordings          # again, before committing
```

### Add a live-feature narration line
Add a key to `frontend/src/voice/lines.json` (32 words at most). Call `narrate("my.key")` from the app, then run
`app.voice.build`.

### Add a Track 1 blueprint
Add a class to `taskfactory/blueprints.py` and append it to `BLUEPRINTS`. The class needs:
- a feature, its variants, hidden tests and a reference implementation;
- a reference that passes click's own `ruff format` and `ruff check`.

Then run `python -m taskfactory run --only <name> --no-harbor`, followed by `sweep`. The gates decide. Never edit
`submission/` by hand: `report` regenerates the Markdown from `evidence/`.

## 5 · Generated files: don't edit them by hand

| File | Made by |
|---|---|
| `submission/EVIDENCE.md`, `TASKS.md` | `python -m taskfactory report` |
| `submission/tasks/*`, `variants/*` | `python -m taskfactory run` and `sweep` |
| `backend/app/story/stories/grand-tour.yaml` | `python -m app.story.gen_grand_tour` |
| `backend/app/story/recordings/*.json` | The last fully successful live run of each story |
| `frontend/public/voice/*` | `python -m app.voice.build` |
| `docs/22-app-catalogue.md` | `docs/tools/build_app_catalogue.py` |
| Route tables in `docs/23-api-reference.md` | `docs/tools/build_api_reference.py` |
| `docs/reproduce-report.md` | `./reproduce.sh` |
| `docs/TaskForge-Scenarios.pdf` | `docs/tools/build_scenarios_pdf.py` |

## 6 · Runtime data

`backend/data/` holds runtime state:
- the demo task store and ledgers;
- antibodies and the IRT fit;
- the voice cache and the Business SQLite database.

The app rewrites much of it while running, so **don't commit `backend/data/`** changes made by running it locally. The
same goes for `.work/` (the factory's scratch clone) and any key or secret file.

## 7 · Troubleshooting

| Symptom | Cause and fix |
|---|---|
| The UI hangs on loading, requests stay pending | Too many open tabs on the dev server exhaust the browser's 6 connections per host. Close the extra tabs. |
| A story step waits ~45 s on Capability Frontier | `/api/viz/frontier` is slow on a cold start. The narrator fills the wait. Replay mode is instant. |
| No narration, only a robotic voice | The Vault is sealed or the machine is offline, so the browser voice is used. Fixed lines still play from `public/voice/`. |
| `UnicodeEncodeError` in a script on Windows | Set `PYTHONIOENCODING=utf-8` |
| `test_every_fixed_line_is_rendered_and_committed` fails | Restore the recordings, then run `python -m app.voice.build` |
| The laptop is slow | Use `./run-light.sh`, Eco mode in the Control Center, or the Performance quality tier |

# AGENTS.md: context for coding agents

Read this before you change anything in this repository. It is short on purpose. Details are in
[docs/24-developer-guide.md](docs/24-developer-guide.md).

## What this repository is
- **Track 1 entry** (Innodata AI Hackathon 2026, Coding Task Factory). `taskfactory/` turns pallets/click 8.5.1 into
  Harbor 0.25 feature tasks, and `submission/` holds its output and evidence. **This is the deliverable.**
- **TaskForge OS** (`backend/` FastAPI on :8077, `frontend/` React + Vite on :5173) is the control room around it. It
  has 61 apps in 8 Spaces, Story Mode, neural narration and the Business Space.

## Hard rules
1. **Never edit `submission/` by hand.** Regenerate it with `python -m taskfactory run | sweep | report`.
2. **Don't commit runtime state:** `backend/data/**`, `.work/`, `.env` or any key or secret file.
3. **Restore the story recordings before committing:** `git checkout -- backend/app/story/recordings`. Live story runs
   and `pytest` rewrite them.
4. **Evaluation is local-first (Ollama).** Never put API keys in code, commits, chat or the browser. Read them from the
   environment.
5. **Respect the Vault.** Anything that reaches the network goes through the egress guard and degrades gracefully when
   sealed.
6. **Every number in the UI must come from a real endpoint.** `frontend/src/kernel/__tests__/coverage.test.ts`
   enforces this for live metrics.
7. Write UI copy and docs in plain, short sentences. Say honestly what is simulated (Live, Sandbox or Planned).

## Sources of truth
| Thing | Lives in | Regenerate with |
|---|---|---|
| The app list | `frontend/src/kernel/registry.ts` | — (then `gen_grand_tour`, `build_app_catalogue.py`) |
| Stories | `backend/app/story/stories/*.yaml` | `grand-tour.yaml`: `python -m app.story.gen_grand_tour` |
| Narration audio | `frontend/public/voice/` | `python -m app.voice.build` |
| Line keys | FNV-1a 32 over `voice\|text`, in both `tts.py` and `narrator.ts` | — (keep them in sync) |
| Track 1 evidence | `submission/evidence/` | `python -m taskfactory report` |

## Checks before you finish
```bash
cd backend && .venv/bin/python -m pytest -q          # Windows: .venv\Scripts\python.exe
cd frontend && npx tsc -b && npx vitest run
```

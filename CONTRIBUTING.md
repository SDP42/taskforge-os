# Contributing to TaskForge

Thanks for helping. TaskForge makes claims that judges will check. Contributing well mostly means keeping those claims
true.

## The rules that matter most

1. **Never hand-fix a task.** Everything in `submission/` comes from `taskfactory`. If a task is wrong, fix the
   blueprint or the gate, then regenerate. A hand edit breaks the "nothing is hand-fixed" claim and the batch hash.
2. **Every number on screen must come from somewhere real.** An app's live metric reads a real endpoint, and the
   coverage test checks it. If something is simulated or sandboxed, the UI says so: Live, Sandbox or Planned.
3. **Evaluation is local-first.** The default solver is a local Ollama model. Cloud keys are read from the environment
   for one run and are never stored or committed.
4. **The Vault wins.** While the Vault is sealed, every new feature that reaches the network must respect the egress
   guard.
5. **Write for a first-time reader.** Use plain words. Keep labels short. Prefer one sentence to three.

## Workflow

1. Branch from `main`.
2. Make the change. The [developer guide](docs/24-developer-guide.md) has recipes for apps, routes, stories, narration
   lines and blueprints.
3. Run the checks that apply:
   ```bash
   cd backend && .venv/bin/python -m pytest -q
   cd frontend && npx tsc -b && npx vitest run
   ```
4. Regenerate any generated file you affected (list in [docs/24 §5](docs/24-developer-guide.md#5--generated-files-dont-edit-them-by-hand)).
5. Before you commit:
   - `git status`. Stage only what you meant to change.
   - Restore the story recordings: `git checkout -- backend/app/story/recordings`.
   - Leave `backend/data/`, `.work/`, `.env` and any key file unstaged.
6. Write the commit message as a plain sentence that says what changed and why.

## Docs

- Big decisions go in [docs/06-decision-log.md](docs/06-decision-log.md).
- Unfinished work goes in [docs/19-remaining-work.md](docs/19-remaining-work.md).
- Each new doc gets a line in [docs/README.md](docs/README.md).
- If behaviour changes, update the doc that describes it in the same commit.

# TaskForge OS on Render (light demo, 512 MB)

This folder deploys a **light version** of TaskForge OS to [Render](https://render.com) as one web service. The
full project is not changed. Your own server keeps running the full project as before.

## What is different from the full project

| | Full project | Render demo |
|---|---|---|
| Apps shown | All 61 | 23 key apps (list in [`frontend/src/kernel/profile.ts`](../../frontend/src/kernel/profile.ts)) |
| Embeddings | bge-small-en-v1.5 (ONNX) | TF-IDF (`TASKFORGE_NO_PRETRAINED=1`) |
| Local LLM (Ollama) | Used if running | Off (`TASKFORGE_OFFLINE=1`); deterministic paths |
| Heavy actions (Docker builds, full test runs, new batches) | Run | Return 503 with a clear message |
| Track 1 evidence, Harbor Factory, Judge Mode, Code Blue, Radar, Relay | Live | Live, from the same `submission/evidence/` |
| Services | Backend :8077 + front end :5173 | One service: the backend also serves the built front end |

Nothing is deleted. The hidden apps and features are still in the code. The full build shows them again.

The 23 apps: Home, Stories, Harbor Factory, Code Blue, Novelty Radar, Relay Tasks, Task Explorer, Test LED Wall,
Kernel Monitor, Arena, Capability Frontier, Trust Court, Slopsquat Shield, Command Center, Evidence Bus, Code City 3D,
Knowledge Graph, Skill Passport, Business Home, Integrations, Workflows, ROI and Private Vault.

## Files

| File | What it does |
|---|---|
| [`render.yaml`](../../render.yaml) | Render Blueprint: one Docker web service, free plan, health check `/api/health` |
| [`Dockerfile`](Dockerfile) | Builds the front end with `VITE_TASKFORGE_PROFILE=render`, then the backend image |
| [`Dockerfile.dockerignore`](Dockerfile.dockerignore) | Build-context filter for this Dockerfile only (the root `.dockerignore` is for the factory image) |
| [`render_app.py`](render_app.py) | Wraps `backend/app/main.py`: light settings, the heavy-action guard and the front end |

## Deploy

1. Push the repository to GitHub (already done for `SDP42/taskforge-os`).
2. In Render: **New → Blueprint**, pick the repository. Render reads `render.yaml` and creates `taskforge-os`.
3. Wait for the build (about 5–8 minutes). Open the service URL, then `/os`.

No API keys are needed. Don't add any to `render.yaml`. If you ever need one, add it in the Render dashboard as a
secret environment variable.

## Try it locally with the same 512 MB limit

```bash
docker build -f deploy/render/Dockerfile -t taskforge-render .
docker run --rm --memory=512m --memory-swap=512m -p 10000:10000 taskforge-render
```

Open http://localhost:10000/os. `GET /api/profile` shows the light settings and the actions that are turned off.

## Good to know (free plan)

- The service sleeps after 15 minutes without visits. The first visit after that takes about a minute.
- The disk is reset on every deploy and restart. Approvals and JARVIS changes start fresh each time.
- To turn the embedding model back on, set `TASKFORGE_NO_PRETRAINED=0` in the dashboard. It adds memory, so check
  the service's memory graph after.

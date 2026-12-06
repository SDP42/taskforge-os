"""TaskForge OS for Render: one small web service that fits in 512 MB.

This file wraps the normal backend (backend/app/main.py) without changing it. It:
  1. sets light defaults before the app is imported. The embedding model is not loaded (TF-IDF is used instead),
     there are fewer threads, and JARVIS and the simulation tick more slowly. There is no Ollama on Render, so the
     deterministic paths are used.
  2. turns off the heavy actions (Docker builds, test-suite runs, batch generation) with a clear 503 message.
     Every read-only view still works and reads the same evidence.
  3. serves the built front end (VITE_TASKFORGE_PROFILE=render) from the same port, so there is one service.

The full project is unchanged: run it locally or on a bigger server to use every feature.
Start: uvicorn render_app:app --host 0.0.0.0 --port $PORT   (with backend/ on PYTHONPATH)
"""
from __future__ import annotations

import os
import re
from pathlib import Path

LIGHT_DEFAULTS = {
    "TASKFORGE_PROFILE": "render",
    "TASKFORGE_NO_PRETRAINED": "1",    # no fastembed/ONNX model in memory; TF-IDF fallback
    "TASKFORGE_OFFLINE": "1",          # no Ollama on Render: deterministic paths
    "TASKFORGE_THREADS": "2",
    "TASKFORGE_EMBED_THREADS": "1",
    "JARVIS_CYCLE_SECONDS": "60",
    "SIM_TICK_SECONDS": "10",
    "OMP_NUM_THREADS": "1",
    "OPENBLAS_NUM_THREADS": "1",
    "MKL_NUM_THREADS": "1",
    "MALLOC_ARENA_MAX": "2",           # glibc: fewer per-thread arenas, less memory growth
}
for _k, _v in LIGHT_DEFAULTS.items():
    os.environ.setdefault(_k, _v)

from fastapi import Request  # noqa: E402
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse  # noqa: E402

from app.main import app  # noqa: E402

# Heavy actions: each one starts Docker, a full test-suite run, a batch build or a git clone. They need more memory
# and CPU than Render's free plan has, so they answer 503 here. Their results are already in submission/evidence/
# and every view that reads them still works.
HEAVY = [
    r"/api/factory/.*",
    r"/api/repos/.*",
    r"/api/evidence/flake",
    r"/api/viz/repeatability",
    r"/api/eval/(hom|overfit)",
    r"/api/injection/build",
    r"/api/contextlab/run",
    r"/api/families/build",
    r"/api/league/bots",
    r"/api/vaccines/vaccinate-all",
    r"/api/track1/run",
    r"/api/track1/(codeblue|radar|relay)/run",
    r"/api/reproduce.*",
]
_HEAVY = re.compile("^(?:" + "|".join(HEAVY) + ")$")
MESSAGE = ("Turned off on the Render demo, which has 512 MB of memory. This action runs Docker or a full test suite. "
           "Its results are already shown from submission/evidence/. Run the full project locally to try it.")


@app.middleware("http")
async def _render_guard(request: Request, call_next):
    if request.method != "GET" and _HEAVY.match(request.url.path):
        return JSONResponse({"detail": MESSAGE, "profile": "render"}, status_code=503)
    return await call_next(request)


@app.get("/api/profile", include_in_schema=False)
def profile():
    return {"profile": "render", "heavy_actions_off": HEAVY, "defaults": LIGHT_DEFAULTS}


# ---- documents to download (/downloads), listed from files that exist in the image
ROOT = Path(__file__).resolve().parents[2]
DOCS = [
    ("Reports", "docs/report/TaskForge-Report.pdf", "Project report (PDF)", "The full write-up: problem, approach, results and evidence."),
    ("Reports", "docs/report/TaskForge-Technical.pdf", "Technical document (PDF)", "System architecture, pipeline, verifier, tech stack and deployment."),
    ("Reports", "docs/TaskForge-Deck.pdf", "Slide deck (PDF)", "The 10-slide presentation."),
    ("Reports", "docs/TaskForge-Deck.pptx", "Slide deck (PowerPoint)", "The same deck, editable."),
    ("Reports", "docs/TaskForge-Idea-Submission.pdf", "Idea submission (PDF)", "The official Innodata template, filled in."),
    ("Reports", "docs/TaskForge-Scenarios.pdf", "Scenarios (PDF)", "The business scenarios the OS runs."),
    ("Track 1 submission", "submission/README.md", "Submission README", "What was submitted and how to check it."),
    ("Track 1 submission", "submission/EVIDENCE.md", "Evidence summary", "Every check and its result: Harbor 22/22, mutants 109/109, gates 13/13."),
    ("Track 1 submission", "submission/TASKS.md", "Task list", "The 11 tasks in 10 families."),
    ("Technical docs", "docs/03-architecture.md", "Architecture", "How the parts fit together."),
    ("Technical docs", "docs/13-technical-explanation.md", "Technical explanation", "How the factory and the verifier work."),
    ("Technical docs", "docs/23-api-reference.md", "API reference", "Every backend endpoint."),
    ("Technical docs", "docs/24-developer-guide.md", "Developer guide", "Run, test and change the project."),
    ("Technical docs", "docs/25-taskforge-os.md", "TaskForge OS", "The OS, its Spaces and apps."),
    ("Technical docs", "docs/22-app-catalogue.md", "App catalogue", "All 61 apps in the full project."),
    ("Technical docs", "docs/17-business-integration.md", "Business integration", "How a company plugs TaskForge in."),
]
_DOC_BY_NAME = {Path(p).name: p for _, p, _, _ in DOCS}


def _size(n: int) -> str:
    return f"{n / 1048576:.1f} MB" if n >= 1048576 else f"{max(1, n // 1024)} KB"


@app.get("/downloads", include_in_schema=False)
def downloads():
    import html
    groups: dict[str, list[str]] = {}
    for group, rel, title, desc in DOCS:
        f = ROOT / rel
        if not f.is_file():
            continue
        groups.setdefault(group, []).append(
            f'<li><a href="/downloads/{html.escape(f.name)}" download>{html.escape(title)}</a>'
            f'<span>{html.escape(f.name)} · {_size(f.stat().st_size)}</span><p>{html.escape(desc)}</p></li>')
    body = "".join(f"<h2>{html.escape(g)}</h2><ul>{''.join(items)}</ul>" for g, items in groups.items())
    page = f"""<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>TaskForge · Documents</title><link rel="icon" href="/favicon.svg"><style>
body{{margin:0;background:#0e0d0c;color:#fff7ea;font:16px/1.5 system-ui,-apple-system,Segoe UI,sans-serif}}
main{{max-width:860px;margin:0 auto;padding:48px 24px}}h1{{font-family:Georgia,serif;font-weight:400;font-size:40px;margin:0}}
.lead{{color:#c9bfae}}h2{{font-size:13px;letter-spacing:.12em;text-transform:uppercase;color:#f59e42;margin:36px 0 10px}}
ul{{list-style:none;padding:0;margin:0;display:grid;gap:10px}}li{{border:1px solid #2a2622;border-radius:10px;padding:14px 16px;background:#161412}}
a{{color:#ffb36b;font-weight:600;text-decoration:none}}a:hover{{text-decoration:underline}}
span{{float:right;color:#8f877b;font:13px ui-monospace,Menlo,monospace}}p{{margin:4px 0 0;color:#c9bfae;font-size:14px}}
nav a{{margin-right:18px;font-weight:500}}</style></head><body><main>
<nav><a href="/">← TaskForge</a><a href="/os">Open the OS</a><a href="https://github.com/SDP42/taskforge-os">GitHub</a></nav>
<h1 style="margin-top:28px">Documents</h1>
<p class="lead">Team Outlierz · Innodata AI Hackathon 2026 · Track 1. Every file below is the same one that is in the
GitHub repository. The pitch video is on GitHub (it is too large for this demo server).</p>{body}</main></body></html>"""
    return HTMLResponse(page)


@app.get("/downloads/{name}", include_in_schema=False)
def download(name: str):
    rel = _DOC_BY_NAME.get(name)
    f = ROOT / rel if rel else None
    if not f or not f.is_file():
        return JSONResponse({"detail": "Not Found"}, status_code=404)
    types = {".pdf": "application/pdf", ".md": "text/markdown; charset=utf-8",
             ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation"}
    return FileResponse(f, filename=f.name, media_type=types.get(f.suffix, "application/octet-stream"))


# ---- the built front end, from the same service
DIST = Path(os.getenv("TASKFORGE_DIST", Path(__file__).resolve().parents[2] / "frontend" / "dist")).resolve()

if DIST.is_dir():
    INDEX = DIST / "index.html"

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        if path.startswith(("api/", "mcp")):
            return JSONResponse({"detail": "Not Found"}, status_code=404)
        f = (DIST / path).resolve()
        if path and f.is_file() and DIST in f.parents:
            immutable = path.startswith("assets/")
            return FileResponse(f, headers={"Cache-Control": "public, max-age=31536000, immutable" if immutable
                                            else "public, max-age=3600"})
        return FileResponse(INDEX, headers={"Cache-Control": "no-cache"})   # /, /os, /twin, /kit: client routes

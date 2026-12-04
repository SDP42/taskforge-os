"""Regenerate the route tables in docs/23-api-reference.md from the FastAPI app itself.

    cd backend && .venv/bin/python ../docs/tools/build_api_reference.py

Only the text between the BEGIN/END markers is replaced; the hand-written introduction stays.
"""
import inspect
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))
from app.main import app  # noqa: E402
from fastapi.routing import APIRoute  # noqa: E402

GROUPS = [  # (title, path prefix, intro)
    ("Track 1 (Harbor Factory)", ("/api/track1",), "The submission, read-only, plus the pipeline run job."),
    ("Story Mode", ("/api/story",), "See [docs/18](18-story-mode.md)."),
    ("Voice", ("/api/voice",), "See [docs/21](21-narration-and-voice.md)."),
    ("Business: public API v1", ("/api/biz/v1",), "Needs `Authorization: Bearer tfk_…`. The role is checked per route."),
    ("Business: console", ("/api/biz",), "Used by the Business Space. On loopback, it runs as the demo org's admin."),
    ("Tasks, factory and evaluation", ("/api/tasks", "/api/factory", "/api/evaluate", "/api/runs", "/api/jobs", "/api/repos",
                                       "/api/families", "/api/eval", "/api/models", "/api/llm", "/api/metrics", "/api/departments",
                                       "/api/graph", "/api/overview", "/api/health", "/api/stream", "/api/features", "/api/flywheel"), ""),
    ("Evidence and visualisations", ("/api/evidence", "/api/viz", "/api/bus", "/api/twin", "/api/replay", "/api/trace"), ""),
    ("Guard", ("/api/trust", "/api/supply", "/api/injection", "/api/vaccines", "/api/shadow", "/api/tectonics", "/api/docs",
               "/api/autopsy", "/api/behavior", "/api/testgen", "/api/review", "/api/x"), ""),
    ("Evaluate", ("/api/agents", "/api/router", "/api/contextlab", "/api/swarm"), ""),
    ("Operate (company simulation)", ("/api/intel", "/api/jarvis", "/api/sim", "/api/hitl", "/api/calendar"), ""),
    ("Grow", ("/api/passport", "/api/league", "/api/mentor", "/api/gate", "/api/anatomy", "/api/podcast"), ""),
    ("Private Vault", ("/api/vault",), "While sealed, outbound network is refused everywhere."),
]


def doc(r: APIRoute) -> str:
    d = inspect.getdoc(r.endpoint) or ""
    d = re.sub(r"\s+", " ", d.split("\n\n")[0]).strip().replace("|", "/")[:160]
    return d or f"*{r.endpoint.__name__.replace('_', ' ').strip().capitalize()}*"   # no docstring: the handler's name


routes = [r for r in app.routes if isinstance(r, APIRoute)]
seen: set[int] = set()
out = []
for title, prefixes, intro in GROUPS:
    rows = []
    for r in routes:
        if id(r) in seen or not r.path.startswith(prefixes):
            continue
        if title.startswith("Business: console") and r.path.startswith("/api/biz/v1"):
            continue
        seen.add(id(r))
        for m in sorted(r.methods - {"HEAD", "OPTIONS"}):
            rows.append(f"| `{m}` | `{r.path}` | {doc(r)} |")
    if rows:
        out += [f"### {title}", ""] + ([intro, ""] if intro else []) + ["| Method | Path | What it does |", "|---|---|---|"] + rows + [""]
rest = [r for r in routes if id(r) not in seen and r.path.startswith("/api")]
if rest:
    out += ["### Other", "", "| Method | Path | What it does |", "|---|---|---|"]
    out += [f"| `{m}` | `{r.path}` | {doc(r)} |" for r in rest for m in sorted(r.methods - {"HEAD", "OPTIONS"})] + [""]

target = ROOT / "docs/23-api-reference.md"
text = target.read_text(encoding="utf-8")
a, b = "<!-- BEGIN ROUTES -->", "<!-- END ROUTES -->"
text = text[: text.index(a) + len(a)] + "\n\n" + "\n".join(out) + "\n" + text[text.index(b):]
target.write_text(text, encoding="utf-8", newline="\n")
print(f"{sum(len(r.methods - {'HEAD', 'OPTIONS'}) for r in routes if r.path.startswith('/api'))} operations")

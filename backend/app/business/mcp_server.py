"""TaskForge as an MCP server (docs/16 §8.3) — official `mcp` Python SDK (MIT).

* stdio:            TASKFORGE_API_KEY=tfk_… python -m app.business.mcp_server
* Streamable HTTP:  POST /mcp on the backend (mounted by main.py), `Authorization: Bearer tfk_…`

Tools wrap existing endpoints in-process (the same dispatch Story Mode uses), so they respect the Private Vault exactly
like the UI: sealed → cloud solvers refused, stories play from recordings, live connector sends refused.
`generate_tasks` returns a *preview* batch (validated, not saved) so an agent can never overwrite the committed batch.
"""

import contextlib
import json
import os
from typing import Any

from mcp.server.fastmcp import FastMCP

from app.business import store

mcp = FastMCP("taskforge", instructions="TaskForge OS: fresh, execution-verified coding tasks and merge verdicts on your own code. "
                                        "Every result comes from real tests in the sandbox.")


def _call(method: str, path: str, body: dict | None = None) -> Any:
    from app.story.conductor import Call, call
    status, out = call(Call(method=method, path=path, body=body))
    if status >= 400:
        raise ValueError(f"{method} {path} → {status}: {str(out)[:300]}")
    return out


@mcp.tool()
def list_tasks(department: str | None = None, line: str | None = None, limit: int = 50) -> list[dict]:
    """List validated tasks in the bank (optionally by department or factory line)."""
    q = "&".join(f"{k}={v}" for k, v in (("department", department), ("line", line)) if v)
    return _call("GET", f"/api/tasks{'?' + q if q else ''}")[: max(1, min(limit, 500))]


@mcp.tool()
def get_task_package(task_id: str) -> dict:
    """A Track 1 Harbor package (instruction, task.toml, Dockerfile, patch, tests) or a bank task by id."""
    try:
        return _call("GET", f"/api/track1/task/{task_id}")
    except ValueError:
        return _call("GET", f"/api/tasks/{task_id}")


@mcp.tool()
def validate_task(task_id: str) -> dict:
    """Re-run a task's hidden tests with the oracle (must pass) and the null solver (must fail)."""
    return _call("POST", f"/api/tasks/{task_id}/validate?solver=both")


@mcp.tool()
def generate_tasks(seed: int = 42, limit: int = 3) -> dict:
    """Generate and validate a small PREVIEW batch with a seed (not saved — the committed batch is never overwritten)."""
    from app.factory.pipeline import generate
    out = generate(seed, max(1, min(limit, 5)), log=lambda _: None, workers=2)
    return {"preview": True, "batch_hash": out["manifest"].get("batch_hash"), "tasks": [{k: t.get(k) for k in ("id", "title", "department", "line", "difficulty")} for t in out["tasks"]]}


@mcp.tool()
def trust_verdict(department: str, module: str, new_source: str, old_source: str | None = None) -> dict:
    """Trust Court: run tests, mutants and a behaviour diff on a proposed new version of a module → APPROVE / NEEDS WORK / REJECT."""
    v = _call("POST", "/api/trust/evaluate", {"department": department, "module": module, "new_source": new_source, "old_source": old_source})
    return {k: v.get(k) for k in ("verdict", "balance", "for", "against", "reasons", "regressions", "risk_inr_per_hour", "comment")}


@mcp.tool()
def scan_supply_chain(text: str, filename: str = "") -> dict:
    """Slopsquat Shield: classify every dependency in a diff / requirements.txt / package.json (offline)."""
    return _call("POST", "/api/supply/scan", {"text": text, "filename": filename})


@mcp.tool()
def run_workflow(template_or_id: str) -> dict:
    """Run a business workflow (a template key like ai-pr-gate, or a workflow id) synchronously and return every step."""
    from app.business import workflows
    org = store.DEMO_ORG
    wid = template_or_id if template_or_id.startswith("wf_") else workflows.from_template(org, template_or_id, "mcp")["id"]
    return workflows.run(org, wid, "mcp", background=False)


@mcp.tool()
def get_evidence() -> dict:
    """Evidence health, the Merkle root of the task bank and the Track 1 summary."""
    t1 = _call("GET", "/api/track1")
    return {"health": _call("GET", "/api/evidence/health"), "merkle": _call("GET", "/api/evidence/merkle"),
            "track1": {"repo": t1["repository"]["repo_url"], "tasks": [t["task_id"] for t in t1["tasks"]]}}


@mcp.tool()
def play_story(story_id: str, mode: str = "replay") -> dict:
    """Play a Story Mode story to its ending and return its Contribution Ledger."""
    from app.story import conductor
    r = conductor.Run(conductor.get_story(story_id), mode=mode if mode in ("live", "replay") else "replay", speed=4)
    r._wait = lambda s: None  # type: ignore[method-assign]   (no UI dwell for an agent)
    r.play()
    return {"story": story_id, "mode": r.mode, "ending": r.ending, "ledger": r.ledger}


TOOLS = ["generate_tasks", "list_tasks", "get_task_package", "validate_task", "trust_verdict", "scan_supply_chain", "run_workflow", "get_evidence", "play_story"]


# ---------------------------------------------------------------- Streamable HTTP (mounted at /mcp), API-key auth
_manager = None


@contextlib.asynccontextmanager
async def http_lifespan():
    """A fresh session manager per app lifespan (stateless JSON responses — simple for curl and clients)."""
    global _manager
    from mcp.server.streamable_http_manager import StreamableHTTPSessionManager
    _manager = StreamableHTTPSessionManager(app=mcp._mcp_server, json_response=True, stateless=True)
    async with _manager.run():
        yield
    _manager = None


async def asgi(scope, receive, send):
    if scope["type"] != "http":
        return
    auth = dict(scope.get("headers") or []).get(b"authorization", b"").decode()
    key = auth[7:] if auth.lower().startswith("bearer ") else ""
    row = store.verify_key(key)
    if not row or _manager is None:
        body = json.dumps({"error": "unauthorized: send Authorization: Bearer tfk_…" if not row else "MCP transport not started"}).encode()
        await send({"type": "http.response.start", "status": 401 if not row else 503, "headers": [(b"content-type", b"application/json")]})
        await send({"type": "http.response.body", "body": body}); return
    store.audit(row["org"], f"key:{row['prefix']}", "mcp.request", "", {}, bus_event=False)
    await _manager.handle_request(scope, receive, send)


if __name__ == "__main__":
    if not store.verify_key(os.getenv("TASKFORGE_API_KEY", "")):
        raise SystemExit("set TASKFORGE_API_KEY to a key created in Business → API Keys (or POST /api/biz/keys)")
    mcp.run("stdio")

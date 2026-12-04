"""Business Integration API (docs/16 §8.3) — additive router under /api/biz.

The local UI acts as the seeded demo org's admin (loopback, demo-grade session). The public API v1 under
/api/biz/v1/* requires `Authorization: Bearer tfk_…` and checks the key's role per route (viewer < developer < reviewer
< admin). Every write lands in the audit log and on the Evidence Bus.
"""
from __future__ import annotations

import json
import os
import time
from pathlib import Path
from urllib.parse import parse_qs

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from fastapi.responses import PlainTextResponse, Response
from pydantic import BaseModel, Field

from app.business import connectors, roi, store, workflows

router = APIRouter(prefix="/api/biz", tags=["business"])
v1 = APIRouter(prefix="/api/biz/v1", tags=["business · public API v1"])
ORG, ME = store.DEMO_ORG, store.DEMO_ACTOR
FIX = Path(__file__).parent / "fixtures"
GH_SECRET = lambda: os.getenv("TASKFORGE_GITHUB_WEBHOOK_SECRET", "tf-demo-webhook-secret")      # noqa: E731
TEAMS_SECRET = lambda: os.getenv("TASKFORGE_TEAMS_HMAC_SECRET", "dGYtZGVtby10ZWFtcy1zZWNyZXQ=")   # noqa: E731  (base64, as Teams issues it)
SLACK_SECRET = lambda: os.getenv("TASKFORGE_SLACK_SIGNING_SECRET", "tf-demo-slack-secret")      # noqa: E731

MODES = [
    {"id": "gate", "title": "Gate", "who": "Platform / DevEx", "where": "GitHub/GitLab PRs, CI", "what": "Trust Court verdict as a check run + PR comment; block merges under a threshold", "story": "ai-pr-gate", "template": "ai-pr-gate"},
    {"id": "benchmark", "title": "Benchmark", "who": "CTO, AI labs, procurement", "where": "nightly / monthly schedule", "what": "Fresh private task batches, agent bake-offs, IRT, cost routing, Harbor + SWE-bench exports", "story": "agent-bakeoff", "template": "agent-bakeoff"},
    {"id": "operate", "title": "Operate", "who": "Ops / business leaders", "where": "Slack, Teams, Jira, data connectors", "what": "Detect → decide (approvals in Slack) → build → prove → ship, with before/after impact", "story": "diwali-rush", "template": "incident-vaccine"},
    {"id": "grow", "title": "Grow", "who": "EMs, L&D, hiring", "where": "LMS / HR tools, email", "what": "League seasons, Mentor, signed Skill Passports", "story": None, "template": "hiring-upskilling"},
]
PRICING = [{"tier": "Open core", "price": "Free", "what": "Everything in this repo, self-hosted, MIT"},
           {"tier": "Team", "price": "per seat / month", "what": "Hosted gate + benchmark schedules, SSO, support"},
           {"tier": "Enterprise", "price": "per task volume", "what": "Private batches on your repos, Vault deployment, SLA"}]
GAPS = ["GitHub, Slack, Teams and Jira run in Sandbox here: the exact payloads are built and shown, nothing is sent without credentials.",
        "Shopify, Zoho Books, Freshdesk and GA4 are Planned — CSV upload is the real path for your own numbers today.",
        "Auth is demo-grade: the local UI is the demo org's admin; API keys + RBAC are real for /api/biz/v1 and /mcp.",
        "Pricing is a proposal, not a live billing system."]


def _404(fn, *a):
    try:
        return fn(*a)
    except KeyError as e:
        raise HTTPException(404, f"not found: {e}") from e
    except ValueError as e:
        raise HTTPException(422, str(e)) from e


# ---------------------------------------------------------------- overview / integrations
@router.get("/overview")
def overview():
    org = store.q("select * from orgs where id=?", (ORG,))[0]
    ints = [store.as_json(i, "config", "last_test") for i in store.q("select type, mode, config, last_test, last_event from integrations where org=?", (ORG,))]
    return {"org": org, "modes": MODES, "integrations": ints, "pricing": PRICING, "gaps": GAPS, "vault_sealed": connectors.vault_sealed(),
            "counts": {k: store.q(f"select count(*) n from {t} where {w}", (ORG,))[0]["n"] for k, t, w in [
                ("workflows", "workflows", "org=?"), ("keys", "api_keys", "org=? and revoked is null"), ("webhooks", "webhooks", "org=?"), ("audit", "audit_log", "org=?")]},
            "runs": store.q("select count(*) n from workflow_runs r join workflows w on w.id=r.workflow where w.org=?", (ORG,))[0]["n"]}


@router.get("/integrations")
def integrations():
    return [{**{k: v for k, v in store.as_json(i, "config", "last_test").items() if k != "secret"}, "has_secret": bool(i.get("secret"))} for i in store.q("select * from integrations where org=?", (ORG,))]


class IntegrationReq(BaseModel):
    mode: str | None = None
    config: dict | None = None
    secret: str | None = Field(None, max_length=4000)     # write-only: never returned


@router.post("/integrations/{type_}")
def integration_update(type_: str, req: IntegrationReq):
    it = connectors.integration(ORG, type_)
    if not it:
        raise HTTPException(404, f"no integration {type_}")
    if req.mode and req.mode not in ("live", "sandbox", "planned"):
        raise HTTPException(422, "mode must be live, sandbox or planned")
    if it["mode"] == "planned" and req.mode and req.mode != "planned":
        raise HTTPException(409, f"{type_} is Planned: no connector exists yet")
    if req.mode == "live" and connectors.vault_sealed() and type_ in ("github", "slack", "jira", "teams"):
        raise HTTPException(423, "Private Vault is sealed: live connectors are refused (0 B egress)")
    store.x("update integrations set mode=coalesce(?, mode), config=coalesce(?, config), secret=coalesce(?, secret), updated=? where id=?",
            (req.mode, json.dumps(req.config) if req.config is not None else None, store.seal(req.secret) if req.secret else None, time.time(), it["id"]))
    store.audit(ORG, ME, "integration.update", type_, {"mode": req.mode, "config": req.config, "secret": "set" if req.secret else None})
    return next(i for i in integrations() if i["type"] == type_)


@router.post("/integrations/{type_}/test")
def integration_test(type_: str):
    return _404(connectors.test_integration, ORG, type_, ME)


@router.get("/integrations/{type_}/payload")
def integration_payload(type_: str):
    """What a Sandbox connector would send right now (for "View payload")."""
    if type_ == "github":
        v = {"verdict": "REJECT", "balance": -2.9, "reasons": ["example — run the AI PR Gate for a real verdict"], "comment": "## ⛔ TaskForge Trust Court: **REJECT**"}
        return connectors.github_check_payload("acme/storefront", "0" * 40, v)
    if type_ == "slack":
        return connectors.slack_blocks({"title": "Approve the festive discount campaign?", "why": "₹5,589/hour of exposure guarded", "risk": 5589, "id": "demo"})
    if type_ == "jira":
        return connectors.jira_issue(ORG)
    if type_ == "teams":
        return connectors.teams_card({"title": "Approve the festive discount campaign?", "why": "₹5,589/hour of exposure guarded", "risk": 5589, "id": "demo"})
    if type_ == "ci":
        return {"github": ci_config("github"), "gitlab": ci_config("gitlab")}
    raise HTTPException(404, "no payload preview for this connector")


# ---------------------------------------------------------------- GitHub webhook (HMAC verified) → AI PR Gate
@router.post("/github/webhook", status_code=202)
async def github_webhook(request: Request, x_hub_signature_256: str | None = Header(None), x_github_event: str | None = Header(None)):
    body = await request.body()
    if not connectors.verify_github(GH_SECRET(), body, x_hub_signature_256):
        store.audit(ORG, "github", "github.signature_invalid", "", {"event": x_github_event})
        raise HTTPException(401, "invalid X-Hub-Signature-256")
    ev = json.loads(body or b"{}")
    if x_github_event == "ping":
        return {"ok": True, "pong": True}
    if x_github_event != "pull_request" or ev.get("action") not in ("opened", "synchronize", "reopened"):
        return {"ok": True, "ignored": f"{x_github_event}/{ev.get('action')}"}
    pr = ev.get("pull_request", {})
    wf = next((w for w in store.q("select id from workflows where org=? and template='ai-pr-gate' and enabled=1", (ORG,))), None) or workflows.from_template(ORG, "ai-pr-gate", "github")
    payload = {"pr": pr.get("number"), "sha": pr.get("head", {}).get("sha"), "repo": ev.get("repository", {}).get("full_name"), "action": ev.get("action"), "title": pr.get("title")}
    r = workflows.run(ORG, wf["id"], "github", payload, background=request.query_params.get("sync") != "1")
    return {"ok": True, "workflow": wf["id"], "run": r["id"], "status": r["status"]}


@router.get("/github/sample")
def github_sample():
    """The fixture PR event and its signature with the demo secret — paste into curl to try the webhook."""
    body = (FIX / "github_pull_request.json").read_bytes()
    return {"event": "pull_request", "body": json.loads(body), "signature": connectors.github_signature(GH_SECRET(), body),
            "secret_source": "env TASKFORGE_GITHUB_WEBHOOK_SECRET" if os.getenv("TASKFORGE_GITHUB_WEBHOOK_SECRET") else "demo secret (set TASKFORGE_GITHUB_WEBHOOK_SECRET)"}


# ---------------------------------------------------------------- Slack interactive actions (signature verified) → HITL
@router.post("/slack/actions")
async def slack_actions(request: Request, x_slack_request_timestamp: str | None = Header(None), x_slack_signature: str | None = Header(None)):
    body = await request.body()
    if not connectors.verify_slack(SLACK_SECRET(), body, x_slack_request_timestamp, x_slack_signature):
        raise HTTPException(401, "invalid Slack signature")
    form = parse_qs(body.decode())
    p = json.loads(form.get("payload", ["{}"])[0])
    act = (p.get("actions") or [{}])[0]; item = act.get("value", ""); approve = act.get("action_id") == "tf_approve"
    who = (p.get("user") or {}).get("name", "slack")
    from app.story.conductor import Call, call
    status, out = call(Call(method="POST", path=f"/api/hitl/{item}", body={"approve": approve, "note": f"via Slack by {who}"}))
    store.audit(ORG, f"slack:{who}", "approval.slack", item, {"approve": approve, "status": status})
    return {"ok": status < 400, "approve": approve, "item": item, "hitl_status": status, "replace_original": True,
            "text": f"{'Approved' if approve else 'Rejected'} by {who}" if status < 400 else f"Could not record: {str(out)[:120]}"}


@router.post("/teams/actions")
async def teams_actions(request: Request, authorization: str | None = Header(None)):
    """Teams outgoing webhook / card submit relay: HMAC verified, then the HITL item is stamped."""
    body = await request.body()
    if not connectors.verify_teams(TEAMS_SECRET(), body, authorization):
        raise HTTPException(401, "invalid Teams HMAC signature")
    p = json.loads(body or b"{}"); data = p.get("value") or p.get("data") or {}
    item = str(data.get("item", "")); approve = data.get("tf_action") == "approve"; who = (p.get("from") or {}).get("name", "teams")
    from app.story.conductor import Call, call
    status, out = call(Call(method="POST", path=f"/api/hitl/{item}", body={"approve": approve, "note": f"via Teams by {who}"}))
    store.audit(ORG, f"teams:{who}", "approval.teams", item, {"approve": approve, "status": status})
    return {"type": "message", "text": f"{'Approved' if approve else 'Rejected'} by {who}" if status < 400 else f"Could not record: {str(out)[:120]}"}


@router.post("/slack/preview")
def slack_preview(item: dict):
    return connectors.slack_send(ORG, item)


# ---------------------------------------------------------------- Jira
class JiraReq(BaseModel):
    task_id: str | None = None
    send: bool = False             # True: POST it when Jira is Live (Vault open); otherwise the payload is returned


@router.post("/jira/issue")
def jira_issue(req: JiraReq):
    try:
        r = _404(connectors.jira_issue, ORG, req.task_id, req.send)
    except connectors.VaultRefused as e:
        raise HTTPException(423, str(e)) from e
    except ValueError as e:
        raise HTTPException(422, str(e)) from e
    store.audit(ORG, ME, "jira.issue", r["task_id"], {"mode": r["mode"], "sent": r["sent"], "key": r.get("key")})
    return r


@router.get("/jira/status/{task_id}")
def jira_status(task_id: str):
    from app.factory import store as tstore
    t = tstore.load(task_id)
    if not t:
        raise HTTPException(404)
    v = t.get("validation", {})
    return {"task_id": task_id, "status": "Done" if v.get("oracle_passed") and not v.get("null_passed") else "To Do", "validation": v}


# ---------------------------------------------------------------- outbound webhooks
class WebhookReq(BaseModel):
    url: str = Field(max_length=500)
    events: list[str]


@router.get("/webhooks")
def webhooks_list():
    hooks = [store.as_json({k: v for k, v in h.items() if k != "secret"}, "events") for h in store.q("select * from webhooks where org=?", (ORG,))]
    return {"events": connectors.EVENTS, "webhooks": hooks}


@router.post("/webhooks")
def webhooks_add(req: WebhookReq):
    return _404(connectors.add_webhook, ORG, req.url, req.events, ME)


@router.delete("/webhooks/{wid}")
def webhooks_delete(wid: str):
    if not store.q("select id from webhooks where id=? and org=?", (wid, ORG)):
        raise HTTPException(404)
    store.x("delete from webhooks where id=?", (wid,)); store.audit(ORG, ME, "webhook.delete", wid, {})
    return {"ok": True}


@router.post("/webhooks/{wid}/test")
def webhooks_test(wid: str):
    if not store.q("select id from webhooks where id=? and org=?", (wid, ORG)):
        raise HTTPException(404)
    d = connectors.deliver(ORG, "test.event", {"hello": "from TaskForge", "at": time.time()}, only=wid)
    store.audit(ORG, ME, "webhook.test", wid, {"status": d[0]["status"] if d else None})
    return d[0] if d else {}


@router.get("/deliveries")
def deliveries(limit: int = 100):
    return store.q("select d.* from deliveries d join webhooks w on w.id=d.webhook where w.org=? order by d.at desc limit ?", (ORG, min(limit, 1000)))


# ---------------------------------------------------------------- CSV data upload
@router.post("/data/upload")
async def data_upload(request: Request, metric: str | None = None):
    text = (await request.body()).decode("utf-8-sig", errors="replace")
    if len(text) > 2_000_000:
        raise HTTPException(413, "CSV over 2 MB")
    return _404(connectors.upload_csv, ORG, text, metric, ME)


@router.get("/data/series")
def data_series():
    return [store.as_json(r, "points") for r in store.q("select * from kpi_uploads where org=? order by at desc", (ORG,))]


# ---------------------------------------------------------------- workflows
class WorkflowReq(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    dag: dict
    schedule: str | None = None


@router.get("/workflows/templates")
def wf_templates():
    return [{"key": k, **{kk: vv for kk, vv in t.items()}} for k, t in workflows.TEMPLATES.items()]


@router.get("/workflows/catalog")
def wf_catalog():
    return {"triggers": workflows.TRIGGERS, "steps": sorted(workflows.STEPS), "actions": sorted(workflows.ACTIONS), "conditions": ["<var> <op> <literal>", "any_failed"]}


@router.get("/workflows")
def wf_list():
    return [store.as_json(w, "dag") for w in store.q("select * from workflows where org=? order by created desc", (ORG,))]


@router.post("/workflows")
def wf_create(req: WorkflowReq):
    return _404(workflows.create, ORG, req.name, req.dag, ME, None, req.schedule)


@router.post("/workflows/from-template/{key}")
def wf_from_template(key: str):
    return _404(workflows.from_template, ORG, key, ME)


@router.post("/workflows/from-story/{run_id}")
def wf_from_story(run_id: str):
    return _404(workflows.from_story, ORG, run_id, ME)


@router.get("/workflows/runs")
def wf_runs(workflow: str | None = None):
    return workflows.runs(ORG, workflow)


@router.get("/workflows/runs/{rid}")
def wf_run(rid: str):
    return _404(workflows.run_state, rid)


@router.get("/workflows/{wid}")
def wf_get(wid: str):
    return _404(workflows.get, ORG, wid)


@router.post("/workflows/{wid}/run")
def wf_run_now(wid: str, sync: bool = False, payload: dict | None = None):
    return _404(lambda: workflows.run(ORG, wid, ME, payload or {}, background=not sync))


@router.delete("/workflows/{wid}")
def wf_delete(wid: str):
    _404(workflows.get, ORG, wid)
    store.x("update workflows set enabled=0 where id=?", (wid,)); store.audit(ORG, ME, "workflow.disable", wid, {})
    return {"ok": True}


# ---------------------------------------------------------------- ROI
def _roi_args(engineers: int = 20, prs_per_week: int = 60, review_minutes: float = 25, review_share_saved: float = 0.3, hourly_cost_inr: float = 1500,
              incidents_per_month: float = 4, incident_cost_inr: float = 250_000, agent_tasks_per_month: int = 200, currency: str = "INR",
              vaccine_coverage: float = 0.25):
    return dict(engineers=max(1, engineers), prs_per_week=max(0, prs_per_week), review_minutes=max(0, review_minutes), review_share_saved=min(max(review_share_saved, 0), 1),
                hourly_cost_inr=max(0, hourly_cost_inr), incidents_per_month=max(0, incidents_per_month), incident_cost_inr=max(0, incident_cost_inr),
                agent_tasks_per_month=max(0, agent_tasks_per_month), currency=currency, vaccine_coverage=min(max(vaccine_coverage, 0), 1))


@router.get("/roi")
def roi_get(args: dict = Depends(_roi_args)):
    return roi.compute(**args)


@router.get("/roi.pdf")
def roi_pdf(args: dict = Depends(_roi_args)):
    from app.reports import markdown_pdf
    return Response(markdown_pdf(roi.markdown(roi.compute(**args))), media_type="application/pdf", headers={"Content-Disposition": 'attachment; filename="taskforge-roi.pdf"'})


# ---------------------------------------------------------------- keys, audit, admin
class KeyReq(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    role: str = "developer"


@router.get("/keys")
def keys_list():
    return store.list_keys(ORG)


@router.post("/keys")
def keys_create(req: KeyReq):
    return _404(store.create_key, ORG, req.name, req.role, ME)


@router.delete("/keys/{kid}")
def keys_revoke(kid: str):
    if not store.revoke_key(ORG, kid, ME):
        raise HTTPException(404)
    return {"ok": True}


@router.get("/audit")
def audit(limit: int = 500, actor: str | None = None, action: str | None = None):
    return store.audit_rows(ORG, limit, actor, action)


@router.get("/users")
def users():
    return store.q("select * from users where org=? order by created", (ORG,))


class RoleReq(BaseModel):
    role: str


@router.post("/users/{user_id}/role")
def user_role(user_id: str, req: RoleReq):
    if req.role not in store.ROLES:
        raise HTTPException(422, f"role must be one of {store.ROLES}")
    if not store.q("select id from users where id=? and org=?", (user_id, ORG)):
        raise HTTPException(404)
    store.x("update users set role=? where id=?", (req.role, user_id)); store.audit(ORG, ME, "user.role", user_id, {"role": req.role})
    return {"ok": True}


# ---------------------------------------------------------------- CI
@router.get("/ci/config", response_class=PlainTextResponse)
def ci_config(provider: str = "github", threshold: float = 0.0):
    if provider == "gitlab":
        return f"""# .gitlab-ci.yml — TaskForge Trust Court gate (generated)
taskforge-gate:
  stage: test
  image: python:3.12
  script:
    - pip install -r backend/requirements.txt
    - cd backend && python -m app.cli gate --base origin/$CI_MERGE_REQUEST_TARGET_BRANCH_NAME --threshold {threshold}
  rules:
    - if: $CI_PIPELINE_SOURCE == "merge_request_event"
"""
    return f"""# .github/workflows/taskforge-gate.yml — TaskForge Trust Court gate (generated)
name: TaskForge gate
on: [pull_request]
jobs:
  gate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with: {{ fetch-depth: 0 }}
      - uses: actions/setup-python@v5
        with: {{ python-version: "3.12" }}
      - run: pip install -r backend/requirements.txt
      - run: cd backend && python -m app.cli gate --base origin/${{{{ github.base_ref }}}} --threshold {threshold}
"""


# ---------------------------------------------------------------- MCP (catalogue + try-it for the UI)
@router.get("/mcp")
async def mcp_info():
    from app.business import mcp_server
    tools = await mcp_server.mcp.list_tools()
    return {"transport": {"stdio": "TASKFORGE_API_KEY=tfk_… python -m app.business.mcp_server", "http": "POST http://127.0.0.1:8077/mcp/ with Authorization: Bearer tfk_…"},
            "tools": [{"name": t.name, "description": t.description, "input_schema": t.inputSchema} for t in tools],
            "client_config": {"mcpServers": {"taskforge": {"command": "python", "args": ["-m", "app.business.mcp_server"], "cwd": "backend", "env": {"TASKFORGE_API_KEY": "tfk_…"}}}}}


class TryReq(BaseModel):
    tool: str
    args: dict = {}


@router.post("/mcp/try")
async def mcp_try(req: TryReq):
    from app.business import mcp_server
    if req.tool not in ("list_tasks", "get_evidence", "scan_supply_chain", "get_task_package", "play_story"):
        raise HTTPException(422, "try-it runs the read-only and fast tools; call the others from an MCP client")
    store.audit(ORG, ME, "mcp.try", req.tool, {})
    res = await mcp_server.mcp.call_tool(req.tool, req.args)
    blocks = res[0] if isinstance(res, tuple) else res
    return {"tool": req.tool, "content": [getattr(b, "text", str(b))[:20000] for b in blocks]}


# ---------------------------------------------------------------- public API v1 (API key + RBAC)
def key_role(need: str):
    def dep(authorization: str | None = Header(None)) -> dict:
        key = authorization[7:] if authorization and authorization.lower().startswith("bearer ") else ""
        row = store.verify_key(key)
        if not row:
            raise HTTPException(401, "missing or invalid API key (Authorization: Bearer tfk_…)")
        if not store.allowed(row["role"], need):
            store.audit(row["org"], f"key:{row['prefix']}", "rbac.denied", need, {"role": row["role"]})
            raise HTTPException(403, f"role {row['role']} cannot do this (needs {need})")
        return row
    return dep


@v1.get("/tasks")
def v1_tasks(department: str | None = None, line: str | None = None, limit: int = 100, k: dict = Depends(key_role("viewer"))):
    from app.business.mcp_server import list_tasks
    return list_tasks(department, line, limit)


@v1.get("/batches")
def v1_batches(k: dict = Depends(key_role("viewer"))):
    from app.business.mcp_server import _call
    t1 = _call("GET", "/api/track1"); m = _call("GET", "/api/evidence/merkle")
    return [{"id": "track1", "repo": t1["repository"]["repo_url"], "ref": t1["repository"]["ref"], "tasks": [t["task_id"] for t in t1["tasks"]], "batch_hash": t1.get("batch_hash")},
            {"id": "bank", "tasks": m["leaves"], "merkle_root": m["root"]}]


@v1.get("/verdicts")
def v1_verdicts(limit: int = 50, k: dict = Depends(key_role("viewer"))):
    from app.config import DATA_DIR
    out = []
    try:
        for line in reversed((DATA_DIR / "bus.jsonl").read_text(encoding="utf-8").splitlines()):
            e = json.loads(line)
            if e.get("type") == "trust.verdict":
                out.append({"title": e["title"], "at": e["at"], "hashes": e.get("hashes"), "data": e.get("data")})
                if len(out) >= limit:
                    break
    except OSError:
        pass
    return out


@v1.post("/workflows/{wid}/run")
def v1_workflow_run(wid: str, sync: bool = False, k: dict = Depends(key_role("developer"))):
    return _404(lambda: workflows.run(k["org"], wid, f"key:{k['prefix']}", {}, background=not sync))


@v1.post("/stories/{story_id}/run")
def v1_story_run(story_id: str, mode: str = "replay", k: dict = Depends(key_role("developer"))):
    from app.story import conductor
    try:
        r = conductor.start(story_id, mode if mode in ("live", "replay") else "replay")
    except KeyError as e:
        raise HTTPException(404, f"no story {story_id}") from e
    store.audit(k["org"], f"key:{k['prefix']}", "story.run", story_id, {"run": r.id})
    return {"run_id": r.id, "mode": r.mode, "events": f"/api/story/runs/{r.id}/stream"}

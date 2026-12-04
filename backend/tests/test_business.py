"""Business Integration (docs/16 §8): signatures, RBAC, key hashing, webhook retries, every template end-to-end in
Sandbox with audit + bus events, Vault-sealed refusals, MCP tool listing + calls (in-process and Streamable HTTP),
ROI formulas, Story → Workflow, CSV upload and the CI gate config."""
import json
import time

import pytest
from fastapi.testclient import TestClient

from app import vault
from app.business import connectors, mcp_server, roi, store, workflows
from app.main import app

c = TestClient(app)


@pytest.fixture(autouse=True)
def fresh_db(tmp_path, monkeypatch):
    store.reset(tmp_path / "biz.db")
    monkeypatch.setattr(connectors, "BACKOFF", [0, 0, 0])
    yield
    vault.set_enabled(False)
    store.reset()


def key(role):
    return c.post("/api/biz/keys", json={"name": f"{role} key", "role": role}).json()


# ---------------------------------------------------------------- signatures
def test_github_signature_and_webhook_runs_the_pr_gate():
    body = json.dumps(json.load(open("app/business/fixtures/github_pull_request.json"))).encode()
    assert connectors.verify_github("s", body, connectors.github_signature("s", body))
    assert not connectors.verify_github("s", body, connectors.github_signature("other", body))
    assert not connectors.verify_github("s", body, None)
    h = {"X-GitHub-Event": "pull_request", "content-type": "application/json"}
    assert c.post("/api/biz/github/webhook", content=body, headers={**h, "X-Hub-Signature-256": "sha256=bad"}).status_code == 401
    sig = connectors.github_signature("tf-demo-webhook-secret", body)
    r = c.post("/api/biz/github/webhook?sync=1", content=body, headers={**h, "X-Hub-Signature-256": sig})
    assert r.status_code == 202 and r.json()["status"] == "done", r.json()
    run = c.get(f"/api/biz/workflows/runs/{r.json()['run']}").json()
    steps = {s["node"]: s for s in run["steps"]}
    assert steps["trust"]["output"]["verdict"] == "REJECT"
    chk = steps["check"]["output"]
    assert chk["mode"] == "sandbox" and chk["would_send"]["check_run"]["body"]["conclusion"] == "failure"
    assert chk["would_send"]["check_run"]["body"]["head_sha"] == "3f1c2a9b7e5d4c3b2a1f0e9d8c7b6a5f4e3d2c1b"
    assert steps["slack"]["status"] == "done" and steps["slack"]["output"]["would_send"]["blocks"]
    actions = [a["action"] for a in c.get("/api/biz/audit").json()]
    assert "workflow.run" in actions and "workflow.completed" in actions
    ping = c.post("/api/biz/github/webhook", content=b"{}", headers={"X-GitHub-Event": "ping", "X-Hub-Signature-256": connectors.github_signature("tf-demo-webhook-secret", b"{}")})
    assert ping.json()["pong"] is True


def test_slack_signature_window_and_action():
    body = b"payload=" + json.dumps(json.load(open("app/business/fixtures/slack_action.json"))).encode()
    ts = str(int(time.time()))
    good = connectors.slack_signature("tf-demo-slack-secret", ts, body)
    assert connectors.verify_slack("tf-demo-slack-secret", body, ts, good)
    assert not connectors.verify_slack("tf-demo-slack-secret", body, str(int(time.time()) - 900), connectors.slack_signature("tf-demo-slack-secret", str(int(time.time()) - 900), body))
    assert c.post("/api/biz/slack/actions", content=body, headers={"X-Slack-Request-Timestamp": ts, "X-Slack-Signature": "v0=bad"}).status_code == 401
    r = c.post("/api/biz/slack/actions", content=body, headers={"X-Slack-Request-Timestamp": ts, "X-Slack-Signature": good, "content-type": "application/x-www-form-urlencoded"})
    assert r.status_code == 200 and r.json()["approve"] is True
    assert any(a["action"] == "approval.slack" for a in c.get("/api/biz/audit").json())


# ---------------------------------------------------------------- keys + RBAC
def test_keys_are_hashed_and_rbac_enforced():
    v, d = key("viewer"), key("developer")
    assert v["key"].startswith("tfk_") and v["prefix"] == v["key"][:10]
    raw = (store.DB_PATH).read_bytes()
    assert v["key"].encode() not in raw and d["key"].encode() not in raw              # only the scrypt hash is stored
    assert all("hash" not in k and "salt" not in k for k in c.get("/api/biz/keys").json())
    assert c.get("/api/biz/v1/tasks?limit=3").status_code == 401
    assert len(c.get("/api/biz/v1/tasks?limit=3", headers={"Authorization": f"Bearer {v['key']}"}).json()) == 3
    wf = c.post("/api/biz/workflows/from-template/agent-bakeoff").json()
    assert c.post(f"/api/biz/v1/workflows/{wf['id']}/run", headers={"Authorization": f"Bearer {v['key']}"}).status_code == 403
    ok = c.post(f"/api/biz/v1/workflows/{wf['id']}/run?sync=true", headers={"Authorization": f"Bearer {d['key']}"})
    assert ok.status_code == 200 and ok.json()["status"] == "done"
    assert any(a["action"] == "rbac.denied" for a in c.get("/api/biz/audit").json())
    c.delete(f"/api/biz/keys/{v['id']}")
    assert c.get("/api/biz/v1/tasks", headers={"Authorization": f"Bearer {v['key']}"}).status_code == 401
    assert c.post("/api/biz/keys", json={"name": "x", "role": "god"}).status_code == 422


# ---------------------------------------------------------------- webhooks
def test_webhook_retries_signature_sandbox_and_vault_refusal():
    bad = c.post("/api/biz/webhooks", json={"url": "http://127.0.0.1:9/hook", "events": ["verdict.issued"]}).json()
    d = c.post(f"/api/biz/webhooks/{bad['id']}/test").json()
    assert d["status"] == "failed" and d["attempts"] == 4                       # 1 try + 3 retries with backoff
    import hashlib, hmac
    assert d["signature"] == "sha256=" + hmac.new(bad["secret"].encode(), d["payload"].encode(), hashlib.sha256).hexdigest()
    sb = c.post("/api/biz/webhooks", json={"url": "sandbox://local", "events": ["workflow.completed"]}).json()
    assert c.post(f"/api/biz/webhooks/{sb['id']}/test").json()["status"] == "sandbox"
    ext = c.post("/api/biz/webhooks", json={"url": "https://example.com/hook", "events": ["workflow.completed"]}).json()
    vault.set_enabled(True)
    assert c.post(f"/api/biz/webhooks/{ext['id']}/test").json()["status"] == "refused"
    assert c.post("/api/biz/webhooks", json={"url": "ftp://x", "events": ["workflow.completed"]}).status_code == 422
    assert c.post("/api/biz/webhooks", json={"url": "https://x", "events": ["nope"]}).status_code == 422
    assert len(c.get("/api/biz/deliveries").json()) == 3


# ---------------------------------------------------------------- templates
@pytest.mark.parametrize("tpl", list(workflows.TEMPLATES))
def test_each_template_runs_end_to_end_in_sandbox(tpl):
    wf = c.post(f"/api/biz/workflows/from-template/{tpl}").json()
    r = c.post(f"/api/biz/workflows/{wf['id']}/run?sync=true").json()
    assert r["status"] == "done", [s for s in r["steps"] if s["status"] not in ("done", "skipped")]
    assert all(s["status"] in ("done", "skipped") for s in r["steps"]) and len(r["steps"]) == len(wf["dag"]["nodes"])
    assert {"workflow.create", "workflow.run", "workflow.completed"} <= {a["action"] for a in c.get("/api/biz/audit").json()}
    from app import bus
    assert any(e["type"] == "biz.workflow.completed" for e in bus.recent(50))


def test_vault_sealed_refuses_live_sends():
    c.post("/api/biz/integrations/github", json={"mode": "live", "secret": "ghp_example_token_not_real"})
    vault.set_enabled(True)
    assert c.post("/api/biz/integrations/slack", json={"mode": "live"}).status_code == 423
    assert c.post("/api/biz/integrations/github/test").json()["mode"] == "refused"
    wf = c.post("/api/biz/workflows/from-template/ai-pr-gate").json()
    r = c.post(f"/api/biz/workflows/{wf['id']}/run?sync=true").json()
    chk = next(s for s in r["steps"] if s["node"] == "check")
    assert chk["status"] == "refused" and "Vault" in chk["error"] and r["status"] == "failed"
    assert "ghp_example" not in json.dumps(c.get("/api/biz/integrations").json())     # secrets are write-only
    assert c.post("/api/biz/integrations/shopify", json={"mode": "live"}).status_code == 409


def test_bad_dags_are_rejected():
    for dag in [{"nodes": []}, {"nodes": [{"id": "a", "type": "rm -rf"}], "edges": []},
                {"nodes": [{"id": "a", "type": "trigger.manual"}, {"id": "b", "type": "condition", "params": {"expr": "__import__('os')"}}], "edges": [["a", "b"]]},
                {"nodes": [{"id": "a", "type": "tf.league"}, {"id": "b", "type": "tf.mentor"}], "edges": [["a", "b"], ["b", "a"]]}]:
        assert c.post("/api/biz/workflows", json={"name": "x", "dag": dag}).status_code == 422, dag
    assert workflows.condition("score >= 0.8", {"score": 0.9}, False) and not workflows.condition("verdict == REJECT", {"verdict": "MERGE-SAFE"}, False)


# ---------------------------------------------------------------- MCP
def test_mcp_tools_list_and_call():
    info = c.get("/api/biz/mcp").json()
    assert set(mcp_server.TOOLS) <= {t["name"] for t in info["tools"]} and all(t["input_schema"] for t in info["tools"])
    r = c.post("/api/biz/mcp/try", json={"tool": "get_evidence", "args": {}}).json()
    assert "merkle" in r["content"][0]
    assert c.post("/api/biz/mcp/try", json={"tool": "generate_tasks", "args": {}}).status_code == 422


def test_mcp_streamable_http_with_api_key():
    k = key("developer")["key"]
    h = {"Accept": "application/json, text/event-stream", "Content-Type": "application/json"}
    with TestClient(app) as tc:                                   # lifespan starts the MCP session manager
        assert tc.post("/mcp/", json={"jsonrpc": "2.0", "id": 1, "method": "tools/list"}, headers=h).status_code == 401
        h["Authorization"] = f"Bearer {k}"
        init = tc.post("/mcp/", headers=h, json={"jsonrpc": "2.0", "id": 0, "method": "initialize", "params": {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "test", "version": "1"}}})
        assert init.status_code == 200 and init.json()["result"]["serverInfo"]["name"] == "taskforge"
        tl = tc.post("/mcp/", headers=h, json={"jsonrpc": "2.0", "id": 1, "method": "tools/list"})
        assert {t["name"] for t in tl.json()["result"]["tools"]} >= set(mcp_server.TOOLS)
        call = tc.post("/mcp/", headers=h, json={"jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": {"name": "scan_supply_chain", "arguments": {"text": "import requests\nimport reqeusts_toolbelt_pro\n", "filename": "x.py"}}})
        assert call.status_code == 200 and "verdict" in call.json()["result"]["content"][0]["text"]


# ---------------------------------------------------------------- ROI, story → workflow, CSV, CI
def test_roi_formulas_and_badges():
    r = c.get("/api/biz/roi?prs_per_week=60&review_minutes=25&review_share_saved=0.3&hourly_cost_inr=1000&incidents_per_month=4&incident_cost_inr=100000&agent_tasks_per_month=0").json()
    out = {o["name"]: o for o in r["outputs"]}
    assert out["Review hours saved / month"]["value"] == 32.5                       # 60 × 52/12 × 25/60 × 0.3
    assert out["Review value / month"]["value"] == 32500
    catch = next(i for i in r["inputs"] if i["name"] == "catch_rate")
    assert catch["source"] == "measured" and out["Incident value / month"]["value"] == round(4 * 0.25 * catch["value"] * 100000)   # default vaccine_coverage 0.25
    assert all(o["formula"] for o in r["outputs"]) and {i["source"] for i in r["inputs"]} == {"measured", "assumed"}
    assert out["Total value / month"]["value"] == out["Review value / month"]["value"] + out["Incident value / month"]["value"] + out["Agent routing savings / month"]["value"]
    assert c.get("/api/biz/roi.pdf").content[:4] == b"%PDF"


def test_story_to_workflow(monkeypatch):
    from app.story import conductor
    monkeypatch.setattr(conductor.Run, "_wait", lambda self, s: None)
    r = conductor.start("ai-pr-gate", "replay", background=False)
    wf = c.post(f"/api/biz/workflows/from-story/{r.id}").json()
    types = [n["type"] for n in wf["dag"]["nodes"]]
    assert types[0] == "trigger.story.completed" and "tf.trust.evaluate" in types and "tf.supply.scan" in types
    assert c.post("/api/biz/workflows/from-story/nope").status_code == 404


def test_csv_upload_ci_config_and_overview():
    r = c.post("/api/biz/data/upload", content="date,orders,revenue\n2026-11-01,120,\"45,000\"\n2026-11-02,140,52000\n").json()
    assert {s["metric"] for s in r["series"]} == {"orders", "revenue"} and r["series"][0]["source"] == "uploaded"
    assert c.post("/api/biz/data/upload", content="a,b\nx,y\n").status_code == 422
    assert "app.cli gate" in c.get("/api/biz/ci/config?provider=github").text and "merge_request_event" in c.get("/api/biz/ci/config?provider=gitlab").text
    ov = c.get("/api/biz/overview").json()
    assert len(ov["modes"]) == 4 and {i["mode"] for i in ov["integrations"]} == {"sandbox", "live", "planned"} and ov["gaps"]


def test_teams_connector_card_signature_and_action():
    import base64
    sec = "dGYtZGVtby10ZWFtcy1zZWNyZXQ="
    body = json.dumps({"from": {"name": "priya"}, "value": {"tf_action": "reject", "item": "demo-approval"}}).encode()
    good = connectors.teams_signature(sec, body)
    assert connectors.verify_teams(sec, body, good) and not connectors.verify_teams(sec, body + b" ", good)
    assert not connectors.verify_teams(sec, body, "HMAC " + base64.b64encode(b"x" * 32).decode()) and not connectors.verify_teams("%%%", body, good)
    assert c.post("/api/biz/teams/actions", content=body, headers={"Authorization": "HMAC bad"}).status_code == 401
    r = c.post("/api/biz/teams/actions", content=body, headers={"Authorization": good})
    assert r.status_code == 200 and r.json()["type"] == "message"
    card = c.get("/api/biz/integrations/teams/payload").json()
    assert card["attachments"][0]["content"]["type"] == "AdaptiveCard" and len(card["attachments"][0]["content"]["actions"]) == 2
    assert any(i["type"] == "teams" and i["mode"] == "sandbox" for i in c.get("/api/biz/integrations").json())
    wf = c.post("/api/biz/workflows", json={"name": "t", "dag": {"nodes": [{"id": "a", "type": "trigger.manual"}, {"id": "b", "type": "teams.post", "params": {"title": "hi"}}], "edges": [["a", "b"]]}}).json()
    run = c.post(f"/api/biz/workflows/{wf['id']}/run?sync=true").json()
    assert run["status"] == "done" and run["steps"][1]["output"]["would_send"]["attachments"]

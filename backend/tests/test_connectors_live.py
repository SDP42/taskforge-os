"""Live connector paths (docs/19 E1/E2), with no real provider: `connectors._post` is replaced by a recorder that
answers like the provider would, and outbound webhooks go to a real HTTP server on 127.0.0.1 that verifies the
X-TaskForge-Signature-256 header itself. Nothing leaves the machine."""
import base64
import hashlib
import hmac
import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest
from fastapi.testclient import TestClient

from app import vault
from app.business import connectors, store
from app.main import app

c = TestClient(app)


class Resp:
    def __init__(self, code=200, body=None):
        self.status_code = code; self._b = body if body is not None else {}

    def json(self):
        if isinstance(self._b, Exception):
            raise self._b
        return self._b


@pytest.fixture(autouse=True)
def fresh_db(tmp_path, monkeypatch):
    store.reset(tmp_path / "biz.db")
    monkeypatch.setattr(connectors, "BACKOFF", [0, 0, 0])
    yield
    vault.set_enabled(False)
    store.reset()


@pytest.fixture
def sent(monkeypatch):
    calls, answers = [], []

    def fake(url, **kw):
        calls.append({"url": url, **kw})
        return answers.pop(0) if answers else Resp(201, {"ok": True, "key": "TF-7", "id": 1})
    monkeypatch.setattr(connectors, "_post", fake)
    return calls, answers


def live(type_, secret, config=None):
    body = {"mode": "live", "secret": secret}
    if config is not None:
        body["config"] = config
    r = c.post(f"/api/biz/integrations/{type_}", json=body)
    assert r.status_code == 200, r.text
    assert r.json()["has_secret"] and "secret" not in r.json()


def test_github_live_posts_check_run_and_comment_with_bearer_token(sent):
    calls, _ = sent
    live("github", "ghp_fake_token_for_tests")
    v = {"verdict": "REJECT", "balance": -2.0, "reasons": ["mutant survived"], "comment": "## REJECT"}
    out = connectors.github_send(store.DEMO_ORG, connectors.github_check_payload("acme/shop", "a" * 40, v), pr=12)
    assert out["mode"] == "live" and out["sent"] and out["ok"]
    assert [x["url"] for x in calls] == ["https://api.github.com/repos/acme/shop/check-runs", "https://api.github.com/repos/acme/shop/issues/12/comments"]
    assert calls[0]["headers"]["Authorization"] == "Bearer ghp_fake_token_for_tests"
    assert calls[0]["json"]["conclusion"] == "failure" and calls[0]["json"]["head_sha"] == "a" * 40
    # no PR number → no comment to PR #0
    calls.clear()
    out = connectors.github_send("org_demo", connectors.github_check_payload("acme/shop", "b" * 40, v))
    assert len(calls) == 1 and out["responses"][1]["skipped"]
    # a crafted repo name cannot redirect the token elsewhere
    with pytest.raises(ValueError):
        connectors.github_send("org_demo", connectors.github_check_payload("acme/../../evil", "c" * 40, v), pr=1)


def test_github_live_reports_provider_failure(sent):
    calls, answers = sent
    live("github", "ghp_fake")
    answers += [Resp(403, {"message": "Resource not accessible"}), Resp(201)]
    out = connectors.github_send("org_demo", connectors.github_check_payload("acme/shop", "a" * 40, {"verdict": "MERGE-SAFE"}), pr=3)
    assert out["ok"] is False and out["responses"][0]["status"] == 403


def test_slack_live_uses_bot_token_and_reads_ok_false(sent):
    calls, answers = sent
    live("slack", "xoxb-fake")
    out = connectors.slack_send("org_demo", {"title": "Ship it?", "id": "h1"})
    assert out["ok"] and calls[0]["url"] == "https://slack.com/api/chat.postMessage"
    assert calls[0]["headers"]["Authorization"] == "Bearer xoxb-fake" and calls[0]["json"]["blocks"][3]["elements"][0]["value"] == "h1"
    answers.append(Resp(200, {"ok": False, "error": "channel_not_found"}))
    out = connectors.slack_send("org_demo", {"title": "again"})
    assert out["ok"] is False and out["error"] == "channel_not_found"


def test_teams_live_posts_adaptive_card_to_https_webhook_only(sent):
    calls, _ = sent
    live("teams", "https://example.webhook.office.com/webhookb2/abc")
    out = connectors.teams_send("org_demo", {"title": "Approve?", "id": "t1"})
    assert out["ok"] and calls[0]["url"].startswith("https://example.webhook.office.com/")
    assert calls[0]["json"]["attachments"][0]["content"]["type"] == "AdaptiveCard"
    live("teams", "http://insecure.example/hook")
    with pytest.raises(ValueError):
        connectors.teams_send("org_demo", {"title": "x"})


def test_jira_live_send_uses_basic_auth_and_adf(sent):
    calls, _ = sent
    live("jira", "jira-api-token", {"project": "SHOP", "site": "acme", "email": "bot@acme.example"})
    preview = c.post("/api/biz/jira/issue", json={}).json()           # without send: payload only
    assert preview["sent"] is False and preview["mode"] == "live" and not calls
    assert preview["would_send"]["url"] == "https://acme.atlassian.net/rest/api/3/issue"
    assert preview["would_send"]["body"]["fields"]["description"]["type"] == "doc"
    r = c.post("/api/biz/jira/issue", json={"send": True}).json()
    assert r["sent"] and r["ok"] and r["key"] == "TF-7" and r["issue_url"] == "https://acme.atlassian.net/browse/TF-7"
    assert calls[0]["headers"]["Authorization"] == "Basic " + base64.b64encode(b"bot@acme.example:jira-api-token").decode()
    assert calls[0]["json"]["fields"]["project"]["key"] == "SHOP"
    assert "jira-api-token" not in json.dumps(c.get("/api/biz/integrations").json())


def test_jira_live_rejects_unsafe_site_and_respects_vault(sent):
    calls, _ = sent
    live("jira", "tok", {"site": "evil.com/x?", "email": "a@b.c"})
    r = c.post("/api/biz/jira/issue", json={"send": True})
    assert r.status_code == 422 and not calls
    live("jira", "tok", {"site": "acme", "email": "a@b.c"})
    vault.set_enabled(True)
    assert c.post("/api/biz/jira/issue", json={"send": True}).status_code == 423 and not calls
    assert c.post("/api/biz/integrations/teams", json={"mode": "live"}).status_code == 423


# ---------------------------------------------------------------- outbound webhooks to a real local receiver
class Receiver(BaseHTTPRequestHandler):
    secret = ""; got: list = []; codes: list = []

    def do_POST(self):  # noqa: N802
        body = self.rfile.read(int(self.headers.get("content-length", 0)))
        expect = "sha256=" + hmac.new(Receiver.secret.encode(), body, hashlib.sha256).hexdigest()
        valid = hmac.compare_digest(expect, self.headers.get("X-TaskForge-Signature-256", ""))
        Receiver.got.append({"event": self.headers.get("X-TaskForge-Event"), "valid": valid, "body": json.loads(body)})
        code = Receiver.codes.pop(0) if Receiver.codes else (204 if valid else 401)
        self.send_response(code); self.end_headers()

    def log_message(self, *a):
        pass


@pytest.fixture
def receiver():
    srv = HTTPServer(("127.0.0.1", 0), Receiver)
    Receiver.got = []; Receiver.codes = []
    t = threading.Thread(target=srv.serve_forever, daemon=True); t.start()
    yield f"http://127.0.0.1:{srv.server_address[1]}/hook"
    srv.shutdown(); srv.server_close()


def test_webhook_delivered_to_real_receiver_with_valid_signature(receiver):
    wh = c.post("/api/biz/webhooks", json={"url": receiver, "events": ["verdict.issued"]}).json()
    Receiver.secret = wh["secret"]
    out = connectors.deliver("org_demo", "verdict.issued", {"verdict": "REJECT"})
    assert out[0]["status"] == "delivered" and out[0]["code"] == 204 and out[0]["attempts"] == 1
    assert Receiver.got[0]["valid"] and Receiver.got[0]["event"] == "verdict.issued" and Receiver.got[0]["body"]["data"]["verdict"] == "REJECT"
    # a wrong secret on the receiver side is a 401 and not retried
    Receiver.secret = "whsec_wrong"
    assert connectors.deliver("org_demo", "verdict.issued", {})[0]["status"] == "failed" and len(Receiver.got) == 2
    # loopback is still allowed with the Vault sealed (0 B egress)
    Receiver.secret = wh["secret"]; vault.set_enabled(True)
    assert connectors.deliver("org_demo", "verdict.issued", {})[0]["status"] == "delivered"


def test_webhook_retries_5xx_then_succeeds(receiver):
    wh = c.post("/api/biz/webhooks", json={"url": receiver, "events": ["batch.completed"]}).json()
    Receiver.secret = wh["secret"]; Receiver.codes = [503, 429]
    d = connectors.deliver("org_demo", "batch.completed", {"n": 1})[0]
    assert d["status"] == "delivered" and d["attempts"] == 3 and len(Receiver.got) == 3

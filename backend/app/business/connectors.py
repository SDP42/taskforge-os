"""Connectors (docs/16 §8.3). Each one is honest about its mode:

* sandbox — builds the exact payload it would send (GitHub check run + PR comment, Slack Block Kit, Jira issue), stores
  it and returns it for the UI's "View payload"; nothing leaves the machine;
* live    — only when the integration has credentials AND the Private Vault is open; a sealed Vault refuses the send
  and records the refusal;
* planned — a card with no backend yet (data connectors), except CSV upload, which is real.

Inbound signatures are verified the way the providers specify: GitHub `X-Hub-Signature-256` (HMAC-SHA256 of the raw
body), Slack `X-Slack-Signature` (`v0=` HMAC-SHA256 of `v0:{timestamp}:{body}`, 5-minute replay window).
"""
from __future__ import annotations

import csv
import hashlib
import hmac
import io
import json
import time
from urllib.parse import urlparse

from app.business import store

EVENTS = ["task.validated", "batch.completed", "verdict.issued", "approval.requested", "workflow.completed", "story.ending"]


class VaultRefused(PermissionError):
    pass


def vault_sealed() -> bool:
    try:
        from app import vault
        return vault.enabled()
    except Exception:  # noqa: BLE001
        return False


def integration(org: str, type_: str) -> dict | None:
    r = store.q("select * from integrations where org=? and type=?", (org, type_))
    return store.as_json(r[0], "config", "last_test") if r else None


def mode_for(org: str, type_: str) -> str:
    """The effective mode for a send: live only with credentials and an open Vault."""
    it = integration(org, type_)
    if not it:
        return "sandbox"
    if it["mode"] == "live" and type_ in ("github", "slack", "jira", "teams"):
        if not it.get("secret"):
            return "sandbox"
        if vault_sealed():
            raise VaultRefused(f"Private Vault is sealed: live {type_} send refused (0 B egress). Unseal the Vault or use Sandbox.")
    return it["mode"]


def touch(org: str, type_: str) -> None:
    store.x("update integrations set last_event=? where org=? and type=?", (time.time(), org, type_))


# ---------------------------------------------------------------- signatures
def github_signature(secret: str, body: bytes) -> str:
    return "sha256=" + hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()


def verify_github(secret: str, body: bytes, header: str | None) -> bool:
    return bool(header) and hmac.compare_digest(github_signature(secret, body), header)


def slack_signature(secret: str, ts: str, body: bytes) -> str:
    return "v0=" + hmac.new(secret.encode(), f"v0:{ts}:".encode() + body, hashlib.sha256).hexdigest()


def verify_slack(secret: str, body: bytes, ts: str | None, header: str | None, now: float | None = None) -> bool:
    if not ts or not header or not ts.isdigit() or abs((now or time.time()) - int(ts)) > 300:
        return False
    return hmac.compare_digest(slack_signature(secret, ts, body), header)


# ---------------------------------------------------------------- GitHub
def github_check_payload(repo: str, sha: str, verdict: dict, threshold: float = 0.0) -> dict:
    v = verdict.get("verdict", "?"); bal = verdict.get("balance", 0)
    conclusion = "success" if v == "MERGE-SAFE" or (v != "REJECT" and bal >= threshold) else "failure"
    return {
        "check_run": {"method": "POST", "url": f"https://api.github.com/repos/{repo}/check-runs",
                      "body": {"name": "TaskForge Trust Court", "head_sha": sha, "status": "completed", "conclusion": conclusion,
                               "output": {"title": f"Trust Court: {v} (balance {bal})", "summary": "\n".join(f"- {r}" for r in verdict.get("reasons", [])[:8])}}},
        "comment": {"method": "POST", "url": f"https://api.github.com/repos/{repo}/issues/{{pr}}/comments", "body": {"body": verdict.get("comment", "")}},
        "conclusion": conclusion,
    }


def github_send(org: str, payload: dict, pr: int | None = None) -> dict:
    mode = mode_for(org, "github"); touch(org, "github")
    if mode != "live":
        return {"mode": "sandbox", "sent": False, "would_send": payload}
    import httpx
    tok = store.unseal(integration(org, "github")["secret"])
    h = {"Authorization": f"Bearer {tok}", "Accept": "application/vnd.github+json"}
    out = []
    for part in ("check_run", "comment"):
        p = payload[part]; url = p["url"].replace("{pr}", str(pr or 0))
        r = httpx.post(url, json=p["body"], headers=h, timeout=10); out.append({"part": part, "status": r.status_code})
    return {"mode": "live", "sent": True, "responses": out}


# ---------------------------------------------------------------- Slack
def slack_blocks(item: dict) -> dict:
    title = item.get("title", "Approval needed")
    return {"channel": item.get("channel", "#approvals"), "text": title, "blocks": [
        {"type": "header", "text": {"type": "plain_text", "text": "TaskForge needs a human stamp"}},
        {"type": "section", "text": {"type": "mrkdwn", "text": f"*{title}*\n{item.get('why', '')}"}},
        {"type": "context", "elements": [{"type": "mrkdwn", "text": f"risk: {item.get('risk', 'n/a')} · id `{item.get('id', '')}`"}]},
        {"type": "actions", "elements": [
            {"type": "button", "style": "primary", "text": {"type": "plain_text", "text": "Approve"}, "action_id": "tf_approve", "value": str(item.get("id", ""))},
            {"type": "button", "style": "danger", "text": {"type": "plain_text", "text": "Reject"}, "action_id": "tf_reject", "value": str(item.get("id", ""))}]}]}


def slack_send(org: str, item: dict) -> dict:
    mode = mode_for(org, "slack"); touch(org, "slack"); msg = slack_blocks(item)
    if mode != "live":
        return {"mode": "sandbox", "sent": False, "would_send": msg}
    import httpx
    r = httpx.post("https://slack.com/api/chat.postMessage", json=msg, headers={"Authorization": f"Bearer {store.unseal(integration(org, 'slack')['secret'])}"}, timeout=10)
    return {"mode": "live", "sent": True, "status": r.status_code}


# ---------------------------------------------------------------- Microsoft Teams
def teams_signature(b64_secret: str, body: bytes) -> str:
    """Teams outgoing webhooks: `Authorization: HMAC <base64(HMAC-SHA256(base64decode(secret), body))>`."""
    import base64
    return "HMAC " + base64.b64encode(hmac.new(base64.b64decode(b64_secret), body, hashlib.sha256).digest()).decode()


def verify_teams(b64_secret: str, body: bytes, header: str | None) -> bool:
    try:
        return bool(header) and hmac.compare_digest(teams_signature(b64_secret, body), header)
    except (ValueError, TypeError):
        return False


def teams_card(item: dict) -> dict:
    """An Adaptive Card (v1.5) approval message, as Teams Workflows / incoming webhooks accept it."""
    title = item.get("title", "Approval needed")
    return {"type": "message", "attachments": [{"contentType": "application/vnd.microsoft.card.adaptive", "content": {
        "$schema": "http://adaptivecards.io/schemas/adaptive-card.json", "type": "AdaptiveCard", "version": "1.5",
        "body": [{"type": "TextBlock", "text": "TaskForge needs a human stamp", "weight": "Bolder", "size": "Medium"},
                 {"type": "TextBlock", "text": title, "wrap": True},
                 {"type": "TextBlock", "text": str(item.get("why", "")), "wrap": True, "isSubtle": True},
                 {"type": "FactSet", "facts": [{"title": "risk", "value": str(item.get("risk", "n/a"))}, {"title": "id", "value": str(item.get("id", ""))}]}],
        "actions": [{"type": "Action.Submit", "title": "Approve", "data": {"tf_action": "approve", "item": str(item.get("id", ""))}},
                    {"type": "Action.Submit", "title": "Reject", "data": {"tf_action": "reject", "item": str(item.get("id", ""))}}]}}]}


def teams_send(org: str, item: dict) -> dict:
    mode = mode_for(org, "teams"); touch(org, "teams"); card = teams_card(item)
    if mode != "live":
        return {"mode": "sandbox", "sent": False, "would_send": card}
    import httpx
    url = store.unseal(integration(org, "teams")["secret"])           # the Teams Workflows / incoming-webhook URL is the secret
    if not url or not url.startswith("https://"):
        raise ValueError("Teams live mode needs an https:// incoming-webhook URL as its secret")
    r = httpx.post(url, json=card, timeout=10)
    return {"mode": "live", "sent": True, "status": r.status_code}


# ---------------------------------------------------------------- Jira (tickets from tasks via factory/tickets.py)
def jira_issue(org: str, task_id: str | None = None) -> dict:
    from app.factory import store as tstore, tickets
    tasks = tstore.load_all()
    t = next((x for x in tasks if x["id"] == task_id), None) if task_id else next((x for x in tasks if x["line"] == "mutation"), tasks[0])
    if not t:
        raise KeyError(task_id)
    tk = tickets.render(t)
    proj = (integration(org, "jira") or {}).get("config", {}).get("project", "TF")
    issue = {"fields": {"project": {"key": proj}, "issuetype": {"name": "Bug" if t["line"] == "mutation" else "Story"},
                        "summary": tk.get("title") or t["title"], "description": tk.get("body") or tk.get("markdown") or "", "labels": ["taskforge", t["department"], t["line"]]}}
    mode = mode_for(org, "jira"); touch(org, "jira")
    return {"mode": mode if mode == "live" else "sandbox", "sent": False, "task_id": t["id"], "would_send": {"method": "POST", "url": "https://{site}.atlassian.net/rest/api/3/issue", "body": issue}}


# ---------------------------------------------------------------- outbound webhooks (HMAC-SHA256, retries with backoff)
def add_webhook(org: str, url: str, events: list[str], actor: str) -> dict:
    bad = [e for e in events if e not in EVENTS]
    if bad:
        raise ValueError(f"unknown events {bad}; choose from {EVENTS}")
    u = urlparse(url)
    if u.scheme not in ("https", "http", "sandbox"):
        raise ValueError("url must be https://, http:// or sandbox://")
    import secrets as s
    wid = store.uid("wh"); secret = "whsec_" + s.token_hex(16)
    store.x("insert into webhooks values (?,?,?,?,?,?,?)", (wid, org, url, json.dumps(events), store.seal(secret), 1, time.time()))
    store.audit(org, actor, "webhook.create", wid, {"url": url, "events": events})
    return {"id": wid, "url": url, "events": events, "secret": secret, "note": "signing secret shown once"}


BACKOFF = [0.5, 1.0, 2.0]


def deliver(org: str, event: str, data: dict, only: str | None = None, sleep=time.sleep) -> list[dict]:
    hooks = [store.as_json(h, "events") for h in store.q("select * from webhooks where org=? and active=1", (org,))]
    out = []
    for h in hooks:
        if only and h["id"] != only:
            continue
        if not only and event not in h["events"]:
            continue
        body = json.dumps({"event": event, "at": time.time(), "data": data}, default=str).encode()
        sig = "sha256=" + hmac.new(store.unseal(h["secret"]).encode(), body, hashlib.sha256).hexdigest()
        did = store.uid("dlv"); u = urlparse(h["url"]); status, code, err, attempts, t0 = "failed", None, None, 0, time.time()
        if u.scheme == "sandbox":
            status, code, attempts = "sandbox", 0, 1
        elif vault_sealed() and u.hostname not in ("127.0.0.1", "localhost", "::1"):
            status, err = "refused", "Private Vault sealed: outbound webhook refused (0 B egress)"
        else:
            import httpx
            for i in range(len(BACKOFF) + 1):
                attempts = i + 1
                try:
                    r = httpx.post(h["url"], content=body, headers={"content-type": "application/json", "X-TaskForge-Event": event, "X-TaskForge-Signature-256": sig}, timeout=5)
                    code = r.status_code
                    if r.status_code < 300:
                        status = "delivered"; err = None; break
                    err = f"HTTP {r.status_code}"
                    if r.status_code < 500 and r.status_code != 429:
                        break                                        # a 4xx will not get better by retrying
                except Exception as e:  # noqa: BLE001
                    err = str(e)[:200]
                if i < len(BACKOFF):
                    sleep(BACKOFF[i])
        d = {"id": did, "webhook": h["id"], "event": event, "payload": body.decode(), "status": status, "attempts": attempts, "code": code,
             "latency_ms": int((time.time() - t0) * 1000), "error": err, "at": time.time(), "signature": sig}
        store.x("insert into deliveries values (?,?,?,?,?,?,?,?,?,?)", tuple(d[k] for k in ("id", "webhook", "event", "payload", "status", "attempts", "code", "latency_ms", "error", "at")))
        out.append(d)
    if out:
        touch(org, "webhooks")
    return out


# ---------------------------------------------------------------- CSV data upload → KPI series ("uploaded")
def upload_csv(org: str, text: str, metric: str | None, actor: str) -> dict:
    rows = list(csv.DictReader(io.StringIO(text)))
    if not rows:
        raise ValueError("CSV is empty or has no header")
    cols = list(rows[0].keys())
    tcol = next((c for c in cols if c.lower() in ("date", "time", "timestamp", "day", "week", "month")), cols[0])
    num_cols = [c for c in cols if c != tcol and all(_num(r.get(c)) is not None for r in rows if (r.get(c) or "").strip())]
    if not num_cols:
        raise ValueError("no numeric column found")
    series = []
    for c in ([metric] if metric in num_cols else num_cols):
        pts = [[r[tcol], _num(r[c])] for r in rows if _num(r.get(c)) is not None]
        sid = store.uid("kpi")
        store.x("insert into kpi_uploads values (?,?,?,?,?,?,?)", (sid, org, c, "", json.dumps(pts), "uploaded", time.time()))
        series.append({"id": sid, "metric": c, "points": len(pts), "latest": pts[-1][1] if pts else None, "source": "uploaded"})
    store.audit(org, actor, "data.upload", ",".join(s["metric"] for s in series), {"rows": len(rows), "time_column": tcol})
    touch(org, "csv")
    return {"time_column": tcol, "series": series, "rows": len(rows)}


def _num(v):
    try:
        return float(str(v).replace(",", "").replace("₹", "").strip())
    except (TypeError, ValueError):
        return None


def test_integration(org: str, type_: str, actor: str) -> dict:
    it = integration(org, type_)
    if not it:
        raise KeyError(type_)
    if it["mode"] == "planned":
        res = {"ok": False, "mode": "planned", "message": "Planned — no connector yet. CSV upload is the real path for your own numbers today."}
    else:
        try:
            m = mode_for(org, type_)
            res = {"ok": True, "mode": m, "message": "Sandbox: payloads are built and stored, nothing leaves this machine." if m == "sandbox" else "Live credentials present and Vault open."}
        except VaultRefused as e:
            res = {"ok": False, "mode": "refused", "message": str(e)}
    store.x("update integrations set last_test=? where id=?", (json.dumps({**res, "at": time.time()}), it["id"]))
    store.audit(org, actor, "integration.test", type_, res)
    return res

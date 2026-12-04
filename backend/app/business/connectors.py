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
import re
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
    conclusion = "success" if v == "APPROVE" or (v != "REJECT" and bal >= threshold) else "failure"

    def line(r) -> str:   # Trust Court reasons are dicts ({side, text, weight}); older callers pass plain strings
        if isinstance(r, dict):
            mark = {"against": "✗", "for": "✓"}.get(r.get("side"), "·")
            return f"- {mark} {r.get('text', '')} (weight {float(r.get('weight', 0)):.2f})"
        return f"- {r}"
    return {
        "check_run": {"method": "POST", "url": f"https://api.github.com/repos/{repo}/check-runs",
                      "body": {"name": "TaskForge Trust Court", "head_sha": sha, "status": "completed", "conclusion": conclusion,
                               "output": {"title": f"Trust Court: {v} (balance {bal})", "summary": "\n".join(line(r) for r in verdict.get("reasons", [])[:8])}}},
        "comment": {"method": "POST", "url": f"https://api.github.com/repos/{repo}/issues/{{pr}}/comments", "body": {"body": verdict.get("comment", "")}},
        "conclusion": conclusion,
    }


def _post(url: str, **kw):
    """The one place live connectors leave the machine (tests monkeypatch this or httpx.post)."""
    import httpx
    return httpx.post(url, timeout=10, **kw)


def _ok(code: int) -> bool:
    return 200 <= code < 300


GH_PATH = re.compile(r"^/repos/[\w.-]+/[\w.-]+/(check-runs|issues/\d+/comments)$")


def github_send(org: str, payload: dict, pr: int | None = None) -> dict:
    mode = mode_for(org, "github"); touch(org, "github")
    if mode != "live":
        return {"mode": "sandbox", "sent": False, "would_send": payload}
    tok = store.unseal(integration(org, "github")["secret"])
    h = {"Authorization": f"Bearer {tok}", "Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28"}
    out = []
    for part in ("check_run", "comment"):
        if part == "comment" and not pr:
            out.append({"part": part, "skipped": "no pull request number"}); continue
        p = payload[part]; url = p["url"].replace("{pr}", str(int(pr or 0)))
        u = urlparse(url)
        if u.scheme != "https" or u.hostname != "api.github.com" or not GH_PATH.match(u.path):
            raise ValueError(f"refusing to send GitHub {part} to {url!r}")
        r = _post(url, json=p["body"], headers=h); out.append({"part": part, "status": r.status_code})
    return {"mode": "live", "sent": True, "ok": all(_ok(o["status"]) for o in out if "status" in o), "responses": out}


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
    r = _post("https://slack.com/api/chat.postMessage", json=msg, headers={"Authorization": f"Bearer {store.unseal(integration(org, 'slack')['secret'])}"})
    try:
        body = r.json()
    except ValueError:
        body = {}
    # Slack answers 200 with {"ok": false, "error": ...} for most failures
    return {"mode": "live", "sent": True, "status": r.status_code, "ok": _ok(r.status_code) and bool(body.get("ok")), "error": body.get("error")}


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
    url = store.unseal(integration(org, "teams")["secret"])           # the Teams Workflows / incoming-webhook URL is the secret
    if not url or urlparse(url).scheme != "https" or not urlparse(url).hostname:
        raise ValueError("Teams live mode needs an https:// incoming-webhook URL as its secret")
    r = _post(url, json=card)
    return {"mode": "live", "sent": True, "status": r.status_code, "ok": _ok(r.status_code)}


# ---------------------------------------------------------------- Jira (tickets from tasks via factory/tickets.py)
SITE = re.compile(r"^[a-z0-9][a-z0-9-]{0,62}$")


def adf(text: str) -> dict:
    """Jira Cloud REST v3 wants descriptions in Atlassian Document Format, not plain strings."""
    paras = [p.strip() for p in str(text or "").split("\n\n") if p.strip()] or ["(no description)"]
    return {"type": "doc", "version": 1, "content": [{"type": "paragraph", "content": [{"type": "text", "text": p[:32000]}]} for p in paras[:50]]}


def jira_issue(org: str, task_id: str | None = None, send: bool = False) -> dict:
    """Build the Jira issue for a task. With `send=True` and Live mode (site + email in config, API token as the
    write-only secret, Vault open) it is POSTed with Basic auth; otherwise the exact payload is returned."""
    from app.factory import store as tstore, tickets
    tasks = tstore.load_all()
    t = next((x for x in tasks if x["id"] == task_id), None) if task_id else next((x for x in tasks if x["line"] == "mutation"), tasks[0] if tasks else None)
    if not t:
        raise KeyError(task_id)
    tk = tickets.render(t)
    cfg = (integration(org, "jira") or {}).get("config", {}) or {}
    proj = cfg.get("project", "TF")
    issue = {"fields": {"project": {"key": proj}, "issuetype": {"name": "Bug" if t["line"] == "mutation" else "Story"},
                        "summary": (tk.get("title") or t["title"])[:254], "description": adf(tk.get("body") or tk.get("markdown") or ""),
                        "labels": ["taskforge", re.sub(r"\s+", "-", str(t["department"])), t["line"]]}}
    mode = mode_for(org, "jira"); touch(org, "jira")
    site = str(cfg.get("site", "")).strip().lower()
    url = f"https://{site if SITE.match(site) else '{site}'}.atlassian.net/rest/api/3/issue"
    base = {"task_id": t["id"], "would_send": {"method": "POST", "url": url, "body": issue}}
    if mode != "live" or not send:
        return {"mode": "live" if mode == "live" else "sandbox", "sent": False, **base}
    email = str(cfg.get("email", "")).strip()
    if not SITE.match(site) or "@" not in email:
        raise ValueError("Jira live mode needs config.site (the <site> in <site>.atlassian.net) and config.email")
    import base64
    auth = base64.b64encode(f"{email}:{store.unseal(integration(org, 'jira')['secret'])}".encode()).decode()
    r = _post(url, json=issue, headers={"Authorization": f"Basic {auth}", "Accept": "application/json"})
    try:
        body = r.json()
    except ValueError:
        body = {}
    return {"mode": "live", "sent": True, "ok": _ok(r.status_code), "status": r.status_code, "task_id": t["id"],
            "key": body.get("key"), "issue_url": f"https://{site}.atlassian.net/browse/{body['key']}" if body.get("key") else None,
            "error": None if _ok(r.status_code) else str(body.get("errors") or body.get("errorMessages") or r.status_code)[:300]}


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
            for i in range(len(BACKOFF) + 1):
                attempts = i + 1
                try:
                    r = _post(h["url"], content=body, headers={"content-type": "application/json", "X-TaskForge-Event": event, "X-TaskForge-Signature-256": sig})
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
            if type_ == "csv":   # local upload: no credentials, nothing is sent anywhere
                n = store.q("select count(*) as n from kpi_uploads where org=?", (org,))[0]["n"]
                res = {"ok": True, "mode": m, "message": f"Local upload, no credentials needed. {n} series stored on this machine."}
            else:
                res = {"ok": True, "mode": m, "message": "Sandbox: payloads are built and stored, nothing leaves this machine." if m == "sandbox" else "Live credentials present and Vault open."}
        except VaultRefused as e:
            res = {"ok": False, "mode": "refused", "message": str(e)}
    store.x("update integrations set last_test=? where id=?", (json.dumps({**res, "at": time.time()}), it["id"]))
    store.audit(org, actor, "integration.test", type_, res)
    return res

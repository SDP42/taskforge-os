"""Business store (docs/16 §8.3): SQLite via stdlib sqlite3 at backend/data/business.db (gitignored).

Orgs, users (admin/reviewer/developer/viewer), API keys (scrypt-hashed, only the prefix is kept in clear), integrations
(secrets Fernet-encrypted with a key from TASKFORGE_SECRET_KEY, or a per-install key file), webhooks + deliveries,
workflows + runs + step runs, and an append-only audit log. Every write goes to the audit log and the Evidence Bus.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
import sqlite3
import threading
import time
from pathlib import Path
from typing import Any

from app.config import DATA_DIR

DB_PATH = Path(os.getenv("TASKFORGE_BIZ_DB", str(DATA_DIR / "business.db")))
ROLES = ["viewer", "developer", "reviewer", "admin"]          # ascending privilege
_lock = threading.RLock()
_conn: sqlite3.Connection | None = None

SCHEMA = """
create table if not exists orgs (id text primary key, name text, plan text, created real);
create table if not exists users (id text primary key, org text, email text, name text, role text, created real);
create table if not exists api_keys (id text primary key, org text, name text, prefix text, hash text, salt text, role text,
  created real, last_used real, revoked real);
create table if not exists integrations (id text primary key, org text, type text, mode text, config text, secret text,
  last_test text, last_event real, updated real);
create table if not exists webhooks (id text primary key, org text, url text, events text, secret text, active integer, created real);
create table if not exists deliveries (id text primary key, webhook text, event text, payload text, status text, attempts integer,
  code integer, latency_ms integer, error text, at real);
create table if not exists workflows (id text primary key, org text, name text, template text, dag text, schedule text,
  enabled integer, created real);
create table if not exists workflow_runs (id text primary key, workflow text, trigger text, status text, context text,
  started real, finished real);
create table if not exists step_runs (id text primary key, run text, node text, type text, status text, output text, error text,
  ms integer, at real);
create table if not exists audit_log (id integer primary key autoincrement, org text, actor text, action text, target text,
  detail text, at real);
create table if not exists kpi_uploads (id text primary key, org text, metric text, unit text, points text, source text, at real);
"""


def db() -> sqlite3.Connection:
    global _conn
    with _lock:
        if _conn is None:
            DB_PATH.parent.mkdir(parents=True, exist_ok=True)
            _conn = sqlite3.connect(DB_PATH, check_same_thread=False, isolation_level=None)
            _conn.row_factory = sqlite3.Row
            _conn.executescript(SCHEMA)
            seed()
        return _conn


def reset(path: Path | None = None) -> None:
    """Tests: point the store at a fresh file."""
    global _conn, DB_PATH
    with _lock:
        if _conn is not None:
            _conn.close()
        _conn = None
        if path is not None:
            DB_PATH = path


def q(sql: str, args: tuple = ()) -> list[dict]:
    with _lock:
        return [dict(r) for r in db().execute(sql, args).fetchall()]


def x(sql: str, args: tuple = ()) -> None:
    with _lock:
        db().execute(sql, args)


def uid(prefix: str) -> str:
    return f"{prefix}_{secrets.token_hex(5)}"


# ---------------------------------------------------------------- secrets at rest
def _fernet():
    from cryptography.fernet import Fernet
    k = os.getenv("TASKFORGE_SECRET_KEY")
    if not k:
        kf = DB_PATH.parent / ".biz_secret_key"
        if not kf.exists():
            kf.write_text(Fernet.generate_key().decode(), encoding="utf-8", newline="\n"); kf.chmod(0o600)
        k = kf.read_text(encoding="utf-8").strip()
    raw = k.encode()
    try:
        return Fernet(raw)
    except ValueError:                                   # any passphrase → a valid Fernet key
        return Fernet(base64.urlsafe_b64encode(hashlib.sha256(raw).digest()))


def seal(secret: str | None) -> str | None:
    return _fernet().encrypt(secret.encode()).decode() if secret else None


def unseal(token: str | None) -> str | None:
    return _fernet().decrypt(token.encode()).decode() if token else None


# ---------------------------------------------------------------- API keys (scrypt)
def _hash(key: str, salt: bytes) -> str:
    return hashlib.scrypt(key.encode(), salt=salt, n=2 ** 14, r=8, p=1, dklen=32).hex()


def create_key(org: str, name: str, role: str, actor: str = "admin") -> dict:
    if role not in ROLES:
        raise ValueError(f"role must be one of {ROLES}")
    key = "tfk_" + secrets.token_urlsafe(24); salt = os.urandom(16); kid = uid("key")
    x("insert into api_keys values (?,?,?,?,?,?,?,?,?,?)", (kid, org, name, key[:10], _hash(key, salt), salt.hex(), role, time.time(), None, None))
    audit(org, actor, "api_key.create", kid, {"name": name, "role": role, "prefix": key[:10]})
    return {"id": kid, "name": name, "role": role, "prefix": key[:10], "key": key, "note": "shown once — only a scrypt hash is stored"}


def verify_key(key: str) -> dict | None:
    if not key or not key.startswith("tfk_"):
        return None
    for row in q("select * from api_keys where prefix=? and revoked is null", (key[:10],)):
        if hmac.compare_digest(_hash(key, bytes.fromhex(row["salt"])), row["hash"]):
            x("update api_keys set last_used=? where id=?", (time.time(), row["id"]))
            return row
    return None


def revoke_key(org: str, kid: str, actor: str = "admin") -> bool:
    if not q("select id from api_keys where id=? and org=? and revoked is null", (kid, org)):
        return False
    x("update api_keys set revoked=? where id=?", (time.time(), kid))
    audit(org, actor, "api_key.revoke", kid, {})
    return True


def list_keys(org: str) -> list[dict]:
    return [{k: v for k, v in r.items() if k not in ("hash", "salt")} for r in q("select * from api_keys where org=? order by created desc", (org,))]


def allowed(role: str, need: str) -> bool:
    return ROLES.index(role) >= ROLES.index(need)


# ---------------------------------------------------------------- audit
def audit(org: str, actor: str, action: str, target: str = "", detail: dict | None = None, bus_event: bool = True) -> None:
    x("insert into audit_log (org, actor, action, target, detail, at) values (?,?,?,?,?,?)",
      (org, actor, action, target, json.dumps(detail or {}, default=str), time.time()))
    if bus_event:
        try:
            from app import bus
            bus.emit(f"biz.{action}", f"Business: {action} {target}".strip(), "info", data={"actor": actor, **(detail or {})})
        except Exception:  # noqa: BLE001
            pass


def audit_rows(org: str, limit: int = 500, actor: str | None = None, action: str | None = None) -> list[dict]:
    sql, args = "select * from audit_log where org=?", [org]
    if actor:
        sql += " and actor=?"; args.append(actor)
    if action:
        sql += " and action like ?"; args.append(f"{action}%")
    rows = q(sql + " order by id desc limit ?", (*args, min(max(limit, 1), 5000)))
    for r in rows:
        r["detail"] = json.loads(r["detail"] or "{}")
    return rows


# ---------------------------------------------------------------- seed (the demo org the local UI acts as)
DEMO_ORG = "org_demo"
DEMO_ACTOR = "you@demo.local"
INTEGRATIONS = [
    ("github", "sandbox", {"repo": "acme/storefront", "threshold": 0.0}),
    ("ci", "sandbox", {"provider": "github-actions"}),
    ("slack", "sandbox", {"channel": "#approvals"}),
    ("teams", "sandbox", {"channel": "Approvals"}),
    ("jira", "sandbox", {"project": "TF"}),
    ("webhooks", "sandbox", {}),
    ("csv", "live", {}),
    ("shopify", "planned", {}), ("zoho-books", "planned", {}), ("freshdesk", "planned", {}), ("ga4", "planned", {}),
]


def seed() -> None:
    c = _conn
    if c.execute("select 1 from orgs where id=?", (DEMO_ORG,)).fetchone():
        have = {r[0] for r in c.execute("select type from integrations where org=?", (DEMO_ORG,))}
        for t, mode, cfg in INTEGRATIONS:            # connectors added in later versions appear in existing installs
            if t not in have:
                c.execute("insert into integrations values (?,?,?,?,?,?,?,?,?)", (uid("int"), DEMO_ORG, t, mode, json.dumps(cfg), None, None, None, time.time()))
        return
    now = time.time()
    c.execute("insert into orgs values (?,?,?,?)", (DEMO_ORG, "Acme Retail (demo)", "open-core", now))
    for email, name, role in [(DEMO_ACTOR, "You", "admin"), ("priya@demo.local", "Priya (reviewer)", "reviewer"),
                              ("arjun@demo.local", "Arjun (developer)", "developer"), ("meera@demo.local", "Meera (viewer)", "viewer")]:
        c.execute("insert into users values (?,?,?,?,?,?)", (uid("usr"), DEMO_ORG, email, name, role, now))
    for t, mode, cfg in INTEGRATIONS:
        c.execute("insert into integrations values (?,?,?,?,?,?,?,?,?)", (uid("int"), DEMO_ORG, t, mode, json.dumps(cfg), None, None, None, now))
    c.execute("insert into audit_log (org, actor, action, target, detail, at) values (?,?,?,?,?,?)", (DEMO_ORG, "system", "org.seed", DEMO_ORG, "{}", now))


def as_json(row: dict, *fields: str) -> dict:
    for f in fields:
        if isinstance(row.get(f), str):
            try:
                row[f] = json.loads(row[f])
            except ValueError:
                pass
    return row


def jdump(v: Any) -> str:
    return json.dumps(v, default=str)

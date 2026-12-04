"""N25 Skill Passport — a signed, offline-verifiable credential for a skill session.

A session = the holder's seeded interview pack (3 validated tasks, easy/medium/hard). Each submission is scored by
running the task's real FAIL_TO_PASS / PASS_TO_PASS tests in the sandbox (no self-reported scores). The credential holds:
seed, task ids + content hashes, scores, time, hint count, a Merkle inclusion proof per task against the benchmark root,
and an Ed25519 signature (pyca/cryptography, Apache-2.0/BSD) over the canonical JSON. Anyone with the issuer public key
can verify it offline: signature check + recompute each Merkle path. QR via `qrcode` (BSD).
"""
from __future__ import annotations

import base64
import hashlib
import io
import json
import time
from collections import Counter

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey, Ed25519PublicKey

from app import evidence
from app.config import DATA_DIR
from app.factory import store
from app.factory.sandbox import run_tests

KEY = DATA_DIR / "passport_ed25519.pem"      # gitignored; created on first use
STORE = DATA_DIR / "passports"
VERSION = "tf-passport/1"


def _key() -> Ed25519PrivateKey:
    if KEY.exists():
        return serialization.load_pem_private_key(KEY.read_bytes(), password=None)  # type: ignore[return-value]
    k = Ed25519PrivateKey.generate()
    KEY.parent.mkdir(parents=True, exist_ok=True)
    KEY.write_bytes(k.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()))
    KEY.chmod(0o600)
    return k


def _b64(b: bytes) -> str:
    return base64.urlsafe_b64encode(b).decode().rstrip("=")


def _unb64(s: str) -> bytes:
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


def issuer_public_key() -> str:
    return _b64(_key().public_key().public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw))


def canonical(body: dict) -> bytes:
    return json.dumps(body, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()


def score_submission(task: dict, patch: dict[str, str]) -> dict:
    """Execution-verified score: run the task's own tests on the submitted files."""
    run = run_tests(task["department"], {**task["starter_files"], **patch})
    passed = set(run.passed)
    f2p, p2p = task["tests"]["fail_to_pass"], task["tests"]["pass_to_pass"]
    f_ok, p_ok = sum(t in passed for t in f2p), sum(t in passed for t in p2p)
    return {"solved": f_ok == len(f2p) and p_ok == len(p2p), "f2p": f"{f_ok}/{len(f2p)}", "p2p": f"{p_ok}/{len(p2p)}",
            "score": round(0.8 * f_ok / max(1, len(f2p)) + 0.2 * p_ok / max(1, len(p2p)), 3)}


def issue(holder: str, role: str = "backend", submissions: dict[str, dict[str, str]] | None = None,
          demo_solver: str | None = "oracle", hints: int = 0, minutes: float | None = None) -> dict:
    """Issue a passport. `submissions` maps task_id → {path: source}. Tasks without a submission are either played by
    `demo_solver` (clearly marked in the credential) or scored as unsolved."""
    from app import extras
    from app.factory.solvers import SOLVERS
    holder = holder.strip()[:80]
    if not holder:
        raise ValueError("holder is required")
    pack = extras.interview_pack(holder, role)
    tasks = {t["id"]: t for t in store.load_all()}
    m = evidence.merkle()
    results, skills = [], Counter()
    for item in pack["tasks"]:
        t = tasks[item["id"]]
        if submissions and item["id"] in submissions:
            patch, source = submissions[item["id"]], "holder"
        elif demo_solver:
            patch, source = SOLVERS[demo_solver](t), f"demo:{demo_solver}"
        else:
            patch, source = {}, "none"
        s = score_submission(t, patch)
        p = evidence.proof(item["id"])
        results.append({"task_id": t["id"], "title": t["title"], "difficulty": item["difficulty"], "content_hash": t["content_hash"],
                        "submission_hash": hashlib.sha256(canonical(patch)).hexdigest(), "submitted_by": source, **s,
                        "merkle_proof": {"leaf": p["leaf"], "path": p["path"]}})
        if s["solved"]:
            skills.update(t.get("skills", []))
    solved = sum(r["solved"] for r in results)
    body = {"v": VERSION, "holder": holder, "role": role, "seed": pack["seed"], "issued_at": int(time.time()),
            "merkle_root": m["root"], "tasks": results, "solved": solved, "total": len(results),
            "score": round(sum(r["score"] for r in results) / max(1, len(results)), 3),
            "minutes": minutes if minutes is not None else sum(i["minutes"] for i in pack["tasks"]), "hints": int(hints),
            "skills": sorted(skills), "issuer": {"name": "TaskForge OS", "alg": "Ed25519", "public_key": issuer_public_key()}}
    sig = _key().sign(canonical(body))
    cred_id = hashlib.sha256(sig).hexdigest()[:16]
    cred = {"id": cred_id, "body": body, "signature": _b64(sig)}
    STORE.mkdir(parents=True, exist_ok=True)
    (STORE / f"{cred_id}.json").write_text(json.dumps(cred, indent=2), encoding="utf-8", newline="\n")
    try:
        from app import bus
        bus.emit("passport.issued", f"Skill Passport issued to {holder}: {solved}/{len(results)} solved", "success",
                 seed=pack["seed"], hashes=[cred_id, m["root"]], data={"score": body["score"]})
    except Exception:  # noqa: BLE001
        pass
    return cred


def _walk(leaf: str, path: list[dict]) -> str:
    h = leaf
    for p in path:
        h = evidence._h(p["hash"], h) if p["side"] == "left" else evidence._h(h, p["hash"])
    return h


def verify(cred: dict, trusted_key: str | None = None) -> dict:
    """Offline checks (signature + Merkle paths) need nothing but the credential and the issuer key."""
    checks = []
    try:
        body, sig = cred["body"], _unb64(cred["signature"])
        key_b64 = body["issuer"]["public_key"]
    except (KeyError, TypeError, ValueError):
        return {"valid": False, "checks": [{"name": "format", "ok": False, "detail": "not a TaskForge passport"}]}
    trusted = trusted_key or issuer_public_key()
    checks.append({"name": "issuer key", "ok": key_b64 == trusted, "detail": "matches the TaskForge issuer key" if key_b64 == trusted else "signed by an unknown key"})
    try:
        Ed25519PublicKey.from_public_bytes(_unb64(key_b64)).verify(sig, canonical(body))
        checks.append({"name": "signature", "ok": True, "detail": "Ed25519 signature valid — nothing was edited"})
    except (InvalidSignature, ValueError):
        checks.append({"name": "signature", "ok": False, "detail": "signature does not match — the credential was altered"})
    for t in body.get("tasks", []):
        p = t.get("merkle_proof", {})
        ok = p.get("leaf") == t.get("content_hash") and _walk(p.get("leaf", ""), p.get("path", [])) == body.get("merkle_root")
        checks.append({"name": f"proof {t.get('task_id')}", "ok": ok, "detail": "task is in the signed benchmark root" if ok else "Merkle path does not reach the root"})
    valid = all(c["ok"] for c in checks)
    online = {"current_root": evidence.merkle()["root"]}
    online["root_is_current"] = online["current_root"] == body.get("merkle_root")
    return {"valid": valid, "id": cred.get("id"), "holder": body.get("holder"), "checks": checks, "online": online}


def load(cred_id: str) -> dict:
    if not cred_id.isalnum():
        raise ValueError("bad id")
    p = STORE / f"{cred_id}.json"
    if not p.exists():
        raise KeyError(cred_id)
    return json.loads(p.read_text(encoding="utf-8"))


def recent(limit: int = 20) -> list[dict]:
    if not STORE.exists():
        return []
    out = []
    for p in sorted(STORE.glob("*.json"), key=lambda p: p.stat().st_mtime, reverse=True)[:limit]:
        c = json.loads(p.read_text(encoding="utf-8"))
        out.append({"id": c["id"], "holder": c["body"]["holder"], "solved": c["body"]["solved"], "total": c["body"]["total"],
                    "score": c["body"]["score"], "issued_at": c["body"]["issued_at"]})
    return out


def qr_svg(cred_id: str, base_url: str = "http://localhost:5173") -> str:
    import qrcode
    import qrcode.image.svg
    img = qrcode.make(f"{base_url}/os?passport={cred_id}", image_factory=qrcode.image.svg.SvgPathImage, box_size=8, border=2)
    buf = io.BytesIO()
    img.save(buf)
    return buf.getvalue().decode()

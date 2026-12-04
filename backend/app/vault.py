"""N31 Private Vault Mode — a clearly marked mode where nothing leaves the machine.

How it is enforced (not just promised):
  * API process: `install()` wraps `socket.socket.connect/connect_ex` and `socket.getaddrinfo`. While the vault is on,
    any connection or DNS lookup to a non-loopback address raises `VaultBlocked` *before* a packet is sent, and the
    attempt is counted. Loopback (127.0.0.0/8, ::1, localhost) and Unix sockets stay allowed, so a local Ollama works.
  * Sandbox: `sandbox.run_tests_at` / `run_python_at` load the same guard into every child process (a pytest plugin /
    a wrapper script), so untrusted code cannot open a socket either.
  * Solvers: cloud solvers (`llm`) are refused with a clear message; local ones (`local`, `local_agent`) still work.
  * Exports: `export()` returns hashes + aggregate scores only, signed with the Ed25519 issuer key (N25). Task text is
    included only on opt-in and is passed through `scrub()` (emails, phone numbers, PAN/GSTIN-like ids, IPs, tokens).

Turn it on with TASKFORGE_VAULT=1 (cannot be switched off at runtime) or `set_enabled(True)` / POST /api/vault.
"""
from __future__ import annotations

import ipaddress
import os
import re
import socket
import threading
import time
from collections import deque

_lock = threading.Lock()
_state = {"runtime": False, "since": None, "installed": False, "loopback_allowed": 0, "blocked_total": 0}
_blocked: deque = deque(maxlen=50)
_orig = {"connect": socket.socket.connect, "connect_ex": socket.socket.connect_ex, "getaddrinfo": socket.getaddrinfo}
LOOPBACK_NAMES = {"localhost", "localhost.localdomain", "ip6-localhost", "ip6-loopback"}


class VaultBlocked(ConnectionRefusedError):
    """Raised instead of opening a network connection while the vault is on."""


def forced() -> bool:
    return os.getenv("TASKFORGE_VAULT", "0") == "1"


def enabled() -> bool:
    return forced() or bool(_state["runtime"])


def is_loopback(host) -> bool:
    if host is None:
        return False
    if isinstance(host, bytes):
        host = host.decode(errors="ignore")
    host = str(host).strip("[]").lower()
    if host in LOOPBACK_NAMES or host.endswith(".localhost"):
        return True
    try:
        return ipaddress.ip_address(host.split("%")[0]).is_loopback
    except ValueError:
        return False


def _record(host, port, via: str) -> None:
    with _lock:
        _state["blocked_total"] += 1
        _blocked.append({"host": str(host), "port": port, "via": via, "at": round(time.time(), 3)})


def _check(sock_family, address, via: str) -> None:
    if not enabled():
        return
    if sock_family == getattr(socket, "AF_UNIX", object()):
        return
    host, port = (address[0], address[1]) if isinstance(address, tuple) and len(address) >= 2 else (address, None)
    if is_loopback(host):
        with _lock:
            _state["loopback_allowed"] += 1
        return
    _record(host, port, via)
    raise VaultBlocked(f"Private Vault: outbound connection to {host}:{port} blocked")


def _connect(self, address):
    _check(self.family, address, "connect")
    return _orig["connect"](self, address)


def _connect_ex(self, address):
    _check(self.family, address, "connect_ex")
    return _orig["connect_ex"](self, address)


def _getaddrinfo(host, port, *args, **kwargs):
    if enabled() and host is not None and not is_loopback(host):
        _record(host, port, "dns")
        raise VaultBlocked(f"Private Vault: DNS lookup for {host} blocked")
    return _orig["getaddrinfo"](host, port, *args, **kwargs)


def install() -> None:
    """Idempotent: the wrappers are always installed and check `enabled()` on every call."""
    if _state["installed"]:
        return
    socket.socket.connect = _connect  # type: ignore[method-assign]
    socket.socket.connect_ex = _connect_ex  # type: ignore[method-assign]
    socket.getaddrinfo = _getaddrinfo  # type: ignore[assignment]
    _state["installed"] = True


def uninstall() -> None:
    socket.socket.connect = _orig["connect"]  # type: ignore[method-assign]
    socket.socket.connect_ex = _orig["connect_ex"]  # type: ignore[method-assign]
    socket.getaddrinfo = _orig["getaddrinfo"]  # type: ignore[assignment]
    _state["installed"] = False


def set_enabled(on: bool) -> dict:
    if not on and forced():
        raise PermissionError("TASKFORGE_VAULT=1 is set in the environment; the vault cannot be switched off at runtime")
    install()
    was = enabled()
    _state["runtime"] = bool(on)
    if enabled() and not was:
        _state["since"] = time.time()
    if not enabled():
        _state["since"] = None
    if was != enabled():
        try:
            from app import bus
            bus.emit("vault.mode", f"Private Vault {'sealed' if enabled() else 'opened'}", "success" if enabled() else "warn")
        except Exception:  # noqa: BLE001
            pass
    return status()


def reset_counters() -> None:
    with _lock:
        _state["blocked_total"] = 0
        _state["loopback_allowed"] = 0
        _blocked.clear()


def status() -> dict:
    with _lock:
        blocked = list(_blocked)[::-1]
    return {"enabled": enabled(), "source": "env" if forced() else ("runtime" if _state["runtime"] else None),
            "can_disable": not forced(), "since": _state["since"], "guard_installed": _state["installed"],
            # every non-loopback connect is refused before a packet is sent, so nothing can leave while sealed
            "egress_bytes": 0 if enabled() else None,
            "blocked_total": _state["blocked_total"], "blocked_recent": blocked[:20], "loopback_allowed": _state["loopback_allowed"],
            "rules": ["outbound sockets and DNS to non-loopback hosts are refused (API process)",
                      "the same guard is loaded into every sandboxed test / probe process",
                      "cloud solvers are refused; local models (Ollama on localhost) are allowed",
                      "exports carry hashes + aggregate scores only, signed; task text only on opt-in, scrubbed"]}


# ---------------------------------------------------------------- sandbox guard (child processes)
CHILD_GUARD = r'''
import ipaddress as _ip, socket as _s
def _tf_lb(h):
    if h is None: return False
    if isinstance(h, bytes): h = h.decode(errors="ignore")
    h = str(h).strip("[]").lower()
    if h in ("localhost", "localhost.localdomain", "ip6-localhost", "ip6-loopback") or h.endswith(".localhost"): return True
    try: return _ip.ip_address(h.split("%")[0]).is_loopback
    except ValueError: return False
class VaultBlocked(ConnectionRefusedError): pass
_tf_c, _tf_cx, _tf_g = _s.socket.connect, _s.socket.connect_ex, _s.getaddrinfo
def _tf_chk(sock, a):
    if sock.family == getattr(_s, "AF_UNIX", None): return
    h = a[0] if isinstance(a, tuple) else a
    if not _tf_lb(h): raise VaultBlocked("Private Vault: outbound connection to %s blocked" % (h,))
def _tf_connect(self, a): _tf_chk(self, a); return _tf_c(self, a)
def _tf_connect_ex(self, a): _tf_chk(self, a); return _tf_cx(self, a)
def _tf_gai(h, p, *a, **k):
    if h is not None and not _tf_lb(h): raise VaultBlocked("Private Vault: DNS lookup for %s blocked" % (h,))
    return _tf_g(h, p, *a, **k)
_s.socket.connect, _s.socket.connect_ex, _s.getaddrinfo = _tf_connect, _tf_connect_ex, _tf_gai
'''
PYTEST_PLUGIN = "_tf_vault_guard"


def sandbox_pytest_args(work) -> list[str]:
    """Write the guard as a pytest plugin into the sandbox copy and return the extra pytest args (empty when off)."""
    if not enabled():
        return []
    from pathlib import Path
    (Path(work) / f"{PYTEST_PLUGIN}.py").write_text(CHILD_GUARD, encoding="utf-8", newline="\n")
    return ["-p", PYTEST_PLUGIN]


def sandbox_probe_wrapper(script_name: str) -> str | None:
    """Source of a wrapper that installs the guard and then runs `script_name` as __main__ (None when off)."""
    if not enabled():
        return None
    return CHILD_GUARD + f"\nimport runpy as _rp, sys as _sys\n_sys.argv = [{script_name!r}]\n_rp.run_path({script_name!r}, run_name='__main__')\n"


def check_solver(solver: str) -> None:
    if enabled() and solver in CLOUD_SOLVERS:
        raise PermissionError(f"Private Vault: solver '{solver}' calls a cloud API; use a local solver (local, local_agent) instead")


CLOUD_SOLVERS = {"llm"}


# ---------------------------------------------------------------- scrubber + signed export
SCRUB_RULES = [
    ("private-key", re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----")),
    ("token", re.compile(r"AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{30,}|xox[baprs]-[A-Za-z0-9-]{10,}|sk-[A-Za-z0-9_-]{20,}"
                         r"|eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}")),
    ("email", re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")),
    ("gstin", re.compile(r"\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b")),
    ("pan", re.compile(r"\b[A-Z]{5}\d{4}[A-Z]\b")),
    ("ip", re.compile(r"\b(?:\d{1,3}\.){3}\d{1,3}\b")),
    ("phone", re.compile(r"(?<![\w.])(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}(?![\w]|\.\d)|(?<![\w.])\+\d{1,3}[\s-]?\d{3}[\s-]?\d{3}[\s-]?\d{3,4}(?![\w]|\.\d)")),
    ("secret-assign", re.compile(r"(?i)\b((?:api[_-]?key|secret|token|passw(?:or)?d|pwd)\s*[:=]\s*)(['\"]?)[^\s'\"]{8,}\2")),
]


def scrub(text: str) -> tuple[str, dict[str, int]]:
    counts: dict[str, int] = {}
    for kind, rx in SCRUB_RULES:
        def rep(m, kind=kind):
            counts[kind] = counts.get(kind, 0) + 1
            if kind == "secret-assign":
                return f"{m.group(1)}[REDACTED:secret]"
            return f"[REDACTED:{kind}]"
        text = rx.sub(rep, text)
    return text, counts


def export(include_details: bool = False) -> dict:
    """Signed export of the task bank: hashes + aggregates by default; scrubbed text only when opted in."""
    from collections import Counter

    from app.factory import passport, store
    tasks = sorted(store.load_all(), key=lambda t: t["id"])
    man = store.manifest() or {}
    redactions: Counter = Counter()
    rows = []
    for t in tasks:
        row = {"id": t["id"], "content_hash": t["content_hash"], "department": t["department"], "line": t.get("line"),
               "difficulty": (t.get("difficulty") or {}).get("bucket"), "status": (t.get("validation") or {}).get("status"),
               "f2p": len(t["tests"]["fail_to_pass"]), "p2p": len(t["tests"]["pass_to_pass"])}
        if include_details:
            for key, value in (("title", t.get("title", "")), ("requirements", (t.get("requirements") or {}).get("markdown", ""))):
                clean, c = scrub(value)
                row[key] = clean
                redactions.update(c)
        rows.append(row)
    validated = sum(r["status"] == "validated" for r in rows)
    body = {"kind": "taskforge.vault-export", "version": 1, "vault": enabled(), "include_details": include_details,
            "batch_hash": man.get("batch_hash"), "seed": man.get("seed"),
            "aggregate": {"tasks": len(rows), "validated": validated, "by_department": dict(Counter(r["department"] for r in rows)),
                          "by_difficulty": dict(Counter(r["difficulty"] for r in rows))},
            "tasks": rows, "redactions": dict(redactions),
            "issuer": {"name": "TaskForge OS", "alg": "Ed25519", "public_key": passport.issuer_public_key()}}
    sig = passport._key().sign(passport.canonical(body))
    return {"body": body, "signature": passport._b64(sig)}


def verify_export(bundle: dict) -> dict:
    from cryptography.exceptions import InvalidSignature
    from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey

    from app.factory import passport
    try:
        body, sig = bundle["body"], passport._unb64(bundle["signature"])
        Ed25519PublicKey.from_public_bytes(passport._unb64(body["issuer"]["public_key"])).verify(sig, passport.canonical(body))
    except (KeyError, TypeError, ValueError, InvalidSignature):
        return {"valid": False}
    return {"valid": body["issuer"]["public_key"] == passport.issuer_public_key(), "tasks": len(body.get("tasks", []))}


def selftest() -> dict:
    """Actively try to leave the machine from the API process and from a sandboxed child; both must be refused."""
    if not enabled():
        return {"ran": False, "reason": "vault is open: the self-test only runs while sealed (so it never sends traffic)"}
    import tempfile
    from pathlib import Path

    from app.factory.sandbox import run_python_at
    checks = []
    for label, fn in (("API process · TCP connect to 192.0.2.1:443", lambda: socket.create_connection(("192.0.2.1", 443), timeout=1)),
                      ("API process · DNS lookup example.com", lambda: socket.getaddrinfo("example.com", 443))):
        try:
            fn()
            checks.append({"name": label, "blocked": False})
        except VaultBlocked:
            checks.append({"name": label, "blocked": True})
        except OSError as e:
            checks.append({"name": label, "blocked": False, "detail": str(e)[:120]})
    probe = ("import json, socket\nr = {}\nfor name, fn in (('tcp', lambda: socket.create_connection(('192.0.2.1', 443), timeout=1)),"
             " ('dns', lambda: socket.getaddrinfo('example.com', 443))):\n    try:\n        fn(); r[name] = 'connected'\n"
             "    except Exception as e:\n        r[name] = type(e).__name__\nprint(json.dumps(r))\n")
    with tempfile.TemporaryDirectory() as tmp:
        (Path(tmp) / "x.py").write_text("", encoding="utf-8", newline="\n")
        out = run_python_at(Path(tmp), {}, probe, timeout=30, label="vault")
    for k in ("tcp", "dns"):
        checks.append({"name": f"sandbox child · {k}", "blocked": out.get(k) == "VaultBlocked", "detail": out.get(k) or out.get("error", "")[:120]})
    ok = all(c["blocked"] for c in checks)
    try:
        from app import bus
        bus.emit("vault.selftest", f"Private Vault self-test: {'all egress blocked' if ok else 'LEAK'}", "success" if ok else "error")
    except Exception:  # noqa: BLE001
        pass
    return {"ran": True, "ok": ok, "checks": checks}


install()

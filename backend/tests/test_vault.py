import socket
import threading
from pathlib import Path

import pytest

from app import vault
from app.factory import sandbox, solvers


@pytest.fixture
def sealed(monkeypatch):
    monkeypatch.delenv("TASKFORGE_VAULT", raising=False)
    vault.reset_counters()
    vault.set_enabled(True)
    yield
    vault.set_enabled(False)
    vault.reset_counters()


def test_outbound_blocked_and_loopback_allowed(sealed):
    with pytest.raises(vault.VaultBlocked):
        socket.create_connection(("192.0.2.1", 443), timeout=1)
    with pytest.raises(vault.VaultBlocked):
        socket.getaddrinfo("example.com", 443)
    srv = socket.socket()
    srv.bind(("127.0.0.1", 0))
    srv.listen(1)
    port = srv.getsockname()[1]
    t = threading.Thread(target=lambda: srv.accept()[0].close())
    t.start()
    socket.create_connection(("127.0.0.1", port), timeout=2).close()
    t.join(2)
    srv.close()
    s = vault.status()
    assert s["enabled"] and s["egress_bytes"] == 0
    assert s["blocked_total"] >= 2 and s["loopback_allowed"] >= 1
    assert {b["via"] for b in s["blocked_recent"]} >= {"dns"}


def test_sandbox_children_cannot_open_sockets(sealed, tmp_path):
    probe = ("import json, socket\ntry:\n    socket.create_connection(('192.0.2.1', 80), timeout=1); r = 'connected'\n"
             "except Exception as e:\n    r = type(e).__name__\nprint(json.dumps({'r': r}))\n")
    (tmp_path / "x.py").write_text("", encoding="utf-8", newline="\n")
    assert sandbox.run_python_at(tmp_path, {}, probe, label="t")["r"] == "VaultBlocked"
    (tmp_path / "test_net.py").write_text(
        "import socket\n\ndef test_net():\n    try:\n        socket.getaddrinfo('example.com', 80)\n    except ConnectionRefusedError as e:\n"
        "        assert 'Private Vault' in str(e)\n    else:\n        raise AssertionError('egress allowed')\n", encoding="utf-8", newline="\n")
    run = sandbox.run_tests_at(tmp_path, label="t")
    assert run.passed and not run.failed


def test_selftest_reports_every_path_blocked(sealed):
    r = vault.selftest()
    assert r["ran"] and r["ok"] and len(r["checks"]) == 4


def test_selftest_does_nothing_while_open(monkeypatch):
    monkeypatch.delenv("TASKFORGE_VAULT", raising=False)
    vault.set_enabled(False)
    assert vault.selftest()["ran"] is False


def test_cloud_solver_refused_local_allowed(sealed):
    with pytest.raises(PermissionError):
        vault.check_solver("llm")
    vault.check_solver("local")
    task = {"id": "x", "difficulty": {"features": {}}}
    out = solvers.evaluate(task, "llm")
    assert not out["solved"] and "Private Vault" in out["error"]


def test_env_forced_vault_cannot_be_disabled(monkeypatch):
    monkeypatch.setenv("TASKFORGE_VAULT", "1")
    assert vault.enabled()
    with pytest.raises(PermissionError):
        vault.set_enabled(False)


def test_scrub_redacts_pii_and_secrets():
    text = ("Mail ravi.k@example.in or call +91 98765 43210. PAN ABCDE1234F, GSTIN 27ABCDE1234F1Z5, host 10.2.3.4, "
            "api_key = 'sk-test-AbCdEf0123456789xyz' and token ghp_" + "a" * 36)
    clean, counts = vault.scrub(text)
    for leaked in ("ravi.k@example.in", "98765", "ABCDE1234F", "10.2.3.4", "sk-test", "ghp_"):
        assert leaked not in clean
    assert counts["email"] == 1 and counts["gstin"] == 1 and counts["pan"] == 1 and counts["ip"] == 1
    assert vault.scrub("sales_tax(200.0, 8.25) == 16.5")[1] == {}


def test_export_is_signed_and_minimal_by_default():
    b = vault.export()
    assert vault.verify_export(b)["valid"]
    assert b["body"]["tasks"] and all("requirements" not in t and "title" not in t for t in b["body"]["tasks"])
    tampered = {"body": {**b["body"], "aggregate": {**b["body"]["aggregate"], "validated": -1}}, "signature": b["signature"]}
    assert not vault.verify_export(tampered)["valid"]
    d = vault.export(include_details=True)
    assert "requirements" in d["body"]["tasks"][0] and vault.verify_export(d)["valid"]


def test_api_header_and_toggle(monkeypatch):
    from fastapi.testclient import TestClient

    from app.main import app
    monkeypatch.delenv("TASKFORGE_VAULT", raising=False)
    c = TestClient(app)
    try:
        r = c.post("/api/vault", json={"on": True})
        assert r.json()["enabled"] and r.headers["X-TaskForge-Vault"] == "sealed"
        assert c.get("/api/vault").json()["egress_bytes"] == 0
    finally:
        assert c.post("/api/vault", json={"on": False}).headers["X-TaskForge-Vault"] == "open"


def test_guard_files_only_written_when_sealed(tmp_path, monkeypatch):
    monkeypatch.delenv("TASKFORGE_VAULT", raising=False)
    vault.set_enabled(False)
    assert vault.sandbox_pytest_args(tmp_path) == [] and not list(Path(tmp_path).iterdir())
    assert vault.sandbox_probe_wrapper("p.py") is None

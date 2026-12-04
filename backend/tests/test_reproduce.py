from app import reproduce


def _patch(monkeypatch, tmp_path, oracle_status="ok"):
    monkeypatch.setattr(reproduce, "REPORT_MD", tmp_path / "r.md")
    monkeypatch.setattr(reproduce, "REPORT_JSON", tmp_path / "r.json")
    monkeypatch.setattr(reproduce, "repeatability", lambda quick: {"identical": True})
    monkeypatch.setattr(reproduce, "oracle_null", lambda quick: {"oracle_solved": 3, "null_solved": 0, "_status": oracle_status})
    monkeypatch.setattr(reproduce, "features", lambda: {"checks": {"vault blocks egress": {"ok": True, "value": "4/4 blocked"}}})


def test_report_written_and_ok(monkeypatch, tmp_path):
    _patch(monkeypatch, tmp_path)
    rep = reproduce.run(quick=True, tests=False, frontend=False, log=lambda _: None)
    assert rep["ok"] and [s["status"] for s in rep["steps"]] == ["ok", "ok", "ok"]
    md = (tmp_path / "r.md").read_text(encoding="utf-8")
    assert "everything reproduced" in md and "vault blocks egress" in md and (tmp_path / "r.json").exists()


def test_failed_and_crashing_steps_fail_the_run(monkeypatch, tmp_path):
    _patch(monkeypatch, tmp_path, oracle_status="failed")
    monkeypatch.setattr(reproduce, "features", lambda: 1 / 0)
    rep = reproduce.run(quick=True, tests=False, frontend=False, log=lambda _: None)
    st = {s["name"]: s for s in rep["steps"]}
    assert not rep["ok"] and st["oracle 100% / null 0%"]["status"] == "failed"
    assert st["feature checks"]["status"] == "failed" and "ZeroDivisionError" in st["feature checks"]["error"]


def test_frontend_step_skips_without_node_modules(monkeypatch, tmp_path):
    monkeypatch.setattr(reproduce, "ROOT", tmp_path)
    assert reproduce.frontend_build()["_status"] == "skipped"

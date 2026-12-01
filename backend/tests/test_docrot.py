from app.factory import docrot


def test_scan_finds_real_drift_and_trusts_real_refs(tmp_path):
    routes, cli = docrot._routes(), docrot._cli()
    assert "trust" in cli and "--markdown" in cli["trust"]
    doc = tmp_path / "x.md"
    doc.write_text("Call `GET /api/trust/samples` and `POST /api/nope/never`.\n"
                   "See `backend/app/factory/trustcourt.py` and `backend/app/factory/ghost.py`.\n"
                   "External: https://api.example.org/api/v2/thing\n"
                   "Run `python -m app.cli trust --sample pr-bulk --markdown` or `python -m app.cli trust --colour`.\n"
                   "```python\nx = (\n```\n")
    r = docrot.scan_doc(doc, routes, cli)
    by = {(c["kind"], c["ref"]): c["ok"] for c in r["claims"]}
    assert by[("endpoint", "GET /api/trust/samples")] and not by[("endpoint", "POST /api/nope/never")]
    assert by[("path", "backend/app/factory/trustcourt.py")] and not by[("path", "backend/app/factory/ghost.py")]
    assert not any("/api/v2/thing" in c["ref"] for c in r["claims"])
    clis = [c for c in r["claims"] if c["kind"] == "cli"]
    assert [c["ok"] for c in clis] == [True, False]
    assert any(c["kind"] == "code" and c["ok"] is False for c in r["claims"])
    assert r["broken"] == 4


def test_repo_docs_are_mostly_fresh():
    r = docrot.scan()
    assert r["checked"] > 20 and r["freshness"] > 0.8

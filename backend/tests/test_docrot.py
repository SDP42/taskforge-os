from app.factory import docrot


def test_scan_finds_real_drift_and_trusts_real_refs(tmp_path):
    routes, cli = docrot._routes(), docrot._cli()
    assert "trust" in cli and "--markdown" in cli["trust"]
    doc = tmp_path / "x.md"
    doc.write_text("Call `GET /api/trust/samples` and `POST /api/nope/never`.\n"
                   "See `backend/app/factory/trustcourt.py` and `backend/app/factory/ghost.py`.\n"
                   "External: https://api.example.org/api/v2/thing\n"
                   "Run `python -m app.cli trust --sample pr-bulk --markdown` or `python -m app.cli trust --colour`.\n"
                   "```python\nx = (\n```\n", encoding="utf-8", newline="\n")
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


def test_doctest_examples_are_executed_in_the_sandbox():
    app_dir = docrot.ROOT / "backend" / "app"
    good = docrot.run_doctest(">>> from app.factory.supply import distance\n>>> distance('ab', 'ba')\n1\n", app_dir, subdir="app")
    bad = docrot.run_doctest(">>> 2 * 21\n41\n", app_dir, subdir="app")
    assert good["ok"] and good["attempted"] == 2
    assert not bad["ok"] and "expected 41 but got 42" in bad["note"]


def test_spec_docs_count_unbuilt_claims_as_planned(tmp_path):
    routes, cli = docrot._routes(), docrot._cli()
    body = "Build `POST /api/telepathy/sync` and `GET /api/trust/samples`.\n"
    plain, spec = tmp_path / "plain.md", tmp_path / "spec.md"
    plain.write_text(body, encoding="utf-8", newline="\n")
    spec.write_text(docrot.SPEC_MARKER + "\n" + body, encoding="utf-8", newline="\n")
    a, b = docrot.scan_doc(plain, routes, cli), docrot.scan_doc(spec, routes, cli)
    assert a["broken"] == 1 and a["planned"] == 0
    assert b["broken"] == 0 and b["planned"] == 1          # the real endpoint still checks out in both

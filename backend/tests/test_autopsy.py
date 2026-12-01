import pytest

from app.factory import autopsy


def test_vibe_shop_autopsy_finds_every_planted_problem():
    r = autopsy.scan("sample:vibe-shop", mutants=4)
    kinds = r["counts"]
    assert kinds.get("secret") == 1 and kinds.get("dependency") == 2 and kinds.get("complexity") == 1
    assert kinds.get("untested") == 2 and kinds.get("readme") == 4 and kinds.get("dead-code", 0) >= 2
    assert all("q7ZtV9wLx2Rk4Nf8" not in f["message"] for f in r["findings"])          # secrets are masked
    assert any("expected 999.0 but got 998.0" in f["message"] for f in r["findings"])   # README example executed
    assert r["suite"]["passed"] == 1 and r["mutation"]["sampled"] == 4
    assert r["fix_tasks"][0]["severity"] == 3 and r["health"] < 50
    assert "Fix list" in autopsy.report_markdown(r)


def test_healthy_department_scores_high():
    r = autopsy.scan("dept:sales", mutants=2)
    assert r["health"] >= 90 and not r["counts"].get("secret")


def test_bad_targets():
    with pytest.raises(ValueError):
        autopsy.resolve("web:http://example.com")
    with pytest.raises(ValueError):
        autopsy.resolve("path:/definitely/not/here")

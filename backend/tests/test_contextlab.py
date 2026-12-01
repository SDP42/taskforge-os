import pytest

from app.factory import contextlab


def test_variants_and_bootstrap():
    assert contextlab.variant("sales", "none") == ""
    full = contextlab.variant("sales", "full")
    assert "## Architecture" in full and "## Tests" in full
    assert "## Tests" not in contextlab.variant("sales", "full", drop="Tests")
    assert contextlab.bootstrap([1, 1, 1]) == (1.0, 1.0) and contextlab.bootstrap([]) == (0.0, 0.0)
    lo, hi = contextlab.bootstrap([0, 1] * 10)
    assert lo < 0.5 < hi


def test_experiment_offline(tmp_path, monkeypatch):
    monkeypatch.setattr(contextlab, "CACHE", tmp_path / "c.json")
    r = contextlab.experiment("sales", n=4, log=lambda x: None)
    by = {v["variant"]: v for v in r["variants"]}
    assert set(by) == set(contextlab.VARIANTS) and r["mode"] == "offline"
    assert by["test-map"]["pass_rate"] >= by["none"]["pass_rate"]
    assert by["none"]["context_tokens"] == 0 < by["short"]["context_tokens"] < by["full"]["context_tokens"]
    assert {a["section"] for a in r["ablation"]} == {"Architecture", "Tests", "Style"}
    assert contextlab.last()["seed"] == 42


def test_bad_inputs():
    with pytest.raises(ValueError):
        contextlab.experiment("nope")
    with pytest.raises(ValueError):
        contextlab.experiment("sales", mode="cloud")

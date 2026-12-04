import json

from app import bus, flywheel


def test_counts_come_from_the_feature_files():
    r = flywheel.counts()
    ids = [s["id"] for s in r["stages"]]
    assert ids == ["find", "factory", "arena", "trust", "passport", "agenthr"] and r["loop"][-1] == "find"
    from app.factory import store
    validated = sum((t.get("validation") or {}).get("status") == "validated" for t in store.load_all())
    assert r["stages"][1]["value"] == validated > 0
    assert all(isinstance(s["value"], int) and s["value"] >= 0 for s in r["stages"])


def test_trust_stage_follows_the_bus_log(tmp_path, monkeypatch):
    log = tmp_path / "bus.jsonl"
    log.write_text("\n".join(json.dumps({"type": t}) for t in ["trust.verdict", "trust.verdict", "swarm.run"]) + "\nnot json\n", encoding="utf-8", newline="\n")
    monkeypatch.setattr(bus, "LOG", log)
    r = {s["id"]: s for s in flywheel.counts()["stages"]}
    assert r["trust"]["value"] == 2 and r["arena"]["breakdown"]["swarm runs"] == 1


def test_missing_bus_log_counts_zero(tmp_path, monkeypatch):
    monkeypatch.setattr(bus, "LOG", tmp_path / "absent.jsonl")
    r = {s["id"]: s for s in flywheel.counts()["stages"]}
    assert r["trust"]["value"] == 0

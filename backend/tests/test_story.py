"""Story Mode Conductor: library, every story plays live end-to-end with no failed step, replay works from the recording,
controls behave, the ledger + report are produced, and the Grand Tour visits every app in the frontend registry."""
import re
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.story import conductor

c = TestClient(app)
REGISTRY = Path(__file__).resolve().parents[2] / "frontend" / "src" / "kernel" / "registry.ts"


@pytest.fixture(autouse=True)
def fast(monkeypatch, tmp_path):
    monkeypatch.setattr(conductor.Run, "_wait", lambda self, s: None)      # no UI dwell in tests
    monkeypatch.setattr(conductor, "RECORDINGS", tmp_path)                  # never rewrite the committed recordings
    yield


def test_library_lists_valid_stories():
    lib = c.get("/api/story/library").json()
    ids = {s["id"] for s in lib}
    assert {"grand-tour", "diwali-rush", "click-forge", "agent-bakeoff", "incident-immunity", "ai-pr-gate"} <= ids
    assert not [s for s in lib if "error" in s]
    assert c.get("/api/story/library/diwali-rush").json()["chapters"]
    assert c.get("/api/story/library/nope").status_code == 404
    assert c.get("/api/story/library/..%2Fx").status_code == 404


@pytest.mark.parametrize("sid", ["diwali-rush", "click-forge", "agent-bakeoff", "incident-immunity", "ai-pr-gate", "grand-tour"])
def test_story_plays_live_without_failures(sid):
    r = conductor.start(sid, "live", presenter=True, speed=4, background=False)
    assert r.state == "done", r.events[-1]
    bad = [x for x in r.ledger if x["material"] == "cracked" or x.get("error")]
    assert not bad, bad
    kinds = [e["kind"] for e in r.events]
    assert kinds[0] == "story_start" and kinds[-1] == "ending" and "chapter_start" in kinds and "step_result" in kinds
    assert "—" not in r.ending["summary"], r.ending        # every placeholder in the ending resolved from real outputs
    assert (conductor.RECORDINGS / f"{sid}.json").exists()


def test_replay_uses_the_recording_and_branching_decision():
    conductor.start("ai-pr-gate", "live", background=False)
    r = conductor.start("ai-pr-gate", "replay", background=False)
    assert r.state == "done" and all(x["replayed"] for x in r.ledger if x["label"] and not x["label"].startswith("Decision"))
    assert r.ending["id"] == "blocked"                      # autoplay choice


def test_api_run_controls_ledger_and_report():
    rid = c.post("/api/story/runs", json={"story_id": "agent-bakeoff", "mode": "live", "speed": 4}).json()["run_id"]
    assert c.post(f"/api/story/runs/{rid}/control", json={"action": "pause"}).json()["paused"] is True
    assert c.post(f"/api/story/runs/{rid}/control", json={"action": "takeover"}).json()["takeover"] is True
    assert c.post(f"/api/story/runs/{rid}/control", json={"action": "rejoin"}).json()["paused"] is False
    assert c.post(f"/api/story/runs/{rid}/control", json={"action": "bogus"}).status_code == 422
    for _ in range(200):
        if c.get(f"/api/story/runs/{rid}").json()["state"] != "running":
            break
        time.sleep(0.1)
    st = c.get(f"/api/story/runs/{rid}").json()
    assert st["state"] == "done" and st["ending"]["id"] == "hired"
    led = c.get(f"/api/story/runs/{rid}/ledger").json()
    assert len(led["ledger"]) == 6
    ev = c.get(f"/api/story/runs/{rid}/events", params={"since": 0}).json()
    assert ev["events"][0]["kind"] == "story_start"
    with c.stream("GET", f"/api/story/runs/{rid}/stream") as s:
        body = "".join(s.iter_text())
    assert '"kind": "ending"' in body
    pdf = c.get(f"/api/story/runs/{rid}/report.pdf")
    assert pdf.status_code == 200 and pdf.content[:4] == b"%PDF"
    assert c.post("/api/story/runs", json={"story_id": "x"}).status_code == 404
    assert c.post("/api/story/runs", json={"story_id": "grand-tour", "mode": "fast"}).status_code == 422


def test_grand_tour_visits_every_registry_app():
    ids = set(re.findall(r'^  \{ id: "([a-z0-9-]+)", title: "[^"]+", space:', REGISTRY.read_text(encoding="utf-8"), re.M))
    tour = conductor.get_story("grand-tour")
    visited = {st.app for ch in tour.chapters for st in ch.steps}
    assert len(ids) >= 48 and ids == visited, ids ^ visited


def test_pick_path_language():
    d = {"a": [{"k": "x", "v": 2}, {"k": "y", "v": 5}], "n": {"m": 1}}
    assert conductor.pick(d, "a.#len") == 2 and conductor.pick(d, "a.[k=y].v") == 5 and conductor.pick(d, "n.m") == 1
    assert conductor.pick(d["a"], "max(v)") == 5 and conductor.pick(d["a"], "count(k=x)") == 1 and conductor.pick(d, "a.9") is None


def test_story_author_saves_safely(tmp_path, monkeypatch):
    monkeypatch.setattr(conductor, "CUSTOM", tmp_path)
    good = {"title": "My demo", "logline": "x", "chapters": [{"id": "a", "title": "A", "steps": [
        {"app": "harbor", "caption": "Track 1", "call": {"method": "GET", "path": "/api/track1"}, "extract": {"n": "tasks.#len"}, "contribution": {"label": "tasks", "value": "{n}"}}]}],
        "endings": [{"id": "e", "title": "Done", "summary": "{n} tasks"}]}
    r = c.post("/api/story/library", json=good).json()
    assert r["id"] == "custom-my-demo" and (tmp_path / "custom-my-demo.yaml").exists()
    run = conductor.start("custom-my-demo", "live", background=False)
    assert run.state == "done" and run.ending["summary"] == f"{len(c.get('/api/track1').json()['tasks'])} tasks"
    assert any(s["id"] == "custom-my-demo" and s["custom"] for s in c.get("/api/story/library").json())
    for bad_call in [{"method": "POST", "path": "/api/factory/generate"}, {"method": "GET", "path": "/api/../etc"}, {"method": "GET", "path": "http://evil.example/x"},
                     {"method": "GET", "path": "/api/biz/v1/tasks"}, {"method": "GET", "path": "/api/x", "body": {"a": 1}}]:
        b = {**good, "title": "bad one", "chapters": [{"id": "a", "title": "A", "steps": [{"app": "x", "caption": "c", "call": bad_call}]}]}
        assert c.post("/api/story/library", json=b).status_code == 422, bad_call
    assert c.post("/api/story/library", json={**good, "id": "grand-tour"}).json()["id"] == "custom-grand-tour"   # never overwrites a built-in
    assert c.delete("/api/story/library/grand-tour").status_code == 404
    assert c.delete("/api/story/library/custom-my-demo").json()["ok"] is True

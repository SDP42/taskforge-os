import pytest

from app.factory import narrate, store


def _task():
    return next(t for t in sorted(store.load_all(), key=lambda t: t["id"]) if t["line"] == "mutation")


def test_task_script_is_deterministic_and_grounded():
    t = _task()
    a, b = narrate.task_script(t["id"]), narrate.task_script(t["id"])
    assert a["script_hash"] == b["script_hash"] and a["mode"] == "template"
    assert {s["speaker"] for s in a["segments"]} == {"Host", "Engineer"}
    text = " ".join(s["text"] for s in a["segments"])
    assert f"{len(t['tests']['fail_to_pass'])} fail-to-pass" in text and f"{len(t['tests']['pass_to_pass'])} pass-to-pass" in text
    n_lines = len(a["code"]["text"].splitlines())
    refs = [s["ref"] for s in a["segments"] if s["ref"]]
    assert refs and all(1 <= r["lines"][0] <= r["lines"][1] <= n_lines for r in refs)
    starts = [s["start_s"] for s in a["segments"]]
    assert starts == sorted(starts) and a["duration_s"] > 30


def test_incident_script_uses_the_antibody_witness():
    from app.intel import vaccines
    ab = vaccines.listing()["antibodies"][0]
    s = narrate.incident_script(ab["id"])
    assert any(ab["witness"] in seg["text"] for seg in s["segments"]) and s["code"]["file"] == ab["path"]


def test_verdict_script_from_client_json_and_validation():
    v = {"verdict": "NEEDS WORK", "module": "storefront/pricing.py", "seed": 42, "tests_after": {"passed": 30, "failed": 0},
         "reasons": [{"side": "against", "weight": 0.7, "text": "`bulk_price` behaves differently on 3/40 probed inputs"},
                     {"side": "for", "weight": 0.6, "text": "Full suite still green (30 tests)"}],
         "heat": [{"header": "@@ -10,3 +10,5 @@", "score": 0.61, "minutes": 3.2, "why": ["behaviour change"], "new_start": 10, "new_end": 14}]}
    s = narrate.verdict_script(v)
    text = " ".join(x["text"] for x in s["segments"])
    assert "3/40" in text and "30 tests pass" in text and "`" not in text
    assert any(x["ref"] == {"file": "storefront/pricing.py", "lines": [10, 14]} for x in s["segments"])
    with pytest.raises(ValueError):
        narrate.verdict_script({"verdict": "APPROVE"})


def test_unknown_ids_and_kinds_fail_cleanly():
    with pytest.raises(KeyError):
        narrate.task_script("no-such-task")
    with pytest.raises(ValueError):
        narrate.script("song", "x")


def test_polish_falls_back_to_template_offline(monkeypatch):
    monkeypatch.setenv("TASKFORGE_OFFLINE", "1")
    t = _task()
    s = narrate.task_script(t["id"], polish=True)
    assert s["mode"] == "template" and s["script_hash"] == narrate.task_script(t["id"])["script_hash"]


def test_fact_guard_rejects_lines_that_drop_numbers(monkeypatch):
    from app import llm
    monkeypatch.setattr(llm, "available", lambda: True)
    replies = iter(["Lines 8 to 9 of roadmap/prioritize.py hold the fix, nice and tidy.", "Some tests failed."])
    monkeypatch.setattr(llm, "chat", lambda *a, **k: {"text": next(replies)})
    segs = [narrate._seg("Engineer", "Lines 8 to 9 of roadmap/prioritize.py."), narrate._seg("Engineer", "On the starting code 1 test failed.")]
    out, mode, _ = narrate._polish(segs)
    assert mode == "llm" and out[0]["text"].endswith("tidy.") and out[1]["text"] == "On the starting code 1 test failed."


def test_sources_and_api():
    from fastapi.testclient import TestClient

    from app.main import app
    src = narrate.sources()
    assert src["task"] and src["incident"] and len(src["verdict"]) == 3
    c = TestClient(app)
    tid = src["task"][0]["id"]
    assert c.get(f"/api/podcast/task/{tid}").json()["id"] == tid
    assert c.get("/api/podcast/task/nope").status_code == 404
    assert c.get("/api/podcast/song/x").status_code == 422

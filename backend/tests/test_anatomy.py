import pytest

from app.factory import anatomy


def test_every_task_skill_maps_to_a_muscle():
    from app.factory import store
    missing = {s for t in store.load_all() for s in t.get("skills", []) if s not in anatomy.SKILL_TO_MUSCLE}
    assert missing == set()


def test_agent_body_and_plan():
    subs = anatomy.subjects()
    if "agent:reverter30" not in subs["agents"]:
        pytest.skip("needs a local reverter30 eval run in data/runs (gitignored)")
    assert "agent:reverter30" in subs["agents"] and "agent:local" not in subs["agents"]
    b = anatomy.body("agent:reverter30", now=2_000_000_000)
    assert b["attempts"] > 50 and len(b["weakest"]) == 3
    trained = [m for m in b["muscles"].values() if m["attempts"]]
    assert all(0 < m["strength"] < 1 for m in trained)
    assert all(p["muscle"] in b["weakest"] for p in b["plan"])
    oracle = anatomy.body("agent:oracle")
    assert min(m["strength"] for m in oracle["muscles"].values() if m["attempts"]) > max(m["strength"] for m in trained)


def test_bad_subject():
    with pytest.raises(ValueError):
        anatomy.body("robot")

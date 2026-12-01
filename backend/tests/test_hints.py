import pytest

from app.factory import hints, store


def test_ladder_never_reveals_the_fix():
    t = store.load("data-mut-0bea0a54")
    L = hints.ladder(t["id"])
    assert [lv["level"] for lv in L["levels"]] == [0, 1, 2, 3, 4]
    fixed_line = [ln[1:] for ln in t["solution_patch"].splitlines() if ln.startswith("+") and not ln.startswith("+++")][0]
    assert all(fixed_line.strip() not in (lv["text"] + lv.get("code", "")) for lv in L["levels"])
    assert "▢" in L["levels"][4]["code"] and "line 24" in L["levels"][1]["text"]
    assert L["xp_after_hints"] == [100, 95, 85, 70, 50, 20]


def test_duck_asks_questions_and_rewards_fix():
    t = store.load("data-mut-0bea0a54")
    stuck = hints.duck(t["id"])
    assert stuck["status"] == "failing" and any("1.5" in q for q in stuck["questions"])
    done = hints.duck(t["id"], t["solution_files"][t["target_files"][0]], hints_used=1)
    assert done["status"] == "solved" and done["xp"] == 95


def test_unknown_task():
    with pytest.raises(KeyError):
        hints.ladder("nope")

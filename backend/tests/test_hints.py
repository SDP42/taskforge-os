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


def test_leak_guard_blocks_the_fix_but_allows_safe_text():
    t = store.load("data-mut-0bea0a54")
    forb = hints._forbidden(t)
    assert "+" in forb
    assert hints.leaks("Try changing it to `+` maybe", forb)
    assert hints.leaks("the line should read return round(data[lo] + (data[hi] - data[lo]) * (k - lo), 4)", forb)
    assert not hints.leaks("Look at line 24 of `analytics/stats.py`.", forb)


def test_polish_falls_back_to_templates_when_model_is_off(monkeypatch):
    monkeypatch.setenv("TASKFORGE_OFFLINE", "1")
    L = hints.polish_ladder(hints.ladder("data-mut-0bea0a54"))
    assert L["polish"]["used"] is False and "source" not in L["levels"][0]

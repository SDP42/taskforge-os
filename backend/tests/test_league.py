import json
from datetime import date

import pytest

from app import league


@pytest.fixture()
def db(tmp_path, monkeypatch):
    monkeypatch.setattr(league, "DB", tmp_path / "l.sqlite")


def test_drops_are_fair_but_different(db):
    s = league.season("Test", seed=7, start="2026-11-16")
    a, b = league.drop(s, 1, 1), league.drop(s, 1, 2)
    assert [(x["line"], x["difficulty"]) for x in a] == [(x["line"], x["difficulty"]) for x in b]
    assert [x["task_id"] for x in a] != [x["task_id"] for x in b]
    assert league.drop(s, 1, 1) == a
    assert league.current_week(s, date(2026, 12, 1)) == 3


def test_submit_scores_with_real_tests(db):
    s = league.season("Test", seed=7, start="2026-11-16")
    tm = league.team("Pixel Pandas", "SVNIT")
    d = league.drop(s, 1, tm["id"])[0]
    from app.factory import store
    t = store.load(d["task_id"])
    f = t["target_files"][0]
    ok = league.submit("Test", "Pixel Pandas", d["task_id"], {f: t["solution_files"][f]}, hints=1, week=1)
    assert ok["solved"] and ok["xp"] == d["xp"] - 10
    with pytest.raises(ValueError):
        league.submit("Test", "Pixel Pandas", "not-in-drop", {}, week=1)
    row = league.board("Test")["teams"][0]
    assert row["handle"] == "Pixel Pandas" and row["solved"] == 1 and 0 < row["ci95"][0] < row["ci95"][1] <= 1


def test_copy_detection():
    sh = json.dumps(list(range(40)))
    subs = [{"week": 1, "slot": 0, "team": 1, "solved": 1, "shingles": sh}, {"week": 1, "slot": 0, "team": 2, "solved": 1, "shingles": sh},
            {"week": 1, "slot": 0, "team": 3, "solved": 1, "shingles": json.dumps(list(range(100, 140)))}]
    teams = [{"id": i, "handle": f"t{i}", "bot": None} for i in (1, 2, 3)]
    flags = league.copy_flags(subs, teams)
    assert flags == [{"week": 1, "slot": 0, "teams": ["t1", "t2"], "similarity": 1.0}]

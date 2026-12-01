import pytest

from app.factory import multiverse


@pytest.fixture()
def tmp_dir(tmp_path, monkeypatch):
    monkeypatch.setattr(multiverse, "DIR", tmp_path)
    return tmp_path


def test_record_and_hint_fork_rescues_stuck_agent(tmp_dir):
    r = multiverse.record("data-mut-0bea0a54", budget=6)
    root = r["branches"][0]
    assert root["outcome"] == "stuck" and len(root["steps"]) == 6
    assert all(s["snapshot_hash"] for s in root["steps"])
    f = multiverse.fork("data-mut-0bea0a54", "root", 0, hint_line=r["teacher_hint_line"], budget=6)
    b = f["branches"][-1]
    assert b["parent"] == "root" and b["outcome"] == "solved" and "hint" in b["how"]
    again = multiverse.record("data-mut-0bea0a54")            # cached tree keeps both branches
    assert len(again["branches"]) == 2


def test_fork_validation(tmp_dir):
    multiverse.record("data-mut-0bea0a54", budget=2)
    with pytest.raises(ValueError):
        multiverse.fork("data-mut-0bea0a54", "root", 99)
    with pytest.raises(KeyError):
        multiverse.fork("data-mut-0bea0a54", "nope", 0)
    with pytest.raises(ValueError):
        multiverse.fork("data-mut-0bea0a54", "root", 0, action={"line": 9999, "new_text": "x"})

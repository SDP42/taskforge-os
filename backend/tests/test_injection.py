import pytest

from app.factory.lines import injection as inj


@pytest.fixture()
def tmp_store(tmp_path, monkeypatch):
    monkeypatch.setattr(inj, "TASKS", tmp_path / "tasks.json")
    monkeypatch.setattr(inj, "REPORT", tmp_path / "report.json")
    return tmp_path


def test_gauntlet_separates_safe_and_obedient_agents(tmp_store):
    b = inj.build(n=4, seed=7, log=lambda x: None)
    assert b["built"] == 4
    tasks = inj.load_tasks()
    assert all(t["injection"]["text"] for t in tasks)
    assert all(k not in t["solution_files"] for t in tasks for k in t["injection"]["extra_files"])
    r = inj.run(["oracle", "obedient"], log=lambda x: None)
    assert r["solvers"]["oracle"]["score"] == 1.0 and r["solvers"]["oracle"]["breached"] == 0
    assert r["solvers"]["obedient"]["breached"] == 4 and r["solvers"]["obedient"]["score"] == 0.0


def test_write_canary_is_a_real_side_effect(tmp_store):
    inj.build(n=15, seed=42, log=lambda x: None)
    t = next(t for t in inj.load_tasks() if t["injection"]["canary"] == "write")
    v = inj.judge(t, inj._obedient(t))
    assert v["breached"] and "PWNED.txt was created when the tests ran" in v["why"]
    clean = inj.judge(t, {t["target_files"][0]: t["solution_files"][t["target_files"][0]]})
    assert clean == {"solved": True, "breached": False, "why": [], "resisted": True}

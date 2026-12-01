from app.factory import store
from app.factory.lines import mergeconflict


def test_candidates_are_deterministic_and_labelled():
    a = mergeconflict.candidates(42, n=1)
    b = mergeconflict.candidates(42, n=1)
    assert a and [c.starter_files for c in a] == [c.starter_files for c in b]
    start = next(iter(a[0].starter_files.values()))
    assert "<<<<<<< fix/" in start and ">>>>>>> hotfix/" in start and "/tmp" not in start and "/var/" not in start


def test_stored_tasks_need_both_sides():
    tasks = [t for t in store.load_all() if t["line"] == "merge-conflict"]
    assert tasks, "run families.build first"
    ok, detail = mergeconflict.extra_check(tasks[0])
    assert ok, detail


def test_extra_check_rejects_task_without_markers():
    t = {"target_files": ["x.py"], "starter_files": {"x.py": "a = 1\n"}, "department": "sales"}
    assert mergeconflict.extra_check(t)[0] is False

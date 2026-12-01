from app.factory import store
from app.factory.lines import pipeline_fix


def test_candidates_deterministic_and_each_breaks_one_file():
    a, b = pipeline_fix.candidates(42), pipeline_fix.candidates(42)
    assert [c.starter_files for c in a] == [c.starter_files for c in b]
    assert all(len(c.starter_files) == 1 and c.starter_files != c.solution_files for c in a)


def test_checker_flags_starter_and_clears_solution():
    for t in [t for t in store.load_all() if t["line"] == "pipeline"][:2]:
        bad, good = pipeline_fix.inspect(t, "starter"), pipeline_fix.inspect(t, "solution")
        assert any(bad["errors"].values()) and not any(good["errors"].values())
        assert [j["job"] for j in good["jobs"]] == ["test", "build", "deploy"]

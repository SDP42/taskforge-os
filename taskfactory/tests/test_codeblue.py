"""Code Blue's patch surgery: split a git patch into hunks, rebuild it without some, and the result still applies."""
import subprocess
from pathlib import Path

from taskfactory import codeblue


def _git(cwd: Path, *args: str) -> str:
    return subprocess.run(["git", *args], cwd=cwd, check=True, capture_output=True, text=True).stdout


def _repo(tmp_path: Path) -> Path:
    r = tmp_path / "repo"
    r.mkdir()
    _git(r, "init", "-q")
    _git(r, "config", "user.email", "t@example.com")
    _git(r, "config", "user.name", "t")
    (r / "a.py").write_text("".join(f"line_{i} = {i}\n" for i in range(1, 61)))
    (r / "b.py").write_text("x = 1\n")
    _git(r, "add", "-A")
    _git(r, "commit", "-qm", "base")
    return r


def _patch(r: Path) -> str:
    src = (r / "a.py").read_text().splitlines()
    src.insert(5, "feature_one = True")          # hunk 0 (top of a.py)
    src[40] = "line_40 = -40"                    # hunk 1 (far below: a separate hunk)
    (r / "a.py").write_text("\n".join(src) + "\n")
    (r / "b.py").write_text("x = 2\n")           # hunk 2 (another file)
    (r / "c.py").write_text("new = True\n")      # hunk 3 (new file)
    _git(r, "add", "-A")
    p = _git(r, "diff", "--cached", "--binary", "HEAD")
    _git(r, "reset", "-q", "--hard", "HEAD")
    _git(r, "clean", "-qfd")
    return p


def test_split_finds_every_hunk_with_a_readable_summary(tmp_path):
    headers, hunks = codeblue.split(_patch(_repo(tmp_path)))
    assert list(headers) == ["a.py", "b.py", "c.py"]
    assert [h.file for h in hunks] == ["a.py", "a.py", "b.py", "c.py"]
    assert "feature_one = True" in hunks[0].summary() and hunks[0].added == 1 and hunks[0].removed == 0
    assert hunks[1].added == 1 and hunks[1].removed == 1


def test_all_hunks_rebuild_the_same_patch(tmp_path):
    p = _patch(_repo(tmp_path))
    headers, hunks = codeblue.split(p)
    assert codeblue.assemble(headers, hunks, list(range(len(hunks)))) == p


def test_a_patch_without_one_hunk_still_applies_and_leaves_that_change_out(tmp_path):
    r = _repo(tmp_path)
    headers, hunks = codeblue.split(_patch(r))
    for drop in range(len(hunks)):
        keep = [i for i in range(len(hunks)) if i != drop]
        (tmp_path / "p.patch").write_text(codeblue.assemble(headers, hunks, keep))
        _git(r, "apply", str(tmp_path / "p.patch"))
        a = (r / "a.py").read_text()
        assert ("feature_one = True" in a) == (drop != 0)
        assert ("line_40 = -40" in a) == (drop != 1)
        assert ((r / "b.py").read_text() == "x = 2\n") == (drop != 2)
        assert (r / "c.py").exists() == (drop != 3)
        _git(r, "reset", "-q", "--hard", "HEAD")
        _git(r, "clean", "-qfd")


def test_nothing_kept_is_an_empty_patch(tmp_path):
    headers, hunks = codeblue.split(_patch(_repo(tmp_path)))
    assert codeblue.assemble(headers, hunks, []) == ""


def test_drill_candidates_respect_distance_and_never_touch_reference_lines():
    src = "def f(a, b):\n" + "".join(f"        if a == {i}:\n            return b\n" for i in range(40))
    added = {3}
    near = codeblue._candidates(src, added, "entangled")
    far = codeblue._candidates(src, added, "collateral")
    assert near and far
    assert all(1 <= abs(n - 3) <= 2 for n, _, _ in near)
    assert all(abs(n - 3) >= 12 for n, _, _ in far)
    assert all(n not in added for n, _, _ in near + far)


def test_handover_brief_names_what_to_keep_avoid_and_deliver():
    h = codeblue.Hunk("src/click/core.py", "@@ -1,3 +1,4 @@ class Option", [" a", "+b = 1", " c"])
    before = {"regressions": 6, "reward": 0.0, "feature_passed": 12, "feature_total": 12}
    after = {"regressions": 0, "reward": 0.9, "feature_passed": 11, "feature_total": 12, "missing_features": ["tests/t.py::test_x"]}
    b = codeblue.handover("click-x", before, after, [h], [h], [{"cleared": ["tests/test_a.py::t"], "cleared_count": 6}])
    assert "6 existing click test(s) broke" in b and "0.9" in b and "test_x" in b and "Do not repeat" in b and "```diff" in b

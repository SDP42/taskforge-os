"""One-shot evaluation: edit blocks are parsed and applied exactly, and nothing else is touched."""
from pathlib import Path

from taskfactory import oneshot

ANSWER = """Here you go.

src/click/a.py
<<<<<<< SEARCH
def f():
    return 1
=======
def f():
    return 2
>>>>>>> REPLACE

```
src/click/b.py
<<<<<<< SEARCH
missing line
=======
x
>>>>>>> REPLACE
```
"""


def _wt(tmp_path: Path) -> Path:
    (tmp_path / "src" / "click").mkdir(parents=True)
    (tmp_path / "src" / "click" / "a.py").write_text("def f():\n    return 1\n")
    (tmp_path / "src" / "click" / "b.py").write_text("y = 1\n")
    return tmp_path


def test_blocks_apply_and_failures_are_reported(tmp_path):
    wt = _wt(tmp_path)
    r = oneshot.apply_blocks(ANSWER, wt)
    assert r["blocks"] == 2 and r["applied"] == 1 and r["failed"] == ["src/click/b.py: SEARCH text found 0x"]
    assert (wt / "src/click/a.py").read_text() == "def f():\n    return 2\n"
    assert (wt / "src/click/b.py").read_text() == "y = 1\n"


def test_trailing_spaces_in_search_still_match(tmp_path):
    wt = _wt(tmp_path)
    ans = "src/click/b.py\n<<<<<<< SEARCH\ny = 1   \n=======\ny = 2\n>>>>>>> REPLACE\n"
    assert oneshot.apply_blocks(ans, wt)["applied"] == 1
    assert (wt / "src/click/b.py").read_text() == "y = 2\n"


def test_paths_outside_the_library_are_ignored(tmp_path):
    wt = _wt(tmp_path)
    ans = "tests/test_x.py\n<<<<<<< SEARCH\na\n=======\nb\n>>>>>>> REPLACE\n"
    assert oneshot.apply_blocks(ans, wt)["blocks"] == 0


def test_the_source_bundle_lists_every_library_file(tmp_path):
    wt = _wt(tmp_path)
    b = oneshot.source_bundle(wt)
    assert "### src/click/a.py" in b and "### src/click/b.py" in b


def test_no_key_stops_before_any_request(tmp_path, monkeypatch):
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)
    try:
        oneshot.run("x", "y", tmp_path, tmp_path, tmp_path, "m")
    except SystemExit as e:
        assert "OPENROUTER_API_KEY is not set" in str(e)
    else:
        raise AssertionError("expected SystemExit")

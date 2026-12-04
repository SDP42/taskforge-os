import subprocess

from app.factory import tectonics


def _repo(tmp_path):
    def git(*a):
        subprocess.run(["git", *a], cwd=tmp_path, check=True, capture_output=True,
                       env={"GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@x", "GIT_COMMITTER_NAME": "t", "GIT_COMMITTER_EMAIL": "t@x",
                            "GIT_AUTHOR_DATE": "2026-01-01T00:00:00", "GIT_COMMITTER_DATE": "2026-01-01T00:00:00", "PATH": "/usr/bin:/bin:/opt/homebrew/bin"})
    git("init", "-q")
    pkg = tmp_path / "app"
    pkg.mkdir()
    for i in range(4):   # a.py and b.py always change together but never import each other → fault line
        (pkg / "a.py").write_text(f"X = {i}\n", encoding="utf-8", newline="\n")
        (pkg / "b.py").write_text(f"Y = {i}\n", encoding="utf-8", newline="\n")
        (pkg / "c.py").write_text(f"from app.a import X\nZ = X + {i}\n", encoding="utf-8", newline="\n")
        git("add", "-A")
        git("commit", "-qm", "fix: bump" if i == 2 else f"change {i}")
    return tmp_path


def test_fault_line_and_import_link(tmp_path):
    r = tectonics.analyse(_repo(tmp_path))
    assert r["commits"] == 4
    pairs = {(c["a"], c["b"]): c for c in r["coupling"]}
    assert pairs[("app/a.py", "app/b.py")]["import_link"] is False
    assert pairs[("app/a.py", "app/c.py")]["import_link"] is True
    assert [(f["a"], f["b"]) for f in r["faults"]] == [("app/a.py", "app/b.py"), ("app/b.py", "app/c.py")]
    assert all(f["bug_density"] == 0.25 for f in r["files"])
    assert tectonics.fix_tasks(r, 1)[0]["files"] == ["app/a.py", "app/b.py"]


def test_deterministic(tmp_path):
    repo = _repo(tmp_path)
    assert tectonics.analyse(repo) == tectonics.analyse(repo)

"""Novelty Radar: package → blueprint mapping, and the symbol grep that must honour \\b on every git build."""
import subprocess
from pathlib import Path

from taskfactory import pipeline, radar

ROOT = Path(__file__).resolve().parents[2]


def test_every_shipped_package_and_variant_maps_to_its_blueprint():
    for where in ("tasks", "variants"):
        for p in sorted((ROOT / "submission" / where).iterdir()):
            if (p / "task.toml").exists():
                bp = radar._bp_for(p.name)
                assert bp is not None, p.name
                assert p.name.removeprefix("click-").startswith(bp.slug), (p.name, bp.slug)


def test_longest_slug_wins_and_unknown_ids_map_to_nothing():
    assert radar._bp_for("click-no-color").slug == "no-color"
    assert radar._bp_for("click-no-color-force-color").slug == "no-color"
    assert radar._bp_for("click-something-else") is None


def test_files_lists_each_patched_file_once():
    patch = "diff --git a/src/x.py b/src/x.py\n@@ -1 +1 @@\n-a\n+b\ndiff --git a/src/y.py b/src/y.py\n@@ -1 +1 @@\n-a\n+b\n"
    assert radar._files(patch) == ["src/x.py", "src/y.py"]


def test_symbol_grep_honours_word_boundaries(tmp_path):
    """Apple Git's -E silently ignores \\b; git_grep must still find `class ByteSize` and not `ByteSizeX`."""
    r = tmp_path / "r"
    (r / "src").mkdir(parents=True)
    (r / "src" / "a.py").write_text("class ByteSize:\n    pass\nclass ByteSizeX:\n    pass\n")
    for args in (["init", "-q"], ["add", "-A"], ["-c", "user.name=t", "-c", "user.email=t@e", "commit", "-qm", "x"]):
        subprocess.run(["git", *args], cwd=r, check=True)
    out = pipeline.git_grep(r, r"class ByteSize\b", "HEAD").stdout
    assert "class ByteSize:" in out and "ByteSizeX" not in out

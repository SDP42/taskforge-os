"""Judge Mode file endpoint: serves submission/ text files only; refuses traversal, binaries and missing files."""
import json
import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.api import judge
from app.main import app

c = TestClient(app)
# A real shipped task, read from the manifest so the test follows each regeneration of submission/.
TASK = json.loads((Path(__file__).resolve().parents[2] / "submission" / "evidence" / "manifest.json").read_text())["tasks"][0]["task_id"]


def test_reads_evidence_and_task_files():
    r = c.get("/api/track1/file", params={"path": "EVIDENCE.md"})
    assert r.status_code == 200 and "nop" in r.text.lower()
    r = c.get("/api/track1/file", params={"path": f"tasks/{TASK}/task.toml"})
    assert r.status_code == 200 and "cf19179e8e2fd54c601378cec9e0d21bb12b6fb1" in r.text


def test_lists_a_package():
    r = c.get("/api/track1/files", params={"dir": f"tasks/{TASK}"}).json()
    paths = {f["path"] for f in r["files"]}
    for want in ("instruction.md", "task.toml", "solution/feature.patch", "tests/fail_to_pass.json", "tests/pass_to_pass.json", "environment/Dockerfile"):
        assert f"tasks/{TASK}/{want}" in paths


def test_refuses_path_traversal_and_absolute_paths():
    for bad in ("../README.md", "../../backend/app/config.py", "tasks/../../taskfactory/pipeline.py", "/etc/passwd", "%2e%2e/README.md"):
        assert c.get("/api/track1/file", params={"path": bad}).status_code in (403, 404), bad
    assert c.get("/api/track1/files", params={"dir": ".."}).status_code == 403


def test_refuses_symlinks_out_of_submission(tmp_path, monkeypatch):
    sub = tmp_path / "submission"; sub.mkdir()
    (tmp_path / "secret.txt").write_text("nope", encoding="utf-8", newline="\n")
    try:
        os.symlink(tmp_path / "secret.txt", sub / "link.txt")
    except OSError:   # Windows without Developer Mode cannot create symlinks, so there is nothing to escape through
        pytest.skip("creating symlinks needs Developer Mode or admin rights on Windows")
    monkeypatch.setattr(judge, "SUBMISSION", sub.resolve())
    assert c.get("/api/track1/file", params={"path": "link.txt"}).status_code == 403


def test_refuses_binaries_and_missing_files():
    assert c.get("/api/track1/file", params={"path": "TaskForge-Walkthrough.mp4"}).status_code == 415
    assert c.get("/api/track1/file", params={"path": "nope.md"}).status_code == 404
    assert c.get("/api/track1/file", params={"path": ""}).status_code == 400

"""Relay Tasks packaging: a leg-2 package inherits the baton's passing tests as PASS_TO_PASS, keeps only the rest as
FAIL_TO_PASS, carries the baton inside its Dockerfile and collects only what leg 2 adds."""
import base64
import json
import re
import subprocess
from pathlib import Path

from taskfactory import relay

COMMIT = "c" * 40
BATON = "diff --git a/src/click/x.py b/src/click/x.py\n--- a/src/click/x.py\n+++ b/src/click/x.py\n@@ -1 +1 @@\n-a = 1\n+a = 2\n"


def _root(tmp_path: Path) -> Path:
    r = tmp_path / "tasks" / "click-demo"
    for d in ("tests", "solution", "environment"):
        (r / d).mkdir(parents=True)
    (r / "tests" / "fail_to_pass.json").write_text(json.dumps(["t::f1", "t::f2", "t::f3"]))
    (r / "tests" / "pass_to_pass.json").write_text(json.dumps(["t::p1", "t::p2"]))
    (r / "solution" / "feature.patch").write_text(BATON)
    (r / "environment" / "Dockerfile").write_text("FROM python:3.12-slim\nWORKDIR /app\n")
    (r / "instruction.md").write_text("# Add the demo feature\n")
    (r / "README.md").write_text("# demo\n")
    (r / "task.toml").write_text(
        '[task]\nname = "taskforge/click-demo"\n\n[metadata]\nfail_to_pass = 3\npass_to_pass = 2\n\n[verifier]\n'
        f'collect = [{{ command = "cd /app && git add -A && git diff --cached --binary {COMMIT} -- . > /logs/artifacts/agent.patch" }}]\n')
    return r


def _pkg(tmp_path):
    root = _root(tmp_path)
    grade = {"feature_passed": 1, "feature_total": 3, "missing_features": ["t::f2", "t::f3"]}
    return relay.package({"commit": COMMIT}, root, tmp_path / "relay", "click-demo-relay-stall", "stall",
                         "A previous agent ran out of time.", BATON, grade, "REMAINING\n")


def test_tests_split_into_inherited_and_still_to_do(tmp_path):
    pkg = _pkg(tmp_path)
    assert json.loads((pkg / "tests" / "fail_to_pass.json").read_text()) == ["t::f2", "t::f3"]
    assert json.loads((pkg / "tests" / "pass_to_pass.json").read_text()) == ["t::f1", "t::p1", "t::p2"]
    assert (pkg / "solution" / "feature.patch").read_text() == "REMAINING\n"


def test_task_toml_collects_against_the_baton_and_records_the_relay(tmp_path):
    t = (_pkg(tmp_path) / "task.toml").read_text()
    assert f"git diff --cached --binary {relay.TAG} " in t and COMMIT not in t
    assert 'name = "taskforge/click-demo-relay-stall"' in t
    assert 'relay_of = "click-demo"' in t and 'baton_source = "stall"' in t and "inherited_feature_tests = 1" in t
    assert re.search(r"(?m)^fail_to_pass = 2$", t) and re.search(r"(?m)^pass_to_pass = 3$", t)


def test_dockerfile_carries_the_exact_baton_and_tags_it(tmp_path):
    d = (_pkg(tmp_path) / "environment" / "Dockerfile").read_text()
    b64 = re.search(r"echo '([A-Za-z0-9+/=]+)' \| base64 -d", d).group(1)
    assert base64.b64decode(b64).decode() == BATON
    assert f"git tag {relay.TAG}" in d and "user.name=taskforge-relay" in d


def test_dockerfile_relay_step_runs_in_a_shell(tmp_path):
    """The RUN step itself (minus `cd /app`) works: the baton applies, is committed and tagged."""
    d = (_pkg(tmp_path) / "environment" / "Dockerfile").read_text()
    run = d.split("RUN echo", 1)[1].replace("\\\n", " ")
    repo = tmp_path / "app"
    (repo / "src" / "click").mkdir(parents=True)
    (repo / "src" / "click" / "x.py").write_text("a = 1\n")
    for args in (["init", "-q"], ["add", "-A"], ["-c", "user.name=t", "-c", "user.email=t@e", "commit", "-qm", "base"]):
        subprocess.run(["git", *args], cwd=repo, check=True)
    subprocess.run(["bash", "-c", "echo" + run.split("\n")[0]], cwd=repo, check=True)
    assert (repo / "src" / "click" / "x.py").read_text() == "a = 2\n"
    assert subprocess.run(["git", "rev-parse", relay.TAG], cwd=repo, capture_output=True).returncode == 0


def test_instruction_explains_the_relay_without_naming_hidden_tests(tmp_path):
    ins = (_pkg(tmp_path) / "instruction.md").read_text()
    assert ins.startswith("> **Relay task, leg 2.**") and "relay-baton" in ins and "1 of the 3 hidden checks" in ins
    assert "t::f" not in ins and ins.rstrip().endswith("# Add the demo feature")

"""Unit tests for the proposal stage (taskfactory/propose.py). Fast: no click clone, no model, no network.

    python -m pytest taskfactory/tests -q

The real gates (novelty, derive, package, pre-flight) are exercised end to end by
`python -m taskfactory propose --model fake`; here they are stubbed so each proposal's routing is checked in
milliseconds.
"""
from __future__ import annotations

import json
from pathlib import Path

import pytest

from taskfactory import pipeline, propose
from taskfactory.propose import FAKE_PROPOSALS, Rejected

TYPES_PY = '''import typing as t
import uuid


class ParamType:
    pass


class UUIDParameterType(ParamType[uuid.UUID]):
    name = "uuid"

    def message(self):
        return _("{value!r} is not a valid UUID.")
'''
INIT_PY = "from .types import Path as Path\n"


@pytest.fixture
def repo(tmp_path: Path) -> Path:
    pkg = tmp_path / "src" / "click"
    pkg.mkdir(parents=True)
    (pkg / "types.py").write_text(TYPES_PY, encoding="utf-8")
    (pkg / "__init__.py").write_text(INIT_PY, encoding="utf-8")
    (pkg / "core.py").write_text("class Command:\n    pass\n", encoding="utf-8")
    (tmp_path / "pyproject.toml").write_text('[project]\nversion = "8.5.1"\n', encoding="utf-8")
    return tmp_path


def good() -> dict:
    return {k: v for k, v in FAKE_PROPOSALS[0].items() if k != "_expect"}


# ------------------------------------------------------------------------------------------------ parsing and schema
def test_parse_reply_tolerates_fences_and_chatter():
    obj = {"slug": "x-y-z"}
    assert propose.parse_reply("Here you go:\n```json\n" + json.dumps(obj) + "\n```\nThanks") == obj
    assert propose.parse_reply("blah " + json.dumps(obj) + " blah") == obj
    assert propose.parse_reply(obj) is obj


@pytest.mark.parametrize("reply, reason", [("no json here", "no JSON object"), ("{not: json}", "not valid JSON"),
                                           ("[1, 2]", "no JSON object")])
def test_parse_reply_rejects_non_json(reply, reason):
    with pytest.raises(Rejected) as e:
        propose.parse_reply(reply)
    assert e.value.stage == "schema" and reason in e.value.reason


def test_the_canned_good_proposal_passes_the_schema():
    propose.check_schema(good())


@pytest.mark.parametrize("change, reason", [
    ({"slug": "Bad Slug"}, "slug"),
    ({"instruction": ""}, "'instruction'"),
    ({"edits": "not a list"}, "'edits'"),
    ({"edits": [{"file": "src/click/types.py", "find": "", "replace": "x"}]}, "edit 1"),
    ({"symbols": ["("]}, "not a valid regular expression"),
    ({"test_source": "def helper(:\n"}, "not valid Python"),
    ({"test_source": "def helper():\n    pass\n"}, "no test_* function"),
])
def test_schema_rejections(change, reason):
    with pytest.raises(Rejected) as e:
        propose.check_schema({**good(), **change})
    assert e.value.stage == "schema" and reason in e.value.reason


# -------------------------------------------------------------------------------------------- scope, apply, grounding
def test_edits_apply_to_library_files(repo):
    files = propose.apply_edits(repo, good()["edits"])
    assert set(files) == {"src/click/types.py", "src/click/__init__.py"}
    assert "class Regex(ParamType[str]):" in files["src/click/types.py"]
    assert files["src/click/__init__.py"].endswith("from .types import Regex as Regex\n")


@pytest.mark.parametrize("edit, stage, reason", [
    ({"file": "tests/conftest.py", "find": "a", "replace": "b"}, "scope", "only the library source"),
    ({"file": "src/click/../../setup.py", "find": "a", "replace": "b"}, "scope", "only the library source"),
    ({"file": "src/click/new_module.py", "find": "a", "replace": "b"}, "scope", "does not exist"),
    ({"file": "src/click/core.py", "find": "def missing():", "replace": "x"}, "apply", "anchor found 0×"),
    ({"file": "src/click/core.py", "find": "    pass\n", "replace": "    pass(\n"}, "apply", "not valid Python"),
])
def test_edit_rejections(repo, edit, stage, reason):
    with pytest.raises(Rejected) as e:
        propose.apply_edits(repo, [edit])
    assert (e.value.stage, reason in e.value.reason) == (stage, True)


def test_ambiguous_anchor_is_rejected(repo):
    (repo / "src/click/core.py").write_text("x = 1\nx = 1\n", encoding="utf-8")
    with pytest.raises(Rejected) as e:
        propose.apply_edits(repo, [{"file": "src/click/core.py", "find": "x = 1\n", "replace": "x = 2\n"}])
    assert e.value.stage == "apply" and "found 2×" in e.value.reason


def test_grounding_requires_declared_symbols_in_the_code(repo):
    files = propose.apply_edits(repo, good()["edits"])
    propose.check_grounding(repo, files, [r"class Regex\b"])
    with pytest.raises(Rejected) as e:
        propose.check_grounding(repo, files, [r"class Glob\b"])
    assert e.value.stage == "grounding"


def test_edits_that_change_nothing_are_rejected(repo):
    files = propose.apply_edits(repo, [{"file": "src/click/core.py", "find": "class Command:\n", "replace": "class Command:\n"}])
    with pytest.raises(Rejected) as e:
        propose.check_grounding(repo, files, [r"Command"])
    assert "unchanged" in e.value.reason


# ------------------------------------------------------------------------------------------------- routing (stubbed)
@pytest.fixture
def stubbed(monkeypatch, repo, tmp_path):
    """Replace the expensive gates with stand-ins that behave like the real ones for the canned proposals."""
    def novelty(_repo, bp, _ref):
        hits = [s for s in bp.symbols if s == "case_sensitive"]
        return {"novel": not hits, "hits": {"origin/main": hits} if hits else {}}

    def derive(info, py, base, feat, work, log, mut_limit, seed):
        problems, score = [], 1.0
        if feat.slug in ("intrange-describe", "uuid-error-wording"):
            problems = ["2 feature test(s) do not go from failing to passing"]
        if feat.slug == "regex-param-type-weak":
            score = 1 / 3
        return {"f2p": ["t1", "t2", "t3", "t4"], "p2p": ["e1"], "feature_tests": ["t1", "t2", "t3", "t4"], "patch": "",
                "problems": problems, "mutation": {"total": 3, "killed": round(score * 3), "score": score}}

    def package(info, feat, d, out, seed):
        root = out / f"click-{feat.slug}"
        root.mkdir(parents=True)
        return root

    monkeypatch.setattr(pipeline, "novelty", novelty)
    monkeypatch.setattr(pipeline, "derive", derive)
    monkeypatch.setattr(pipeline, "package", package)
    monkeypatch.setattr(pipeline, "preflight", lambda *a: {"ok": True, "nop": {"reward": 0.0}, "oracle": {"reward": 1.0}})
    return {"path": str(repo), "commit": "c" * 40}


def test_every_canned_proposal_reaches_its_expected_verdict(stubbed, tmp_path):
    out = tmp_path / "proposed"
    replies = propose.FakeProposer().replies(Path(stubbed["path"]), 0, 42, [])
    assert len(replies) == len(FAKE_PROPOSALS)
    for canned, reply in zip(FAKE_PROPOSALS, replies):
        rec = propose.judge(stubbed, Path("python"), [], reply, "fake", tmp_path / "work", out, log=lambda m: None)
        expected = canned["_expect"] if isinstance(canned, dict) else "schema"
        assert (rec["stage"], rec["accepted"]) == (expected, expected == "accepted"), rec["reason"]
        assert rec["reply"] == reply
    assert [p.name for p in out.iterdir()] == ["click-regex-param-type"]


def test_a_failed_preflight_rejects_and_removes_the_package(stubbed, tmp_path, monkeypatch):
    monkeypatch.setattr(pipeline, "preflight", lambda *a: {"ok": False, "nop": {"reward": 0.0}, "oracle": {"reward": 0.0}})
    out = tmp_path / "proposed"
    rec = propose.judge(stubbed, Path("python"), [], good(), "fake", tmp_path / "work", out, log=lambda m: None)
    assert (rec["accepted"], rec["stage"]) == (False, "package")
    assert not (out / "click-regex-param-type").exists() and "task_id" not in rec


def test_model_errors_and_pipeline_errors_are_recorded_not_raised(stubbed, tmp_path, monkeypatch):
    rec = propose.judge(stubbed, Path("python"), [], {"_error": "TimeoutError: slow"}, "m", tmp_path, tmp_path / "o", log=print)
    assert (rec["stage"], rec["reason"]) == ("model", "TimeoutError: slow")
    monkeypatch.setattr(pipeline, "derive", lambda *a: (_ for _ in ()).throw(OSError("disk full")))
    rec = propose.judge(stubbed, Path("python"), [], good(), "m", tmp_path, tmp_path / "o", log=print)
    assert rec["infrastructure_error"] and not rec["accepted"] and "disk full" in rec["reason"]


# ------------------------------------------------------------------------------------------------ evidence and replay
def test_summary_and_record_keep_one_entry_per_model(tmp_path):
    recs = [{"accepted": True, "stage": "accepted", "reason": "", "task_id": "click-a", "reply": {}},
            {"accepted": False, "stage": "derive", "reason": "x", "reply": "r"},
            {"accepted": False, "stage": "derive", "reason": "y", "reply": "r"}]
    s = propose.summarise("ollama/m:7b", recs, 1.0, 42)
    assert (s["accepted"], s["acceptance_rate"], s["rejected_by_stage"]) == (1, 0.333, {"derive": 2})
    path = tmp_path / "proposals.json"
    propose.record(path, s)
    propose.record(path, propose.summarise("fake", recs[:1], 1.0, 42))
    propose.record(path, s)   # a re-run of the same model replaces its entry
    data = json.loads(path.read_text(encoding="utf-8"))
    assert sorted(data["runs"]) == ["fake", "ollama-m-7b"]
    assert (data["total_proposed"], data["total_accepted"], data["acceptance_rate"]) == (4, 2, 0.5)


def test_replay_returns_the_recorded_replies(tmp_path):
    path = tmp_path / "proposals.json"
    propose.record(path, propose.summarise("ollama/m", [{"accepted": False, "stage": "schema", "reason": "", "reply": "one"},
                                                        {"accepted": False, "stage": "schema", "reason": "", "reply": {"k": 2}}], 1, 42))
    propose.record(path, propose.summarise("fake", [{"accepted": False, "stage": "schema", "reason": "", "reply": "three"}], 1, 42))
    assert propose.make_proposer(f"replay:{path}").replies(None, 0, 0, []) == ["one", {"k": 2}, "three"]
    assert propose.make_proposer(f"replay:{path}#ollama-m").replies(None, 0, 0, []) == ["one", {"k": 2}]


# ------------------------------------------------------------------------------------------------------- backends
def test_backend_selection(monkeypatch):
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    assert isinstance(propose.make_proposer("fake"), propose.FakeProposer)
    assert propose.make_proposer("ollama/qwen2.5-coder:7b").name == "ollama/qwen2.5-coder:7b"
    assert propose.make_proposer("openai/gpt-x", "http://localhost:8000").base == "http://localhost:8000"
    with pytest.raises(SystemExit, match="ANTHROPIC_API_KEY"):
        propose.make_proposer("anthropic/claude-x")
    with pytest.raises(SystemExit, match="unknown model"):
        propose.make_proposer("mystery")


def test_ollama_request_and_prompt(monkeypatch, repo):
    sent = {}

    def fake_post(url, body, headers, timeout=900):
        sent.update(url=url, body=body, headers=headers)
        return {"message": {"content": json.dumps(good())}}

    monkeypatch.setattr(propose, "_post", fake_post)
    p = propose.make_proposer("ollama/qwen2.5-coder:7b", "http://127.0.0.1:11434/")
    replies = p.replies(repo, 2, 42, ["option-conflicts"], log=lambda m: None)
    assert len(replies) == 2 and propose.parse_reply(replies[0])["slug"] == "regex-param-type"
    assert sent["url"] == "http://127.0.0.1:11434/api/chat"
    assert "format" not in sent["body"] and sent["body"]["options"]["seed"] == 43 and sent["headers"] == {}
    assert sent["body"]["options"]["num_predict"] == 6144   # a runaway reply cannot block the batch
    user = sent["body"]["messages"][1]["content"]
    assert "option-conflicts" in user and "src/click/types.py" in user and "regex-param-type" in user
    assert "=== edit src/click/types.py ===" in user and "--- find ---" in user   # local models get the tagged format
    p.fmt = "json"
    p.replies(repo, 1, 42, [], log=lambda m: None)
    assert sent["body"]["format"] == "json" and '"edits": [' in sent["body"]["messages"][1]["content"]


# ------------------------------------------------------------------------------------------------ tagged reply format
def test_tagged_format_round_trips_the_good_proposal():
    p = good()
    back = propose.parse_reply("Sure, here it is:\n\n" + propose.to_tagged(p))
    assert back["edits"] == p["edits"] and back["test_source"] == p["test_source"]
    assert back["instruction"].rstrip() == p["instruction"].rstrip()
    for k in ("slug", "family", "title", "symbols", "behaviours", "public_api"):
        assert back[k] == p[k], k
    propose.check_schema(back)


def test_tagged_format_keeps_code_verbatim(repo):
    reply = ('=== slug ===\nquote-heavy\n=== family ===\nx\n=== title ===\nT\n=== instruction ===\n# T\n\n'
             '=== edit src/click/core.py ===\n--- find ---\nclass Command:\n    pass\n--- replace ---\n'
             'class Command:\n    s = "a \\"b\\" \\\\n"\n\n'
             '=== test_source ===\n```python\ndef test_x():\n    assert "\\n" != \'\\t\'\n```\n\n'
             '=== symbols ===\n- \\bquote\\b\n\n=== end ===\nignored chatter\n=== title ===\nnot this\n')
    p = propose.parse_reply(reply)
    assert p["edits"] == [{"file": "src/click/core.py", "find": "class Command:\n    pass\n",
                           "replace": 'class Command:\n    s = "a \\"b\\" \\\\n"\n'}]
    assert p["test_source"] == "def test_x():\n    assert \"\\n\" != '\\t'\n"   # fence dropped, escapes untouched
    assert p["symbols"] == ["\\bquote\\b"] and p["title"] == "T"
    files = propose.apply_edits(repo, p["edits"])
    assert '"a \\"b\\" \\\\n"' in files["src/click/core.py"]


def test_tagged_edit_without_replace_part_is_rejected():
    with pytest.raises(Rejected) as e:
        propose.parse_reply("=== slug ===\nabc\n=== edit src/click/core.py ===\nclass Command:\n")
    assert e.value.stage == "schema" and "--- replace ---" in e.value.reason


def test_a_failing_model_call_becomes_a_recorded_error(monkeypatch, repo):
    monkeypatch.setattr(propose, "_post", lambda *a, **k: (_ for _ in ()).throw(TimeoutError("timed out")))
    replies = propose.make_proposer("ollama/m").replies(repo, 1, 0, [], log=lambda m: None)
    assert replies == [{"_error": "TimeoutError: timed out"}]


def test_anthropic_key_comes_only_from_the_environment(monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "sk-test")
    sent = {}
    monkeypatch.setattr(propose, "_post", lambda url, body, headers, timeout=900: sent.update(h=headers, b=body) or {"content": [{"text": "{}"}]})
    assert propose.make_proposer("anthropic/claude-x").chat("s", "u", 1) == "{}"
    assert sent["h"]["x-api-key"] == "sk-test" and "sk-test" not in json.dumps(sent["b"])


def test_a_proposal_that_reimplements_a_factory_blueprint_is_not_novel(repo):
    files = propose.apply_edits(repo, [{"file": "src/click/types.py", "find": "class UUIDParameterType(ParamType[uuid.UUID]):\n",
                                        "replace": "class Duration(ParamType[int]):\n    pass\n\n\nclass UUIDParameterType(ParamType[uuid.UUID]):\n"}])
    assert propose.duplicates_blueprint(repo, files, "time-span-type") == "duration-param-type"
    assert propose.duplicates_blueprint(repo, files, "x") is not None
    assert propose.duplicates_blueprint(repo, propose.apply_edits(repo, good()["edits"]), good()["slug"]) is None
    assert propose.duplicates_blueprint(repo, {}, "no-color") == "no-color"

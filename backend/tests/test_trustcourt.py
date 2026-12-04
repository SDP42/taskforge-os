import pytest

from app.factory import trustcourt


def _sample(i):
    return trustcourt.samples()[i]


def test_three_sample_prs_get_three_verdicts():
    verdicts = {}
    for s in trustcourt.samples():
        verdicts[s["id"]] = trustcourt.evaluate(s["department"], s["module"], s["new_source"])["verdict"]
    assert verdicts == {"pr-shipping": "REJECT", "pr-bulk": "NEEDS WORK", "pr-refactor": "APPROVE"}


def test_heat_ranks_hunks_and_comment_is_markdown():
    s = _sample(1)
    r = trustcourt.evaluate(s["department"], s["module"], s["new_source"])
    assert r["heat"] and r["heat"][0]["score"] >= r["heat"][-1]["score"]
    assert r["comment"].startswith("## ") and "NEEDS WORK" in r["comment"]


def test_unchanged_file_is_rejected_as_input():
    s = _sample(0)
    from app.config import DEPARTMENTS
    same = (DEPARTMENTS["sales"].root / s["module"]).read_text(encoding="utf-8")
    with pytest.raises(ValueError):
        trustcourt.evaluate("sales", s["module"], same)

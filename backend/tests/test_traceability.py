import pytest

from app.factory import traceability


def test_atoms_split_on_semicolons():
    assert traceability.atoms(["A; B", "`C` **D**"]) == ["A", "B", "C D"]


def test_trace_blueprint_task_links_and_coverage():
    r = traceability.trace("sale-blu-0a4f4a11")
    s = r["summary"]
    assert s["atoms"] == 8 and s["tests"] == 8
    assert s["covered"] + s["weak"] + s["uncovered"] == 8
    case = next(a for a in r["atoms"] if a["text"].startswith("Codes are case-insensitive"))
    assert case["status"] == "covered" and any("case_insensitive" in t for t in case["tests"])
    assert all(x["passed"] for x in r["links"] + r["orphans"])          # reference solution passes every test
    assert sum(len(v) for v in r["executed"].values()) > 5               # real per-test coverage lines


def test_unknown_task():
    with pytest.raises(KeyError):
        traceability.trace("nope")

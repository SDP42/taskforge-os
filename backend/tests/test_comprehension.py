import pytest

from app.factory import comprehension, trustcourt


def _bulk():
    return {s["id"]: s for s in trustcourt.samples()}["pr-bulk"]["new_source"]


def test_questions_are_execution_grounded():
    r = comprehension.questions("sales", "storefront/pricing.py", _bulk())
    assert r["function"] == "bulk_unit_price" and 3 <= len(r["questions"]) <= 5
    first = r["questions"][0]
    assert first["behaviour_changed"]                      # changed behaviour is asked first
    assert len(set(first["options"])) == len(first["options"]) == 4
    truth = comprehension._read(comprehension.ANSWERS)[first["id"]]
    assert truth["answer"] in first["options"] and truth["old"] in first["options"]


def test_answer_and_score(tmp_path, monkeypatch):
    monkeypatch.setattr(comprehension, "SCORES", tmp_path / "u.json")
    r = comprehension.questions("sales", "storefront/pricing.py", _bulk())
    q = r["questions"][0]
    truth = comprehension._read(comprehension.ANSWERS)[q["id"]]
    good = comprehension.answer(q["id"], truth["answer"], "p")
    bad = comprehension.answer(q["id"], truth["old"], "p")
    assert good["correct"] and not bad["correct"] and "OLD behaviour" in bad["explanation"]
    assert comprehension.score("p") == {"person": "p", "asked": 2, "correct": 1, "score": 0.5}


def test_deterministic_and_rejects_unchanged():
    a = comprehension.questions("sales", "storefront/pricing.py", _bulk(), seed=3)
    b = comprehension.questions("sales", "storefront/pricing.py", _bulk(), seed=3)
    assert a["questions"] == b["questions"]
    with pytest.raises(ValueError):
        comprehension.questions("sales", "storefront/pricing.py", trustcourt.DEPARTMENTS["sales"].root.joinpath("storefront/pricing.py").read_text(encoding="utf-8"))

from app.factory import store
from app.factory.lines import bharat


def test_every_task_has_four_languages():
    tasks = [t for t in store.load_all() if t["line"] == "bharat"]
    assert len(tasks) == 4
    for t in tasks:
        assert bharat.extra_check(t)[0]
        tr = t["requirements"]["translations"]
        assert set(tr) == {"en", "hi", "gu", "mr"} and "`ledger/bharat/india.py`" in tr["hi"]["markdown"]


def test_extra_check_rejects_missing_language():
    t = {"requirements": {"translations": {"en": {"markdown": "x"}}}}
    ok, why = bharat.extra_check(t)
    assert not ok and "hi" in why

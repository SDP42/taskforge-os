from app.factory import store
from app.factory.lines import flaky


def test_assert_counter():
    assert flaky.asserts("def t():\n    assert 1\n    for x in (1, 2):\n        assert x\n") == 2
    assert flaky.asserts("not python (") == 0


def test_stress_separates_flaky_from_fixed():
    t = next(t for t in store.load_all() if t["line"] == "flaky" and t["kind"] == "order")
    f = t["target_files"][0]
    bad = flaky.stress("sales", f, t["starter_files"][f], k=3)
    good = flaky.stress("sales", f, t["solution_files"][f], k=3)
    assert 0 < bad["passes"] < bad["runs"] and (good["passes"], good["runs"]) == (6, 6) and len(good["pattern"]) == 6


def test_judge_rejects_deleting_assertions():
    t = next(t for t in store.load_all() if t["line"] == "flaky" and t["kind"] == "randomness")
    f = t["target_files"][0]
    cheat = "from storefront.pricing import bulk_unit_price\n\ndef test_small_orders_pay_list_price():\n    pass\n"
    assert flaky.judge(t, {f: cheat})["solved"] is False

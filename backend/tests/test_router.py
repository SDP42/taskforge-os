from app.factory import router


def test_policies_replay_the_ledger():
    r = router.plan(tasks_per_month=1000)
    assert r["tasks"] > 20
    assert all(n.startswith("excluded") for n in r["excluded"])           # errored runs never count as evidence
    human = r["baseline"]
    assert human["quality"] == 1.0
    best = router.recommend(1.0, r)
    assert best and best["quality"] == 1.0 and best["cost_per_task"] <= human["cost_per_task"]
    costs = [p["cost_per_task"] for p in r["pareto"]]
    quals = [p["quality"] for p in r["pareto"]]
    assert costs == sorted(costs) and quals == sorted(quals)
    p = r["policies"][0]
    assert p["monthly"] == round(p["cost_per_task"] * 1000) or abs(p["monthly"] - p["cost_per_task"] * 1000) <= 1


def test_impossible_floor():
    r = router.plan()
    assert router.recommend(1.01, r) is None

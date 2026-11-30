import pytest

from app.factory import swarm


def test_merge3_detects_real_conflicts():
    base = "a\nb\nc\n"
    assert swarm.merge3("x\na\nb\nc\n", base, "a\nb\nc\nz\n") == ("x\na\nb\nc\nz\n", 0)
    _, conflicts = swarm.merge3("one\na\nb\nc\n", base, "two\na\nb\nc\n")
    assert conflicts == 1


def test_strategies_on_one_shared_file():
    r = swarm.run("sales", size=6, seed=42)
    assert r["failing_before"] > 0 and len(r["tasks"]) == 6
    res = {x["strategy"]: x for x in r["results"]}
    assert res["free-for-all"]["collisions"] > 0                    # concurrent edits to pricing.py collide
    assert res["lock-by-file"]["collisions"] == 0 and res["planner"]["collisions"] == 0
    assert res["lock-by-file"]["wait"] > 0                           # locking trades collisions for waiting
    for x in res.values():                                           # every strategy still ends with a green repo
        assert x["solved"] == 6 and x["semantic_conflicts"] == []


def test_deterministic_and_validates_input():
    a = swarm.run("finance", seed=7, strategies=("free-for-all",))
    b = swarm.run("finance", seed=7, strategies=("free-for-all",))
    assert a["results"][0]["events"] == b["results"][0]["events"]
    with pytest.raises(ValueError):
        swarm.run("nope")

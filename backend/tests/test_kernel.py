"""Kernel self-tests: the factory must produce valid, repeatable tasks."""
from app.factory.lines import blueprints, excavation, mutation
from app.factory.pipeline import build_task, generate
from app.factory.solvers import evaluate
from app.intel import detect, synthetic
from app.intel.jarvis import Jarvis


def test_blueprint_discount_codes_is_valid():
    c = next(c for c in blueprints.candidates("sales", 42) if c.kind == "discount_codes")
    task = build_task(c, 42, lambda _: None)
    assert task and task["tests"]["fail_to_pass"]
    assert evaluate(task, "oracle")["solved"] and not evaluate(task, "null")["solved"]


def test_excavation_and_mutation_produce_candidates():
    assert len(excavation.candidates("finance")) >= 5
    assert len(mutation.candidates("finance")) >= 20


def test_generation_is_repeatable():
    a = generate(7, 6, ["sales", "hr"], log=lambda _: None)["manifest"]["batch_hash"]
    b = generate(7, 6, ["sales", "hr"], log=lambda _: None)["manifest"]["batch_hash"]
    assert a == b


def test_different_seeds_differ():
    a = generate(1, 6, ["marketing"], log=lambda _: None)["manifest"]["batch_hash"]
    b = generate(2, 6, ["marketing"], log=lambda _: None)["manifest"]["batch_hash"]
    assert a != b


def test_detector_finds_injected_incidents():
    s = synthetic.generate(seed=11)["series"]["tickets_per_hour"]
    pred, _ = detect.robust_z(s.values, period=168, threshold=5.0)
    assert detect.score_detection(pred, s.anomalies)["recall"] > 0.5


def test_jarvis_scenario_creates_prescriptions(monkeypatch):
    # live_tick is seeded per wall-clock minute and ~1.3% of minutes carry a 0.4x "incident" for a metric, which can
    # cancel the storm's 2.6x spike — that made this test fail intermittently (docs/19 G14). Pin the clock.
    from datetime import datetime as _dt, timezone as _tz

    from app.intel import jarvis as jarvis_mod

    class Pinned(_dt):
        @classmethod
        def now(cls, tz=None):
            return _dt(2026, 12, 3, 10, 1, tzinfo=_tz.utc)
    monkeypatch.setattr(jarvis_mod, "datetime", Pinned)
    j = Jarvis()
    j.cycle(use_external=False)
    j.inject("monsoon_storm")
    j.cycle(use_external=False)
    assert any(p["metric"] == "late_deliveries_pct" for p in j.prescriptions)
    assert j.command("is it raining?")["intent"] == "weather"


def test_blueprint_gate_keeps_existing_tests_as_pass_to_pass():
    """Regression: a new test module that fails to import must not hide the rest of the suite."""
    from app.factory.lines.e2e import discount_checkout
    task = build_task(discount_checkout("TESTCODE10", 10, 100, "2026-12-31"), 0, lambda _: None)
    assert task is not None
    assert all("test_bp_discount_checkout" in t for t in task["tests"]["fail_to_pass"])
    assert len(task["tests"]["pass_to_pass"]) >= 10


def test_discount_checkout_end_to_end_is_solvable_and_not_trivial():
    from app.factory.lines.e2e import discount_checkout
    task = build_task(discount_checkout("TESTCODE15", 15, 200, "2026-12-31"), 0, lambda _: None)
    assert evaluate(task, "oracle")["solved"] and not evaluate(task, "null")["solved"]

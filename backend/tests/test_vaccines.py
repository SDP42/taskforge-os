import pytest

from app.factory import store
from app.intel import vaccines


@pytest.fixture()
def db(tmp_path, monkeypatch):
    monkeypatch.setattr(vaccines, "DB", tmp_path / "ab.json")


def _pricing():
    return sorted([t for t in store.load_all() if t["line"] == "mutation" and t["target_files"] == ["storefront/pricing.py"]], key=lambda t: t["id"])


def test_antibody_verifies_and_dedupes(db):
    ts = [t for t in _pricing() if t["target_symbol"] == "sales_tax"][:2]
    a = vaccines.vaccinate(ts[0]["id"])
    assert a["test_id"].startswith("tests/antibodies/") and a["fixed_output"] != a["bug_output"]
    b = vaccines.vaccinate(ts[1]["id"])
    assert len(vaccines._load()) <= 2
    if b["id"] == a["id"]:
        assert ts[1]["id"] in b["also_from"]


def test_antibody_catches_a_later_incident_on_the_same_function(db):
    ts = [t for t in _pricing() if t["target_symbol"] == "sales_tax"]
    vaccines.vaccinate(ts[0]["id"])
    hits = [vaccines.check_incident(t["id"])["immune"] for t in ts[1:]]
    assert any(hits)


def test_rejects_non_incident(db):
    blue = next(t for t in store.load_all() if t["line"] == "blueprint")
    with pytest.raises(ValueError):
        vaccines.vaccinate(blue["id"])


def test_boundary_inputs_come_from_the_fixed_source_only():
    src = "LIMIT = 100.0\n\ndef f(x: float, n: int):\n    if x >= LIMIT and n > 5:\n        return 1\n    return 0\n"
    probes = vaccines.boundary_inputs(src, "f", (50.0, 2))
    assert (99.99, 2) in probes and (100.0, 2) in probes and (50.0, 6) in probes


def test_boundary_antibodies_raise_held_out_immunity(db):
    for t in _pricing()[:8]:
        try:
            vaccines.vaccinate(t["id"])
        except ValueError:
            pass
    assert any(a["boundary_checks"] > 0 for a in vaccines._load())
    r = vaccines.immunity("sales", "storefront/pricing.py", limit=16)
    assert r["immunity_after"] > r["immunity_before"]


def test_auto_vaccinate_ignores_missing_and_non_incident_tasks(db):
    vaccines.auto_vaccinate(None)
    blue = next(t for t in store.load_all() if t["line"] == "blueprint")
    vaccines.auto_vaccinate(blue["id"])          # must not raise in the caller's thread

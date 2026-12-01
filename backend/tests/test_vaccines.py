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

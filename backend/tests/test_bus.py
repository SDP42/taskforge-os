import pytest

from app import bus


def test_emit_and_recent_roundtrip():
    ev = bus.emit("test.event", "hello bus", "success", seed=7, hashes=["abc"])
    got = bus.recent(5, "test.event")
    assert got[0]["id"] == ev["id"] and got[0]["seed"] == 7 and got[0]["hashes"] == ["abc"]


def test_emit_rejects_bad_severity():
    with pytest.raises(ValueError):
        bus.emit("test.event", "x", "panic")

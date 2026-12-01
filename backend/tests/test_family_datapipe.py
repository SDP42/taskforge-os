import json

from app.factory import store
from app.factory.lines import datapipe


def test_every_bug_anchor_exists_and_candidates_are_seeded():
    a, b = datapipe.candidates(42), datapipe.candidates(42)
    assert [c.kind for c in a] == [c.kind for c in b] and len(a) == 4


def test_flow_shows_the_damage_and_is_json_safe():
    t = next(t for t in store.load_all() if t["line"] == "datapipe" and t["kind"] == "null-as-zero")
    bad, good = datapipe.flow(t, "starter"), datapipe.flow(t, "solution")
    json.dumps(bad, allow_nan=False)                      # NaN must be stringified for the browser
    assert bad["clean"] == 6 and good["clean"] == 4 and bad["window_28"] == "NaN"

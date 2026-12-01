from app.factory import store
from app.factory.lines import upgrade


def test_tree_marks_removed_apis_and_broken_callers():
    t = next(t for t in store.load_all() if t["line"] == "upgrade" and t["kind"] == "geokit-3")
    tr = upgrade.tree(t)
    status = {a["name"]: a["status"] for a in tr["apis"]}
    assert status == {"distance_km": "removed", "eta_minutes": "removed", "nearest": "removed"}
    assert all(f["broken"] for f in tr["functions"])
    t2 = next(t for t in store.load_all() if t["line"] == "upgrade" and t["kind"] == "geokit-2")
    s2 = {a["name"]: a["status"] for a in upgrade.tree(t2)["apis"]}
    assert s2["distance_km"] == "removed" and s2["nearest"] == "kept"


def test_extra_check_rejects_editing_the_vendored_lib():
    t = {"solution_files": {upgrade.CALLER: "x", upgrade.LIB: "y"}, "params": {"kind": "geokit-2"}}
    assert upgrade.extra_check(t)[0] is False

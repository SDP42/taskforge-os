from app.factory import store
from app.factory.lines import a11y


def test_render_flags_starter_and_clears_solution():
    t = next(t for t in store.load_all() if t["line"] == "a11y" and t["kind"] == "missing-label")
    bad, good = a11y.render(t, "starter"), a11y.render(t, "solution")
    assert bad["signup_form"]["violations"][0]["rule"] == "label" and 'data-a11y="label"' in bad["signup_form"]["html"]
    assert all(not v["violations"] for v in good.values())
    assert "email field: (no label!)" in bad["signup_form"]["reader"] and "dropdown: Team" in good["signup_form"]["reader"]


def test_candidates_are_seeded():
    assert [c.kind for c in a11y.candidates(42)] == [c.kind for c in a11y.candidates(42)]

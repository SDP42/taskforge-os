import ast

from app.factory.lines import legacy


def test_downgrade_translates_fstrings_and_loops():
    src = 'def f(xs, v):\n    out = []\n    for x in xs:\n        out.append(f"{x:<5}|{v:.2f}% {x!r}")\n    return out\n'
    old, n = legacy.downgrade(src)
    assert n == 2 and "range(len(xs))" in old and "%-5s|%.2f%% %r" in old
    ns_new, ns_old = {}, {}
    exec(src, ns_new)
    exec(old, ns_old)
    assert ns_new["f"](["a", "bb"], 1.5) == ns_old["f"](["a", "bb"], 1.5)


def test_unsupported_spec_is_left_modern():
    old, n = legacy.downgrade('x = f"{v:,}"\n')
    assert n == 0 and isinstance(ast.parse(old).body[0].value, ast.JoinedStr)


def test_candidates_cover_three_kinds():
    assert {c.kind for c in legacy.candidates()} == {"format", "loops", "both"}

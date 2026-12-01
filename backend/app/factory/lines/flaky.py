"""N15 Flaky Test Doctor — make a flaky test deterministic without deleting assertions.

Each task ships a NEW test file under tests/families/ that is flaky in one seeded way:
  * order      — tests share a module-level object; one only passes if another ran first
  * randomness — the test draws unseeded random inputs; it passes for some draws and fails for others
The repo's tests/families/conftest.py makes the flakiness reproducible: random is seeded from TF_RUN and family tests
run in reverse order by default, so the normal gate sees the starter fail deterministically.

Extra check (the spec's K=30 stress): the starter must fail at least once and the fix must pass 30/30 across
TF_RUN=0..29 in BOTH orders, and the fix must keep at least as many `assert`s as the starter.
"""
from __future__ import annotations

import ast
import json

from app.factory.candidate import Candidate
from app.factory.sandbox import run_python

LINE = "flaky"
K = 30

FLAKY = {
    "order": {
        "file": "tests/families/test_flaky_cart_state.py",
        "starter": '''"""Cart behaviour checks (added during the Diwali sale rush)."""
from storefront.cart import Cart, item_count, subtotal

_shared = Cart()


def test_add_two_units():
    _shared.add("DIYA-SET", 10.0, 2)
    assert subtotal(_shared) == 20.0


def test_count_after_adding():
    assert item_count(_shared) == 2
''',
        "solution": '''"""Cart behaviour checks (added during the Diwali sale rush)."""
from storefront.cart import Cart, item_count, subtotal


def _cart_with_two_units() -> Cart:
    cart = Cart()
    cart.add("DIYA-SET", 10.0, 2)
    return cart


def test_add_two_units():
    cart = _cart_with_two_units()
    assert subtotal(cart) == 20.0


def test_count_after_adding():
    cart = _cart_with_two_units()
    assert item_count(cart) == 2
''',
        "symptom": "`test_count_after_adding` passes locally but fails on CI about half the time — CI shuffles test order.",
        "skills": ["testing", "shared-state", "test-isolation"],
    },
    "randomness": {
        "file": "tests/families/test_flaky_bulk_price.py",
        "starter": '''"""Small orders keep the list price."""
import random

from storefront.pricing import bulk_unit_price


def test_small_orders_pay_list_price():
    quantity = random.randint(1, 14)
    assert bulk_unit_price(10.0, quantity) == 10.0
''',
        "solution": '''"""Small orders keep the list price."""
from storefront.pricing import bulk_unit_price


def test_small_orders_pay_list_price():
    for quantity in (1, 5, 9):
        assert bulk_unit_price(10.0, quantity) == 10.0
''',
        "symptom": "`test_small_orders_pay_list_price` fails on some CI runs and passes on re-run. Nobody changed pricing.",
        "skills": ["testing", "randomness", "boundary-conditions"],
    },
}


def candidates(seed: int = 42) -> list[Candidate]:
    out = []
    for kind, f in FLAKY.items():
        body = (f"{f['symptom']}\n\nThe flaky test lives in `{f['file']}`. Make it **deterministic**: it must pass on every run, "
                "in any order, with any random seed — and you may **not** delete or weaken its assertions.")
        out.append(Candidate(department="sales", line=LINE, kind=kind, title=f"Flaky test: {f['file'].split('/')[-1]}",
                             target_files=[f["file"]], target_symbol=f["file"].split("/")[-1].removesuffix(".py"),
                             starter_files={f["file"]: f["starter"]}, solution_files={f["file"]: f["solution"]}, skills=f["skills"],
                             context={"body": body, "acceptance": ["Passes 30/30 reruns with different seeds and test orders",
                                                                   "No assertion removed", "No change to production code"],
                                      "complexity": 2, "loc": len(f["solution"].splitlines())},
                             params={"seed": seed, "kind": kind}))
    return out


STRESS = r'''
import json, os, subprocess, sys
cfg = json.load(open("_tf_stress.json"))
res = []
for i in range(cfg["k"]):
    for order in ("forward", "reverse"):
        env = {**os.environ, "TF_RUN": str(i), "TF_ORDER": order}
        p = subprocess.run([sys.executable, "-m", "pytest", "-q", "-p", "no:cacheprovider", cfg["file"]], capture_output=True, text=True, env=env, timeout=60)
        res.append(p.returncode == 0)
print(json.dumps({"passes": sum(res), "runs": len(res), "pattern": [int(x) for x in res]}))
'''


def stress(department: str, file: str, source: str, k: int = K) -> dict:
    r = run_python(department, {file: source, "_tf_stress.json": json.dumps({"file": file, "k": k})}, STRESS, timeout=240)
    if not r.get("ok"):
        return {"passes": 0, "runs": 0, "pattern": [], "error": r.get("error", "")[:200]}
    return {"passes": r["passes"], "runs": r["runs"], "pattern": r["pattern"]}


def asserts(src: str) -> int:
    try:
        return sum(isinstance(n, ast.Assert) for n in ast.walk(ast.parse(src)))
    except SyntaxError:
        return 0


def extra_check(task: dict) -> tuple[bool, str]:
    f = task["target_files"][0]
    s = stress(task["department"], f, task["starter_files"][f])
    o = stress(task["department"], f, task["solution_files"][f])
    if s["passes"] == s["runs"]:
        return False, f"starter never failed in {s['runs']} runs — not flaky"
    if o["passes"] != o["runs"] or not o["runs"]:
        return False, f"fix passed only {o['passes']}/{o['runs']}"
    if asserts(task["solution_files"][f]) < asserts(task["starter_files"][f]):
        return False, "fix has fewer assertions"
    return True, f"starter passed {s['passes']}/{s['runs']} reruns; fix passed {o['passes']}/{o['runs']} (seeds 0–{K - 1}, both orders)"


def judge(task: dict, patch: dict) -> dict:
    """Family-specific scoring for any solver: 60/60 stress passes and no assertion removed."""
    f = task["target_files"][0]
    src = patch.get(f, task["starter_files"][f])
    r = stress(task["department"], f, src)
    kept = asserts(src) >= asserts(task["starter_files"][f])
    return {**r, "assertions_kept": kept, "solved": bool(r["runs"]) and r["passes"] == r["runs"] and kept}

"""N19 Accessibility Lens — fix an accessibility defect in a server-rendered UI component.

The product codebase ships roadmap/ui/components.py (HTML components), roadmap/ui/a11y.py (an offline, stdlib-only
subset of axe-core rules: labels, alt text, button/link names, WCAG AA contrast, tabindex, keyboard-reachable click
targets) and tests requiring every component to pass. Each task plants one real defect (seeded choice).
"""
from __future__ import annotations

import json
import random

from app.config import DEPARTMENTS
from app.factory.candidate import Candidate

LINE = "a11y"
MODULE = "roadmap/ui/components.py"

DEFECTS = {
    "missing-label": ('\'<label for="email">Work email</label>\'\n        ', "",
                      "Screen-reader users report the signup form just says “edit text” — they cannot tell what to type."),
    "low-contrast": ('<p style="color: #4a5568">', '<p style="color: #b8bec9">',
                     "Customers on laptops outdoors cannot read the grey text on the launch banner."),
    "positive-tabindex": ('<a href="/roadmap/{escape(i.lower())}">', '<a href="/roadmap/{escape(i.lower())}" tabindex="3">',
                          "Keyboard users say Tab jumps around the roadmap navigation in a strange order."),
    "unnamed-button": ('<button type="button" aria-label="Open search">', '<button type="button">',
                       "Screen readers announce the search control in the nav as just “button”."),
    "click-div": ('<div role="button" tabindex="0" onclick="vote()">', '<div class="upvote" onclick="vote()">',
                  "Keyboard-only users cannot upvote features on the roadmap cards."),
}


TITLES = {"missing-label": "Signup email field has no label", "low-contrast": "Banner text fails WCAG contrast",
          "positive-tabindex": "Navigation breaks keyboard focus order", "unnamed-button": "Icon-only search button has no name",
          "click-div": "Upvote control is not keyboard accessible"}


def candidates(seed: int = 42, n: int = 4) -> list[Candidate]:
    orig = (DEPARTMENTS["product"].root / MODULE).read_text(encoding="utf-8")
    rng = random.Random(f"a11y:{seed}")
    kinds = sorted(DEFECTS)
    rng.shuffle(kinds)
    out = []
    for kind in kinds[:n]:
        good, bad, symptom = DEFECTS[kind]
        assert good in orig, kind
        body = (f"{symptom}\n\nThe components live in `{MODULE}`. The accessibility rules in `roadmap/ui/a11y.py` and the tests in "
                "`tests/families/test_a11y_components.py` define what “accessible” means here — fix the component, not the rules.")
        out.append(Candidate(department="product", line=LINE, kind=kind, title=f"Accessibility: {TITLES[kind]}",
                             target_files=[MODULE], target_symbol=kind, starter_files={MODULE: orig.replace(good, bad, 1)},
                             solution_files={MODULE: orig}, skills=["accessibility", "html", "empathy"],
                             context={"body": body, "acceptance": ["Every component passes the accessibility rules", "Visual design keeps its intent",
                                                                   "The rules and tests are unchanged"], "complexity": 2, "loc": len(orig.splitlines())},
                             params={"seed": seed, "kind": kind}))
    return out


PROBE = r'''
import json, os, sys
sys.path.insert(0, os.getcwd())
from roadmap.ui import components as c
from roadmap.ui.a11y import annotate, check, accessible_tree
parts = {"signup_form": c.signup_form(), "promo_banner": c.promo_banner("Dark mode ships", "Rolling out to all workspaces this week"),
         "nav_bar": c.nav_bar(["Now", "Next", "Later"]), "feature_card": c.feature_card("Bulk export", 42)}
print(json.dumps({k: {"html": annotate(h), "violations": check(h), "reader": accessible_tree(h)} for k, h in parts.items()}))
'''


def render(task: dict, which: str = "starter") -> dict:
    """Render every component in the sandbox; return annotated HTML, violations and the screen-reader view."""
    from app.factory.sandbox import run_python
    files = task["starter_files"] if which == "starter" else {**task["starter_files"], **task["solution_files"]}
    r = run_python("product", files, PROBE)
    if not r.get("ok"):
        return {"error": r.get("error", "")[:300]}
    return {k: v for k, v in r.items() if k != "ok"}

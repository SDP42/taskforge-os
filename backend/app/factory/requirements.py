"""Requirement writer: renders each candidate as a realistic ticket in one of several house styles."""
from __future__ import annotations

import random

from app.config import DEPARTMENTS
from app.factory.candidate import Candidate
from app.factory.rag import retrieve

STYLES = ["jira", "user-story", "pm-brief", "incident"]

REPORTERS = {
    "sales": ["Priya (Sales Ops)", "Daniel (E-commerce PM)"], "marketing": ["Aisha (Growth)", "Leo (Performance Mktg)"],
    "hr": ["Meera (People Ops)", "Tom (Payroll)"], "finance": ["Rahul (Controller)", "Sofia (AR Team)"],
    "operations": ["Ken (Warehouse Lead)", "Ana (Supply Planning)"], "support": ["Zoe (Support Lead)", "Omar (CX)"],
}


def _reporter(c: Candidate, rng: random.Random) -> str:
    return rng.choice(REPORTERS.get(c.department, [f"{DEPARTMENTS[c.department].name} team"]))


def _examples_from_symptoms(symptoms: dict[str, str], limit: int = 2) -> list[str]:
    out = []
    for msg in list(symptoms.values())[:limit]:
        first = msg.strip().splitlines()[0] if msg.strip() else ""
        where = [ln.strip() for ln in msg.splitlines() if "where" in ln]
        out.append((first + (f"  ({where[0].lstrip('+ ')})" if where else "")).strip())
    return [o for o in out if o]


def render(c: Candidate, rng: random.Random, symptoms: dict[str, str]) -> dict:
    dept = DEPARTMENTS[c.department]
    style = rng.choice(STYLES if c.line in ("mutation", "higher-order") else STYLES[:3])
    related = retrieve(f"{c.target_symbol} {c.context.get('docstring', '')} {c.context.get('story', '')}", k=2,
                       department=c.department, exclude=c.target_symbol)
    reporter = _reporter(c, rng)
    module = c.target_files[0]

    if c.line == "excavation":
        acceptance = [f"`{c.target_symbol}` behaves as documented: {c.context['docstring'] or 'see signature'}",
                      "All existing tests of the codebase pass", "Do not change the public signature"]
        body = (f"The `{c.target_symbol}` function in `{module}` was lost during a refactor and now raises "
                f"`NotImplementedError`. Re-implement it.\n\n**Signature**\n```python\n{c.context['signature']}\n```\n\n"
                f"**Documented behaviour**\n> {c.context['docstring'] or '(undocumented — infer from callers and tests)'}")
    elif c.line in ("mutation", "higher-order"):
        examples = _examples_from_symptoms(symptoms)
        acceptance = ["The reported scenario returns the correct value", "No other behaviour changes",
                      "All existing tests pass"]
        body = (f"{c.context['symptom']} in `{c.target_symbol}` (`{module}`).\n\n"
                + ("**Observed**\n" + "\n".join(f"- `{e}`" for e in examples) + "\n\n" if examples else "")
                + f"**Expected** — behaviour matching the docstring:\n> {c.context.get('docstring') or 'n/a'}")
    elif "body" in c.context:   # Phase 3 task families supply their own brief
        acceptance = c.context["acceptance"]
        body = c.context["body"]
    else:
        acceptance = c.context["acceptance"]
        body = (f"{c.context['story']}\n\nCreate `{module}` exposing `{c.target_symbol}`.")

    header = {
        "jira": f"**[{dept.name.upper()}-{rng.randint(100, 999)}]** · reported by {reporter} · component `{dept.package}`",
        "user-story": f"**User story** · {dept.name} · requested by {reporter}",
        "pm-brief": f"**Product brief** · {dept.name} roadmap · owner {reporter}",
        "incident": f"**Incident INC-{rng.randint(1000, 9999)}** · sev-{rng.choice([2, 3])} · {dept.name} · on-call {reporter}",
    }[style]
    context_md = ""
    if related:
        context_md = "\n\n**Related code (retrieved)**\n" + "\n".join(f"- `{r['module']}::{r['name']}`" for r in related)
    md = f"{header}\n\n{body}\n\n**Acceptance criteria**\n" + "\n".join(f"- [ ] {a}" for a in acceptance) + context_md
    out_extra = {"translations": c.context["translations"]} if "translations" in c.context else {}
    return {**out_extra, "style": style, "markdown": md, "acceptance_criteria": acceptance, "reporter": reporter,
            "related": [{"module": r["module"], "name": r["name"], "score": r["score"]} for r in related]}

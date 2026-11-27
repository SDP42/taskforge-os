"""Issue back-translator (deep-dive #4): render a task's ticket at different hint levels.

located  — names the function and file (easiest; current default)
module   — names only the module/area ("something in storefront pricing")
symptom  — user-facing bug report: what was observed vs expected, no code locations (hardest, most realistic)
"""
from __future__ import annotations

import re

from app.config import DEPARTMENTS
from app.factory import store

AREA = {"storefront": "the online store", "campaigns": "marketing analytics", "people": "the HR system", "ledger": "the finance ledger",
        "warehouse": "warehouse planning", "helpdesk": "the helpdesk", "contracts": "contract management", "devops": "release tooling",
        "analytics": "the analytics toolkit", "sourcing": "procurement", "guard": "access security", "accounts": "customer health scoring",
        "roadmap": "product planning", "workplace": "facilities booking"}


def _observations(task: dict) -> list[str]:
    obs = []
    for msg in task.get("validation", {}).get("symptoms", {}).values():
        first = msg.strip().splitlines()[0] if msg.strip() else ""
        m = re.match(r"assert (.+?) == (.+)", first)
        where = next((ln.strip(" +") for ln in msg.splitlines() if "where" in ln), "")
        call = re.search(r"= (\w+)\((.*)\)", where)
        if m and call:
            obs.append(f"For inputs `({call.group(2)})` the system returned `{m.group(1)}`, but `{m.group(2)}` was expected.")
        elif first:
            obs.append(first)
    return obs[:3]


def _scrub(text: str, task: dict) -> str:
    names = {task["target_symbol"], *task["target_symbol"].split("+"), *[f.split("/")[-1] for f in task["target_files"]], *task["target_files"]}
    for n in sorted(names, key=len, reverse=True):
        text = text.replace(f"`{n}`", "the affected behaviour").replace(n, "the affected behaviour")
    return text


def render(task: dict, hint: str = "located") -> dict:
    dept = DEPARTMENTS[task["department"]]
    area = AREA.get(dept.package, dept.name)
    if hint == "located" or task["line"] not in ("mutation", "higher-order", "excavation"):
        return {"hint": "located", "markdown": task["requirements"]["markdown"]}
    obs = _observations(task)
    if task["line"] == "excavation":
        what = f"A capability in {area} stopped working after a refactor and now errors out."
    else:
        what = f"Users of {area} report wrong results after the last release."
    lines = [f"**Bug report** · {dept.name} · priority P2", "", what, ""]
    if obs:
        lines += ["**Observed**"] + [f"- {o}" for o in obs] + [""]
    if hint == "module":
        lines += [f"**Area:** `{task['target_files'][0].split('/')[0]}` package ({area}). Exact location unknown.", ""]
    else:
        lines += ["**Location:** unknown — reproduce, localise and fix.", ""]
    lines += ["**Acceptance criteria**", "- [ ] The observed scenarios return the expected values",
              "- [ ] No other behaviour changes; all existing tests stay green"]
    md = "\n".join(lines)
    if hint == "symptom":
        md = _scrub(md, task)
    return {"hint": hint, "markdown": md, "observations": len(obs)}


def render_by_id(task_id: str, hint: str) -> dict | None:
    t = store.load(task_id)
    return render(t, hint) if t else None

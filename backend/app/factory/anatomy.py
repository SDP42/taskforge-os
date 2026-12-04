"""N23 Dev Anatomy — a body map of skills for a person or an agent.

Muscles = groups of the shared skill tags (the same tags the factory, Passport and League use).
  strength  = smoothed ability per muscle: logit((solved + 1) / (attempts + 2))  (IRT-style θ on a 0..1 display scale)
  soreness  = failures among the subject's 10 most recent attempts that used the muscle
  atrophy   = days since the muscle was last exercised
Subjects: `agent:<solver>` (valid Arena runs) or `person:<holder>` (Skill Passports and Campus League submissions).
The weekly plan picks unsolved tasks for the three weakest exercised muscles, one difficulty step above the subject's
current level for that muscle (or the nearest difficulty that has tasks for it, flagged `nearest`).
"""
from __future__ import annotations

import json
import math
import time
from collections import defaultdict

from app.config import DATA_DIR, RUNS_DIR
from app.factory import store

MUSCLES = {
    "frontal-lobe": ("Logic & control flow", {"control-flow", "edge-cases", "code-reading", "multi-fault localisation"}),
    "biceps": ("Boundaries", {"boundary-conditions", "magic-numbers"}),
    "forearms": ("Arithmetic & money", {"arithmetic", "money & rounding", "math", "formatting"}),
    "core": ("Data structures & iteration", {"data-structures", "iteration", "aggregation", "sorting"}),
    "shoulders": ("Validation & errors", {"validation"}),
    "calves": ("Dates & time", {"date-time", "dates"}),
    "triceps": ("Text & i18n", {"string-processing", "i18n", "india", "unicode"}),
    "heart": ("Testing & reliability", {"testing", "shared-state", "test-isolation", "randomness", "characterisation-tests"}),
    "spine": ("Systems & delivery", {"devops", "ci-cd", "dockerfile layering", "yaml types", "job ordering", "service graph", "integration", "multi-file feature"}),
    "hands": ("Collaboration & change", {"git", "merge-conflicts", "refactoring", "modern-python", "dependency-upgrades", "api-migration", "reading-changelogs"}),
    "eyes": ("Accessibility & data quality", {"accessibility", "html", "empathy", "data-quality", "data-transforms", "sql"}),
}
SKILL_TO_MUSCLE = {s: m for m, (_, ss) in MUSCLES.items() for s in ss}
BUCKETS = ["easy", "medium", "hard"]


def _attempts_agent(solver: str) -> list[dict]:
    out = []
    for p in sorted(RUNS_DIR.glob(f"{solver}-*.json")):
        try:
            r = json.loads(p.read_text(encoding="utf-8"))
        except ValueError:
            continue
        if r["results"] and sum(1 for x in r["results"] if x.get("error")) / len(r["results"]) > 0.5:
            continue
        out += [{"task_id": x["task_id"], "solved": bool(x["solved"]), "at": r["at"]} for x in r["results"] if not x.get("error")]
    return out


def _attempts_person(holder: str) -> list[dict]:
    out = []
    pdir = DATA_DIR / "passports"
    for p in sorted(pdir.glob("*.json")) if pdir.exists() else []:
        c = json.loads(p.read_text(encoding="utf-8"))
        if c["body"]["holder"].lower() == holder.lower():
            out += [{"task_id": t["task_id"], "solved": bool(t["solved"]), "at": c["body"]["issued_at"]} for t in c["body"]["tasks"]]
    try:
        from app import league
        out += league.attempts_for(holder)
    except Exception:  # noqa: BLE001
        pass
    return out


def subjects() -> dict:
    agents = sorted(a for a in {p.name.split("-")[0] for p in RUNS_DIR.glob("*.json")} if _attempts_agent(a))   # skip agents with only invalid runs
    people = set()
    pdir = DATA_DIR / "passports"
    for p in pdir.glob("*.json") if pdir.exists() else []:
        try:
            people.add(json.loads(p.read_text(encoding="utf-8"))["body"]["holder"])
        except (ValueError, KeyError):
            continue
    try:
        from app import league
        people |= set(league.handles())
    except Exception:  # noqa: BLE001
        pass
    return {"agents": [f"agent:{a}" for a in agents], "people": [f"person:{p}" for p in sorted(people)]}


def body(subject: str, now: float | None = None) -> dict:
    kind, _, name = subject.partition(":")
    if kind not in ("agent", "person") or not name:
        raise ValueError("subject must be agent:<solver> or person:<holder>")
    attempts = _attempts_agent(name) if kind == "agent" else _attempts_person(name)
    tasks = {t["id"]: t for t in store.load_all()}
    now = now or time.time()
    stats = {m: {"solved": 0, "attempts": 0, "last": None, "recent_fail": 0} for m in MUSCLES}
    level = defaultdict(list)
    recent = sorted(attempts, key=lambda a: a["at"])[-10:]
    for a in attempts:
        t = tasks.get(a["task_id"])
        if not t:
            continue
        for m in {SKILL_TO_MUSCLE[s] for s in t.get("skills", []) if s in SKILL_TO_MUSCLE}:
            st = stats[m]
            st["attempts"] += 1
            st["solved"] += a["solved"]
            st["last"] = max(st["last"] or 0, a["at"])
            if a["solved"]:
                level[m].append(BUCKETS.index(t["difficulty"]["bucket"]))
            if a in recent and not a["solved"]:
                st["recent_fail"] += 1
    out = {}
    for m, (label, skills) in MUSCLES.items():
        st = stats[m]
        p = (st["solved"] + 1) / (st["attempts"] + 2)
        theta = math.log(p / (1 - p))
        out[m] = {"label": label, "skills": sorted(skills), "attempts": st["attempts"], "solved": st["solved"],
                  "strength": round(1 / (1 + math.exp(-theta)), 3) if st["attempts"] else None, "theta": round(theta, 3),
                  "soreness": st["recent_fail"], "atrophy_days": round((now - st["last"]) / 86400, 1) if st["last"] else None,
                  "level": BUCKETS[max(level[m])] if level[m] else None}
    solved_ids = {a["task_id"] for a in attempts if a["solved"]}
    exercised = [m for m in out if out[m]["attempts"]]
    weakest = sorted(exercised, key=lambda m: (out[m]["strength"], -out[m]["soreness"], m))[:3]
    plan = []
    for m in weakest:
        want = min(2, (BUCKETS.index(out[m]["level"]) + 1) if out[m]["level"] else 0)
        pool = [t for t in tasks.values() if t["id"] not in solved_ids
                and any(SKILL_TO_MUSCLE.get(s) == m for s in t.get("skills", []))]
        # the step above the current level first; when that bucket has nothing for this muscle, the nearest one that does
        pool.sort(key=lambda t: (abs(BUCKETS.index(t["difficulty"]["bucket"]) - want), BUCKETS.index(t["difficulty"]["bucket"]), t["difficulty"]["score"], t["id"]))
        for t in pool[:2]:
            b = t["difficulty"]["bucket"]
            plan.append({"muscle": m, "label": out[m]["label"], "task_id": t["id"], "title": t["title"], "difficulty": b,
                         "target": BUCKETS[want], "nearest": b != BUCKETS[want]})
    return {"subject": subject, "attempts": len(attempts), "muscles": out, "weakest": weakest, "plan": plan,
            "untrained": [m for m in out if not out[m]["attempts"]]}

"""Phase 5 flywheel — the platform loop with real counts, for the landing page.

Find (N28 Autopsy, N26 Tectonics, N08 ghost deps, N27 incidents) → Factory (validated tasks) → Arena / Swarm (solver
and agent runs) → Trust Court (verdicts) → Skill Passport (credentials) → Agent HR (profiled agents) → back to Find.

Every number is counted from files the features write (task store, run ledger, Evidence Bus log, passports, antibodies),
never typed in. A fresh clone shows small numbers or zeros; that is the honest state.
"""
from __future__ import annotations

import json
import time
from collections import Counter

from app.config import DATA_DIR, RUNS_DIR


def _bus_counts() -> Counter:
    from app import bus
    c: Counter = Counter()
    if bus.LOG.exists():
        for line in bus.LOG.read_text(encoding="utf-8").splitlines():
            try:
                c[json.loads(line)["type"]] += 1
            except (ValueError, KeyError):
                continue
    return c


def _json_len(name: str) -> int:
    p = DATA_DIR / name
    try:
        d = json.loads(p.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return 0
    return len(d) if isinstance(d, (list, dict)) else 0


def counts() -> dict:
    from app.factory import store
    bus = _bus_counts()
    tasks = store.load_all()
    validated = sum((t.get("validation") or {}).get("status") == "validated" for t in tasks)
    lines = Counter(t.get("line") for t in tasks)
    runs, evaluations = 0, 0
    for p in RUNS_DIR.glob("*.json"):
        try:
            evaluations += int(json.loads(p.read_text(encoding="utf-8")).get("total", 0))
            runs += 1
        except (OSError, ValueError, TypeError):
            continue
    passports = len(list((DATA_DIR / "passports").glob("*.json"))) if (DATA_DIR / "passports").exists() else 0
    try:
        from app.factory import agenthr
        team = agenthr.team()
        agents, roster = len(team.get("profiles", {})), len(team.get("swarm_agents", []))
    except Exception:  # noqa: BLE001
        agents, roster = 0, 0
    stages = [
        {"id": "find", "label": "Find", "features": "Autopsy · Tectonics · Slopsquat · Vaccines", "value": bus["autopsy.scan"] + bus["supply.ghost"] + _json_len("antibodies.json") + _json_len("imported_repos.json"),
         "unit": "findings", "breakdown": {"autopsy scans": bus["autopsy.scan"], "ghost-dependency findings": bus["supply.ghost"],
                                            "incident antibodies": _json_len("antibodies.json"), "imported repos": _json_len("imported_repos.json")}},
        {"id": "factory", "label": "Factory", "features": "gate-validated tasks", "value": validated, "unit": "tasks",
         "breakdown": dict(lines.most_common(6))},
        {"id": "arena", "label": "Arena · Swarm", "features": "solvers and agents on the tasks", "value": evaluations + bus["swarm.run"], "unit": "runs",
         "breakdown": {"solver evaluations": evaluations, "benchmark ledgers": runs, "swarm runs": bus["swarm.run"]}},
        {"id": "trust", "label": "Trust Court", "features": "verdicts on AI changes", "value": bus["trust.verdict"], "unit": "verdicts",
         "breakdown": {"verdicts": bus["trust.verdict"], "comprehension answers": _json_len("gate_answers.json")}},
        {"id": "passport", "label": "Skill Passport", "features": "signed credentials", "value": passports, "unit": "credentials",
         "breakdown": {"stored credentials": passports, "issue events": bus["passport.issued"]}},
        {"id": "agenthr", "label": "Agent HR", "features": "agents with evidence-based reviews", "value": agents + roster, "unit": "agents",
         "breakdown": {"profiled from the eval ledger": agents, "swarm agents on the roster": roster}},
    ]
    # say why a stage is small instead of letting a zero look broken
    if not runs:
        stages[2]["note"] = "solver evaluations appear after the first eval run (ollama); swarm runs are live"
        stages[5]["note"] = "ledger profiles appear after the first eval run; swarm agents are reviewed now"
    for st in stages:
        if not st["value"] and "note" not in st:
            st["note"] = "nothing recorded yet on this machine"
    return {"stages": stages, "loop": [s["id"] for s in stages] + [stages[0]["id"]], "at": time.time(),
            "sources": ["data/tasks", "data/runs", "data/bus.jsonl", "data/passports", "data/antibodies.json", "data/agents.json"],
            "note": "counted from files the features write; a fresh clone starts near zero"}

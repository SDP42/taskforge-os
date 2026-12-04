"""N16 Pipeline Surgeon — fix a broken CI workflow, Dockerfile or docker-compose file.

The engineering codebase ships ci/workflow.yml, ci/Dockerfile and ci/docker-compose.yml plus an offline schema checker
(devops/pipelines/check.py, PyYAML only) and tests that require every check to pass. Each task plants ONE realistic
breakage (seeded choice) — the solver must repair the config; the checker and tests verify it.
"""
from __future__ import annotations

import random

from app.config import DEPARTMENTS
from app.factory.candidate import Candidate

LINE = "pipeline"
ROOT = DEPARTMENTS["engineering"].root

BREAKS = [
    ("ci/workflow.yml", "needs-typo", "    needs: [build]\n", "    needs: [biuld]\n",
     "The deploy job never starts on `main`; GitHub shows the workflow as invalid.", "job ordering"),
    ("ci/workflow.yml", "unquoted-version", 'python-version: "3.12"', "python-version: 3.10",
     "CI installs Python 3.1 instead of 3.10 and every job fails at setup.", "yaml types"),
    ("ci/Dockerfile", "copy-order", "COPY requirements.txt .\nRUN pip install --no-cache-dir -r requirements.txt\n",
     "RUN pip install --no-cache-dir -r requirements.txt\nCOPY requirements.txt .\n",
     "`docker build` fails at the pip step: requirements.txt not found.", "dockerfile layering"),
    ("ci/docker-compose.yml", "port-mismatch", '- "8000:8000"', '- "8000:8080"',
     "`docker compose up` starts, but every request to localhost:8000 gets connection refused.", "networking"),
    ("ci/docker-compose.yml", "dangling-depends", "depends_on: [db]", "depends_on: [database]",
     "`docker compose up` refuses to start: a service depends on something that does not exist.", "service graph"),
]


TITLES = {"needs-typo": "Deploy job depends on a job that does not exist", "unquoted-version": "Python version parsed as 3.1 in CI",
          "copy-order": "Dockerfile installs requirements before copying them", "port-mismatch": "Compose maps the wrong container port",
          "dangling-depends": "Compose service depends on a missing service"}

PROBE = r'''
import json, os, sys
sys.path.insert(0, os.getcwd())
import yaml
from devops.pipelines.check import check_repo
wf = yaml.safe_load(open("ci/workflow.yml")) or {}
jobs = wf.get("jobs") or {}
graph = [{"job": k, "needs": ([v["needs"]] if isinstance(v.get("needs"), str) else v.get("needs") or []) if isinstance(v, dict) else []} for k, v in jobs.items()]
comp = yaml.safe_load(open("ci/docker-compose.yml")) or {}
svcs = [{"service": k, "depends_on": (v or {}).get("depends_on") or [], "ports": (v or {}).get("ports") or []} for k, v in (comp.get("services") or {}).items()]
print(json.dumps({"errors": check_repo("."), "jobs": graph, "services": svcs}))
'''


def inspect(task: dict, which: str = "starter") -> dict:
    """Run the offline checker inside the sandbox on the starter or the reference config."""
    from app.factory.sandbox import run_python
    files = task["starter_files"] if which == "starter" else {**task["starter_files"], **task["solution_files"]}
    r = run_python("engineering", files, PROBE)
    return r if r.get("ok") else {"errors": {}, "jobs": [], "services": [], "error": r.get("error", "")[:300]}


def candidates(seed: int = 42, n: int = 4) -> list[Candidate]:
    rng = random.Random(f"pipeline:{seed}")
    picks = rng.sample(BREAKS, n)
    out = []
    for path, kind, good, bad, symptom, skill in picks:
        orig = (ROOT / path).read_text(encoding="utf-8")
        assert good in orig, f"{kind}: anchor missing"
        broken = orig.replace(good, bad, 1)
        body = (f"{symptom}\n\nThe pipeline config lives in `ci/` (workflow, Dockerfile, compose). Run the offline checks with "
                "`pytest tests/families/test_pipelines.py` and fix the configuration — do not change the checker or the tests.")
        out.append(Candidate(department="engineering", line=LINE, kind=kind, title=f"Pipeline: {TITLES[kind]}",
                             target_files=[path], target_symbol=path.split("/")[-1], starter_files={path: broken},
                             solution_files={path: orig}, skills=["devops", "ci-cd", skill],
                             context={"body": body, "acceptance": ["All pipeline checks pass", "Only files under ci/ change",
                                                                   "The checker and its tests are untouched"],
                                      "complexity": 2, "loc": len(orig.splitlines())},
                             params={"seed": seed, "kind": kind}))
    return out

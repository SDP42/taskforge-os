"""Bring-your-own-repo importer (PS gap #1): turn any Python + pytest repository into a TaskForge department.

POST /api/repos/import {"source": "<git URL or local path>"}:
  1. clone (git, --depth 1) or copy into backend/imported/<name>
  2. detect the importable package (dir with __init__.py, not tests) and the tests/ folder
  3. run the suite in the sandbox — it must be green, otherwise the factory cannot prove FAIL→PASS
  4. register it as a dynamic department; all factory lines (excavation, mutation, HOM, testgen) then work on it
Imported repos are persisted in data/imported_repos.json and re-registered on startup.
NOTE: importing runs the repo's own tests. Only import code you trust (sandbox is a subprocess with resource limits, not a VM).
"""
from __future__ import annotations

import json
import re
import shutil
import subprocess
from pathlib import Path

from app.config import BACKEND_DIR, DATA_DIR, DEPARTMENTS, Department

IMPORT_DIR = BACKEND_DIR / "imported"
REGISTRY = DATA_DIR / "imported_repos.json"
PALETTE = ["#e879f9", "#38bdf8", "#facc15", "#4ade80", "#fb923c", "#a3e635"]


def _detect_package(root: Path) -> str | None:
    cands = [p.parent.name for p in root.glob("*/__init__.py") if p.parent.name not in ("tests", "test", "docs")]
    cands += [p.parent.parent.name + "/" + p.parent.name for p in root.glob("src/*/__init__.py")]
    return sorted(cands, key=len)[0] if cands else None


def _register(name: str, package: str, idx: int) -> Department:
    pid = 200 + idx
    dept = Department(name, name.replace("-", " ").title(), pid, package, package, PALETTE[idx % len(PALETTE)], "code", "Imported repository")
    DEPARTMENTS[name] = dept
    from app.factory import rag
    from app.factory.scanner import scan_department
    scan_department.cache_clear(); rag._index.cache_clear()
    return dept


def import_repo(source: str, name: str | None = None) -> dict:
    IMPORT_DIR.mkdir(exist_ok=True)
    name = re.sub(r"[^a-z0-9-]", "-", (name or Path(source.rstrip("/")).stem).lower()).strip("-")[:30] or "repo"
    if name in DEPARTMENTS and not (IMPORT_DIR / name).exists():
        name += "-repo"
    dest = IMPORT_DIR / name
    if dest.exists():
        shutil.rmtree(dest)
    if re.match(r"^(https?://|git@)", source):
        r = subprocess.run(["git", "clone", "--depth", "1", source, str(dest)], capture_output=True, text=True, timeout=180, encoding="utf-8", errors="replace")
        if r.returncode:
            return {"ok": False, "stage": "clone", "error": r.stderr[-400:]}
    else:
        src = Path(source).expanduser().resolve()
        if not src.is_dir():
            return {"ok": False, "stage": "copy", "error": f"{src} is not a directory"}
        shutil.copytree(src, dest, ignore=shutil.ignore_patterns(".git", "__pycache__", ".venv", "node_modules", ".pytest_cache"))
    package = _detect_package(dest)
    tests_dir = next((d for d in ("tests", "test") if (dest / d).is_dir()), None)
    if not package or not tests_dir:
        return {"ok": False, "stage": "detect", "error": f"need a Python package and a tests/ folder (found package={package}, tests={tests_dir})"}
    if tests_dir != "tests":
        (dest / tests_dir).rename(dest / "tests")
    if package.startswith("src/"):
        (dest / "pytest.ini").write_text("[pytest]\npythonpath = src\ntestpaths = tests\n", encoding="utf-8", newline="\n")
        package = package.split("/", 1)[1]
        for p in (dest / "src").iterdir():
            if p.is_dir():
                shutil.move(str(p), str(dest / p.name))
    elif not (dest / "pytest.ini").exists() and not (dest / "pyproject.toml").exists():
        (dest / "pytest.ini").write_text("[pytest]\npythonpath = .\ntestpaths = tests\n", encoding="utf-8", newline="\n")
    reg = json.loads(REGISTRY.read_text(encoding="utf-8")) if REGISTRY.exists() else {}
    dept = _register(name, package, len(reg))
    # move under seed-style root expected by Department.root
    from app.config import SEED_DIR
    target = SEED_DIR / name
    if target.exists():
        shutil.rmtree(target)
    shutil.copytree(dest, target)
    from app.factory.sandbox import run_tests
    run = run_tests(name)
    if not run.ok:
        DEPARTMENTS.pop(name, None); shutil.rmtree(target, ignore_errors=True)
        return {"ok": False, "stage": "baseline", "error": "test suite is not green on the original code", "failed": run.failed[:10],
                "errors": run.errors[:5], "stdout": run.stdout_tail[-600:]}
    from app.factory.lines import excavation, mutation
    reg[name] = {"source": source, "package": package}
    from app import bus
    bus.emit("repo.import", f"Imported repository {name} ({len(run.passed)} tests green)", "success", data={"department": name})
    REGISTRY.write_text(json.dumps(reg, indent=2), encoding="utf-8", newline="\n")
    return {"ok": True, "department": name, "package": package, "tests_passing": len(run.passed),
            "functions": len(__import__("app.factory.scanner", fromlist=["scan_department"]).scan_department(name)),
            "candidates": {"excavation": len(excavation.candidates(name)), "mutation": len(mutation.candidates(name))}, "color": dept.color}


def restore() -> None:
    """Re-register previously imported repos on startup."""
    from app.config import SEED_DIR
    if not REGISTRY.exists():
        return
    for i, (name, meta) in enumerate(json.loads(REGISTRY.read_text(encoding="utf-8")).items()):
        if (SEED_DIR / name).exists() and name not in DEPARTMENTS:
            _register(name, meta["package"], i)


def generate_for(name: str, limit: int = 6, seed: int = 42) -> dict:
    from app.factory import store
    from app.factory.pipeline import generate
    out = generate(seed, limit, [name], log=lambda _: None)
    for t in out["tasks"]:
        store.add(t)
    return {"department": name, **{k: out["manifest"][k] for k in ("candidates", "validated", "rejected", "selected", "batch_hash")},
            "tasks": [{"id": t["id"], "title": t["title"], "line": t["line"]} for t in out["tasks"]]}

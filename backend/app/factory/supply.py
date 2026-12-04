"""N08 Slopsquat Shield — "the AI invented a package that doesn't exist".

Scans a diff, Python/JS source, requirements.txt or package.json for dependencies and classifies each:
  stdlib · local · verified (installed here, in the lockfile, or in the bundled popular list) · typosquat-suspect
  (edit distance ≤ 2 to a popular name) · ghost (unknown offline; with online=True PyPI/npm says it does not exist)
  · brand-new (online: first release < 90 days ago) · undeclared (real package missing from requirements/package.json).
Offline by default; the optional registry lookup sends only the package name and is disabled by TASKFORGE_OFFLINE=1.

Task family (thin): "agent added a ghost dependency — fix without it": a validated task whose starter imports a
non-existent helper package; the gate proves the import breaks the tests and the reference fix passes.
"""
from __future__ import annotations

import ast
import hashlib
import json
import os
import re
import sys
import time
from functools import lru_cache
from importlib import metadata
from pathlib import Path

from app.config import DATA_DIR, DEPARTMENTS

ROOT = Path(__file__).resolve().parents[3]
TOP = DATA_DIR / "top_packages.json"
GHOST_TASKS = DATA_DIR / "ghost_tasks.json"
NODE_BUILTINS = {"fs", "path", "os", "http", "https", "url", "crypto", "stream", "util", "events", "child_process", "zlib",
                 "buffer", "net", "tls", "dns", "assert", "readline", "querystring", "worker_threads", "timers", "process", "module", "vm"}


@lru_cache(maxsize=1)
def _top() -> dict:
    return json.loads(TOP.read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def _installed() -> dict[str, str]:
    """import name → distribution name for everything installed in this environment."""
    out = {}
    for imp, dists in metadata.packages_distributions().items():
        out[imp] = dists[0].lower()
    return out


@lru_cache(maxsize=1)
def _declared() -> dict[str, set[str]]:
    py, js = set(), set()
    req = ROOT / "backend" / "requirements.txt"
    if req.exists():
        for line in req.read_text(encoding="utf-8").splitlines():
            m = re.match(r"\s*([A-Za-z0-9_.\-]+)", line)
            if m and not line.strip().startswith("#"):
                py.add(m.group(1).lower().split("[")[0])
    pkg = ROOT / "frontend" / "package.json"
    if pkg.exists():
        j = json.loads(pkg.read_text(encoding="utf-8"))
        js |= set(j.get("dependencies", {})) | set(j.get("devDependencies", {}))
    return {"pypi": py, "npm": js}


def _local_modules() -> set[str]:
    mods = {"app", "tests"}
    for d in DEPARTMENTS.values():
        if d.root.exists():
            mods |= {p.name for p in d.root.iterdir() if p.is_dir() or p.suffix == ".py"}
            mods |= {p.stem for p in d.root.iterdir() if p.suffix == ".py"}
    return mods


def distance(a: str, b: str) -> int:
    """Damerau–Levenshtein (optimal string alignment)."""
    a, b = a.lower(), b.lower()
    d = [[0] * (len(b) + 1) for _ in range(len(a) + 1)]
    for i in range(len(a) + 1):
        d[i][0] = i
    for j in range(len(b) + 1):
        d[0][j] = j
    for i in range(1, len(a) + 1):
        for j in range(1, len(b) + 1):
            c = 0 if a[i - 1] == b[j - 1] else 1
            d[i][j] = min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c)
            if i > 1 and j > 1 and a[i - 1] == b[j - 2] and a[i - 2] == b[j - 1]:
                d[i][j] = min(d[i][j], d[i - 2][j - 2] + 1)
    return d[-1][-1]


def _norm(n: str) -> str:
    return re.sub(r"[-_.]+", "-", n).lower()


def extract(text: str, filename: str = "") -> list[dict]:
    """Find dependency names in a diff, source file, requirements.txt or package.json."""
    found: list[dict] = []
    lines = text.splitlines()
    is_diff = any(ln.startswith(("+++", "@@")) for ln in lines[:40])
    if is_diff:   # only what the change ADDS
        cur = ""
        body: dict[str, list[str]] = {}
        for ln in lines:
            if ln.startswith("+++"):
                cur = ln[4:].removeprefix("b/").strip()
            elif ln.startswith("+") and not ln.startswith("+++"):
                body.setdefault(cur, []).append(ln[1:])
        for f, ls in body.items():
            found += extract("\n".join(ls), f)
        return found
    name = filename.lower()
    if name.endswith("package.json") or (text.strip().startswith("{") and '"dependencies"' in text):
        try:
            j = json.loads(text)
            for sec in ("dependencies", "devDependencies"):
                found += [{"name": k, "eco": "npm", "via": f"package.json {sec}"} for k in j.get(sec, {})]
            return found
        except ValueError:
            pass
    if name.endswith((".txt", ".in")) or (not name and all(re.match(r"^[A-Za-z0-9_.\-\[\]]+([<>=!~]=?.*)?$", ln.strip()) for ln in lines if ln.strip() and not ln.startswith("#")) and lines):
        for ln in lines:
            m = re.match(r"\s*([A-Za-z0-9_.\-]+)", ln)
            if m and not ln.strip().startswith(("#", "-")):
                found.append({"name": m.group(1), "eco": "pypi", "via": "requirements"})
        return found
    if name.endswith((".js", ".jsx", ".ts", ".tsx", ".mjs")) or re.search(r"\bfrom\s+['\"][^'\"]+['\"]|require\(", text):
        for m in re.finditer(r"""(?:from\s+|import\s*\(\s*|require\(\s*)['"]([^'"]+)['"]""", text):
            spec = m.group(1)
            if spec.startswith((".", "/")):
                continue
            spec = spec.removeprefix("node:")
            parts = spec.split("/")
            pkg = "/".join(parts[:2]) if spec.startswith("@") else parts[0]
            found.append({"name": pkg, "eco": "npm", "via": "import"})
        if found or name.endswith((".js", ".jsx", ".ts", ".tsx", ".mjs")):
            return found
    try:
        tree = ast.parse(text)
    except SyntaxError:
        tree = None
    if tree is not None:
        for n in ast.walk(tree):
            if isinstance(n, ast.Import):
                found += [{"name": a.name.split(".")[0], "eco": "pypi", "via": "import", "import": True} for a in n.names]
            elif isinstance(n, ast.ImportFrom) and n.module and n.level == 0:
                found.append({"name": n.module.split(".")[0], "eco": "pypi", "via": "import", "import": True})
    else:
        for m in re.finditer(r"^\s*(?:from|import)\s+([A-Za-z_][A-Za-z0-9_]*)", text, re.M):
            found.append({"name": m.group(1), "eco": "pypi", "via": "import", "import": True})
    return found


def _registry(name: str, eco: str) -> dict:
    """Optional online check (package name only). Returns {'exists': bool|None, 'first_release': iso|None}."""
    if os.getenv("TASKFORGE_OFFLINE", "0") == "1" or os.getenv("TASKFORGE_VAULT", "0") == "1":
        return {"exists": None, "first_release": None, "note": "offline"}
    import httpx
    try:
        if eco == "pypi":
            r = httpx.get(f"https://pypi.org/pypi/{name}/json", timeout=6, headers={"User-Agent": "taskforge-supply-check"})
            if r.status_code == 404:
                return {"exists": False, "first_release": None}
            times = [f[0]["upload_time"] for f in r.json().get("releases", {}).values() if f]
            return {"exists": True, "first_release": min(times) if times else None}
        r = httpx.get(f"https://registry.npmjs.org/{name}", timeout=6, headers={"User-Agent": "taskforge-supply-check"})
        if r.status_code == 404:
            return {"exists": False, "first_release": None}
        return {"exists": True, "first_release": r.json().get("time", {}).get("created")}
    except Exception as e:  # noqa: BLE001
        return {"exists": None, "first_release": None, "note": f"lookup failed: {type(e).__name__}"}


def classify(dep: dict, online: bool = False) -> dict:
    name, eco = dep["name"], dep["eco"]
    top = _top()
    alias = top["python_import_alias"]
    if eco == "pypi" and dep.get("import"):
        if name in sys.stdlib_module_names or name == "__future__":
            return {**dep, "status": "stdlib", "detail": "Python standard library"}
        if name in _local_modules():
            return {**dep, "status": "local", "detail": "module in this repository"}
        dist = _norm(alias.get(name) or _installed().get(name) or name)
    elif eco == "npm" and name in NODE_BUILTINS:
        return {**dep, "status": "stdlib", "detail": "Node.js built-in"}
    else:
        dist = _norm(name) if eco == "pypi" else name
    popular = {_norm(x) for x in top[eco]} if eco == "pypi" else set(top[eco])
    installed = {_norm(v) for v in _installed().values()} if eco == "pypi" else set()
    declared = {_norm(x) for x in _declared()[eco]} if eco == "pypi" else _declared()[eco]
    out = {**dep, "package": dist}
    if dist in popular or dist in installed or dist in declared:
        known = "installed here" if dist in installed else "in the popular-package list" if dist in popular else "declared in the lockfile"
        if dist not in declared and dep["via"] == "import":
            return {**out, "status": "undeclared", "detail": f"real package ({known}) but not declared in {'requirements.txt' if eco == 'pypi' else 'package.json'}"}
        return {**out, "status": "verified", "detail": known}
    near = sorted(((distance(dist, p), p) for p in popular if abs(len(p) - len(dist)) <= 2), key=lambda x: (x[0], x[1]))
    limit = 1 if len(dist) <= 5 else 2
    reg = _registry(dist, eco) if online else {"exists": None, "first_release": None, "note": "offline"}
    if reg.get("exists") is False:
        return {**out, "status": "ghost", "detail": f"does not exist on {'PyPI' if eco == 'pypi' else 'npm'}", "registry": reg,
                "did_you_mean": near[0][1] if near and near[0][0] <= limit else None}
    if near and near[0][0] <= limit:
        return {**out, "status": "typosquat", "detail": f"{near[0][0]} edit(s) away from popular `{near[0][1]}`", "did_you_mean": near[0][1], "registry": reg}
    if reg.get("exists") and reg.get("first_release"):
        try:
            from datetime import datetime, timezone
            first = datetime.fromisoformat(reg["first_release"].replace("Z", "+00:00"))
            if first.tzinfo is None:
                first = first.replace(tzinfo=timezone.utc)
            age = (datetime.now(timezone.utc) - first).days
            if age < 90:
                return {**out, "status": "brand-new", "detail": f"first published {age} days ago", "registry": reg}
            return {**out, "status": "verified", "detail": f"exists on the registry since {reg['first_release'][:10]}", "registry": reg}
        except ValueError:
            pass
    return {**out, "status": "ghost", "detail": "not installed, not declared, not a known package" + ("" if online else " (offline check — verify online)"), "registry": reg}


SEVERITY = {"ghost": 3, "typosquat": 3, "brand-new": 2, "undeclared": 1, "verified": 0, "local": 0, "stdlib": 0}


def scan(text: str, filename: str = "", online: bool = False) -> dict:
    deps = extract(text, filename)
    seen, out = set(), []
    for d in deps:
        k = (d["eco"], d["name"])
        if k in seen:
            continue
        seen.add(k)
        out.append(classify(d, online))
    out.sort(key=lambda x: (-SEVERITY[x["status"]], x["name"]))
    risky = [x for x in out if SEVERITY[x["status"]] >= 2]
    result = {"dependencies": out, "risky": len(risky), "online": online and os.getenv("TASKFORGE_OFFLINE", "0") != "1",
              "verdict": "block" if any(x["status"] in ("ghost", "typosquat") for x in out) else "review" if risky or any(x["status"] == "undeclared" for x in out) else "clean",
              "counts": {s: sum(x["status"] == s for x in out) for s in SEVERITY}}
    if risky:
        try:
            from app import bus
            bus.emit("supply.ghost", f"Slopsquat Shield: {len(risky)} risky dependenc{'y' if len(risky) == 1 else 'ies'} ({', '.join(x['name'] for x in risky[:3])})", "warn",
                     data={"verdict": result["verdict"]})
        except Exception:  # noqa: BLE001
            pass
    return result


SAMPLES = {
    "ai-diff": ("diff", """--- a/storefront/pricing.py
+++ b/storefront/pricing.py
@@ -1,4 +1,8 @@
 from __future__ import annotations
+import requests
+import fastjsonx
+from pandsa import DataFrame
+from moneyround import round_inr
+import numpy as np
 FREE_SHIPPING_THRESHOLD = 100.0
"""),
    "package.json": ("package.json", json.dumps({"dependencies": {"react": "^18.3.1", "reactt-dom": "^18.3.1", "lodahs": "^4.17.21", "zustand": "^4.5.0",
                                                                  "super-ai-form-validator": "^1.0.0"}}, indent=2)),
    "requirements.txt": ("requirements.txt", "fastapi==0.115.6\nreqeusts==2.32.0\nnumpy==2.1.3\nhuggingface-cli==0.1\nscikit-learn==1.5.2\n"),
}


# ---------------------------------------------------------------- task family: ghost dependency
GHOSTS = ["fastmathx", "moneyround", "pricekit_ai", "datewise2", "safecalc"]


def build_ghost_tasks(n: int = 4, seed: int = 42, log=print) -> dict:
    """Starter = reference code + an import of a non-existent helper package (exactly what hallucinating agents add).
    The gate proves the starter breaks the tests (ImportError) and the reference fix passes everything."""
    import random
    from app.factory import store
    from app.factory.validator import gate
    pool = [t for t in store.load_all() if t["department"] in DEPARTMENTS and t["line"] in ("mutation", "excavation") and len(t["target_files"]) == 1]
    pool.sort(key=lambda t: t["id"])
    rng = random.Random(f"ghost:{seed}")
    rng.shuffle(pool)
    out = []
    for base in pool:
        if len(out) >= n:
            break
        target = base["target_files"][0]
        ghost = GHOSTS[len(out) % len(GHOSTS)]
        sol = base["solution_files"][target]
        lines = sol.splitlines()
        at = max([i + 1 for i, ln in enumerate(lines) if ln.startswith(("import ", "from "))] or [0])
        helper = "round_money" if "round" in sol else "helper"
        starter = "\n".join(lines[:at] + [f"from {ghost} import {helper}  # added by an AI assistant"] + lines[at:]) + "\n"
        g = gate(base["department"], {target: starter}, {target: sol})
        if not g.valid:
            log(f"✗ {base['id']} {g.reason}")
            continue
        key = f"{seed}:{base['id']}:{ghost}"
        tid = "ghost-" + hashlib.sha256(key.encode()).hexdigest()[:8]
        md = (f"**Bug report** · CI is red after an AI-assisted change to `{target}`.\n\nThe module no longer imports. "
              f"Make the tests pass again **without adding any new dependency** — the project must keep using only declared packages.")
        out.append({"id": tid, "department": base["department"], "line": "ghost-dependency", "title": f"Ghost dependency `{ghost}` breaks {target}",
                     "target_files": [target], "starter_files": {target: starter}, "solution_files": {target: sol}, "ghost": ghost,
                     "requirements": {"markdown": md, "acceptance_criteria": ["All existing tests pass", f"`{ghost}` is not imported", "No new dependency is declared"]},
                     "tests": {"fail_to_pass": g.fail_to_pass, "pass_to_pass": g.pass_to_pass}, "base_task": base["id"], "seed": seed,
                     "content_hash": hashlib.sha256(starter.encode() + sol.encode()).hexdigest()})
        log(f"✓ {tid} · {ghost} in {target} · {len(g.fail_to_pass)} fail-to-pass")
    GHOST_TASKS.write_text(json.dumps({"seed": seed, "built_at": int(time.time()), "tasks": out}, indent=1), encoding="utf-8", newline="\n")
    return {"built": len(out), "ids": [t["id"] for t in out]}


def ghost_tasks() -> list[dict]:
    try:
        return json.loads(GHOST_TASKS.read_text(encoding="utf-8"))["tasks"]
    except (OSError, ValueError, KeyError):
        return []

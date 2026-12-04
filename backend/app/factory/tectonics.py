"""N26 Code Tectonics — hidden coupling, churn and fault lines from plain `git log --numstat` (no extra deps).

* churn        — lines added + removed per file over the history window
* coupling     — files that change in the same commit: support (co-changes) and confidence = co / min(changes)
* fault lines  — strongly coupled pairs with NO import link between them (hidden coupling)
* bug density  — share of a file's commits whose subject looks like a fix
* quakes       — commits that move many files at once (big co-changes)
* risk         — churn × (1 + bug density) × (1 + strongest coupling), normalised to 0–1

Deterministic for a given HEAD: the result carries the HEAD sha so any number can be reproduced.
"""
from __future__ import annotations

import ast
import re
import subprocess
from collections import Counter, defaultdict
from itertools import combinations
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
CODE = (".py", ".ts", ".tsx")
SKIP = ("backend/data/", "seed_codebases/", "node_modules/", "dist/", "docs/")
FIX = re.compile(r"\b(fix|bug|repair|hotfix|regression|crash|broken)\b", re.I)
BULK = 25   # commits touching more files than this are refactors/sweeps, not coupling evidence


def _git(*args: str, cwd: Path = ROOT) -> str:
    return subprocess.run(["git", *args], cwd=cwd, capture_output=True, text=True, check=True, timeout=60, encoding="utf-8", errors="replace").stdout


def history(cwd: Path = ROOT, prefix: str = "", max_commits: int = 2000) -> list[dict]:
    raw = _git("log", "--no-merges", "--numstat", f"-n{max_commits}", "--format=%x1e%H%x1f%at%x1f%an%x1f%s", cwd=cwd)
    commits = []
    for block in raw.split("\x1e")[1:]:
        head, *rows = block.strip("\n").split("\n")
        sha, at, author, subject = head.split("\x1f", 3)
        files = []
        for r in rows:
            parts = r.split("\t")
            if len(parts) != 3:
                continue
            a, d, path = parts
            if " => " in path or not path.endswith(CODE) or any(s in path for s in SKIP) or not path.startswith(prefix):
                continue
            files.append({"path": path, "add": int(a) if a.isdigit() else 0, "del": int(d) if d.isdigit() else 0})
        if files:
            commits.append({"sha": sha, "at": int(at), "author": author, "subject": subject, "files": files})
    commits.sort(key=lambda c: (c["at"], c["sha"]))
    return commits


def _imports(path: Path, rel: str, known: set[str]) -> set[str]:
    """Files this file imports (best-effort: python `app.x.y` modules and relative TS imports)."""
    out: set[str] = set()
    try:
        src = path.read_text(errors="ignore", encoding="utf-8")
    except OSError:
        return out
    if rel.endswith(".py"):
        try:
            tree = ast.parse(src)
        except SyntaxError:
            return out
        mods = set()
        for n in ast.walk(tree):
            if isinstance(n, ast.ImportFrom) and n.module:
                mods.add(n.module)
                mods.update(f"{n.module}.{a.name}" for a in n.names)
            elif isinstance(n, ast.Import):
                mods.update(a.name for a in n.names)
        base = rel.split("app/")[0] if "app/" in rel else ""
        for m in mods:
            stem = base + m.replace(".", "/")
            for cand in (stem + ".py", stem + "/__init__.py"):
                if cand in known:
                    out.add(cand)
    else:
        for spec in re.findall(r"""from\s+["'](\.{1,2}/[^"']+)["']|import\(\s*["'](\.{1,2}/[^"']+)["']""", src):
            s = spec[0] or spec[1]
            target = (Path(rel).parent / s).as_posix()
            parts: list[str] = []
            for seg in target.split("/"):
                if seg == "..":
                    parts and parts.pop()
                elif seg != ".":
                    parts.append(seg)
            t = "/".join(parts)
            for cand in (t, t + ".ts", t + ".tsx", t + "/index.ts", t + "/index.tsx"):
                if cand in known:
                    out.add(cand)
    return out


def _is_test(p: str) -> bool:
    n = p.rsplit("/", 1)[-1]
    return "/tests/" in f"/{p}" or "__tests__/" in p or n.startswith("test_") or n.endswith(("_test.py", ".test.ts", ".test.tsx", ".spec.ts"))


def analyse(cwd: Path = ROOT, prefix: str = "", min_support: int = 3, min_conf: float = 0.5, top: int = 40, buckets: int = 12) -> dict:
    commits = history(cwd, prefix)
    if not commits:
        return {"head": "", "commits": 0, "files": [], "faults": [], "coupling": [], "quakes": [], "strata": [], "dirs": []}
    head = _git("rev-parse", "HEAD", cwd=cwd).strip()
    changes, churn, fixes, owners = Counter(), Counter(), Counter(), defaultdict(Counter)
    pair = Counter()
    for c in commits:
        paths = sorted({f["path"] for f in c["files"]})
        fix = bool(FIX.search(c["subject"]))
        for f in c["files"]:
            churn[f["path"]] += f["add"] + f["del"]
            owners[f["path"]][c["author"]] += 1
        for p in paths:
            changes[p] += 1
            fixes[p] += fix
        if 1 < len(paths) <= BULK:
            for a, b in combinations(paths, 2):
                pair[(a, b)] += 1
    alive = {p for p in changes if (cwd / p).exists()}
    imports = {p: _imports(cwd / p, p, alive) for p in alive}

    coupling = []
    for (a, b), co in pair.items():
        if co < min_support or a not in alive or b not in alive:
            continue
        conf = co / min(changes[a], changes[b])
        if conf < min_conf:
            continue
        linked = b in imports.get(a, ()) or a in imports.get(b, ())
        coupling.append({"a": a, "b": b, "co_changes": co, "confidence": round(conf, 3), "import_link": linked})
    coupling.sort(key=lambda x: (-x["confidence"], -x["co_changes"], x["a"], x["b"]))
    for c in coupling:   # a test changing with the code it tests is expected coupling, not a hidden fault line
        c["test_pair"] = _is_test(c["a"]) != _is_test(c["b"])
    faults = [c for c in coupling if not c["import_link"] and not c["test_pair"]]
    strongest = defaultdict(float)
    for c in coupling:
        strongest[c["a"]] = max(strongest[c["a"]], c["confidence"])
        strongest[c["b"]] = max(strongest[c["b"]], c["confidence"])

    raw_risk = {p: churn[p] * (1 + fixes[p] / changes[p]) * (1 + strongest[p]) for p in alive}
    mx = max(raw_risk.values() or [1]) or 1
    files = [{"path": p, "changes": changes[p], "churn": churn[p], "bug_density": round(fixes[p] / changes[p], 3),
              "owner": owners[p].most_common(1)[0][0], "owners": len(owners[p]), "max_coupling": round(strongest[p], 3),
              "risk": round(raw_risk[p] / mx, 3)} for p in alive]
    files.sort(key=lambda f: (-f["risk"], f["path"]))

    quakes = sorted(({"sha": c["sha"][:8], "at": c["at"], "subject": c["subject"], "files": len(c["files"]),
                      "lines": sum(f["add"] + f["del"] for f in c["files"])} for c in commits), key=lambda q: (-q["files"], -q["lines"], q["sha"]))[:12]

    def top_dir(p: str) -> str:
        parts = p.split("/")
        return "/".join(parts[:3]) if len(parts) > 3 else "/".join(parts[:-1]) or "."
    dir_churn = Counter()
    for c in commits:
        for f in c["files"]:
            dir_churn[top_dir(f["path"])] += f["add"] + f["del"]
    dirs = [d for d, _ in dir_churn.most_common(10)]
    t0, t1 = commits[0]["at"], commits[-1]["at"]
    buckets = max(1, min(buckets, len(commits)))
    strata = []
    for k in range(buckets):   # equal-commit layers: bursty histories still give readable strata
        cs = commits[len(commits) * k // buckets: len(commits) * (k + 1) // buckets]
        lo, hi = cs[0]["at"], cs[-1]["at"]
        layer = Counter()
        for c in cs:
            for f in c["files"]:
                if top_dir(f["path"]) in dirs:
                    layer[top_dir(f["path"])] += f["add"] + f["del"]
        strata.append({"from": int(lo), "to": int(hi), "commits": len(cs), "churn": {d: layer[d] for d in dirs},
                       "quake": max((len(c["files"]) for c in cs), default=0)})
    return {"head": head, "prefix": prefix, "commits": len(commits), "from": t0, "to": t1, "min_support": min_support,
            "min_conf": min_conf, "files": files[:top], "coupling": coupling[:top], "faults": faults[:top],
            "totals": {"coupling": len(coupling), "faults": len(faults), "test_pairs": sum(c["test_pair"] for c in coupling), "files": len(files)},
            "quakes": quakes, "strata": strata, "dirs": dirs}


def fix_tasks(result: dict, n: int = 3) -> list[dict]:
    """Flywheel hook: turn the worst fault lines into refactor-task briefs for the factory."""
    return [{"title": f"Decouple {Path(f['a']).name} and {Path(f['b']).name}",
             "why": f"They changed together in {f['co_changes']} commits ({f['confidence']:.0%}) with no import link — hidden coupling.",
             "files": [f["a"], f["b"]]} for f in result["faults"][:n]]

"""N28 Vibe-Code Autopsy — a full health scan of any Python folder, with a prioritised fix list.

Organ = module. For each folder (read-only; .git / venvs / node_modules skipped; ≤ 400 files):
  * tests       — which modules no test imports ("flatline"), test count, suite result in the sandbox
  * mutation    — a sample of single-token mutants of tested modules, killed / survived (sandbox runs)
  * secrets     — known token shapes + high-entropy strings assigned to key/secret/token/password names (values masked)
  * deps        — Slopsquat Shield (N08) on requirements.txt and every import
  * complexity  — cyclomatic complexity per function (> 10 flagged)
  * dead code   — top-level functions never referenced anywhere else
  * README      — paths and commands it mentions that don't exist (same checks as Doc Rings, N29)
Untrusted code is only ever executed through the sandbox (tempdir copy, stripped env, rlimits, timeout).
"""
from __future__ import annotations

import ast
import math
import random
import re
from collections import Counter
from pathlib import Path

from app.config import BACKEND_DIR, DEPARTMENTS
from app.factory.lines.mutation import apply_edit, find_edits
from app.factory.sandbox import run_tests_at
from app.factory.scanner import cyclomatic

SKIP = {".git", ".venv", "venv", "node_modules", "__pycache__", ".pytest_cache", "dist", "build"}
SAMPLES = BACKEND_DIR / "samples"
TOKEN_SHAPES = [(r"AKIA[0-9A-Z]{16}", "AWS access key"), (r"gh[pousr]_[A-Za-z0-9]{30,}", "GitHub token"), (r"xox[baprs]-[A-Za-z0-9-]{10,}", "Slack token"),
                (r"-----BEGIN [A-Z ]*PRIVATE KEY-----", "private key"), (r"eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}", "JWT")]
SECRET_NAME = re.compile(r"(key|secret|token|passw(or)?d|pwd|api)", re.I)


def targets() -> list[dict]:
    out = [{"id": f"sample:{p.name}", "label": f"sample · {p.name}", "path": str(p)} for p in sorted(SAMPLES.iterdir()) if p.is_dir()] if SAMPLES.exists() else []
    out += [{"id": f"dept:{k}", "label": f"department · {d.name}", "path": str(d.root)} for k, d in DEPARTMENTS.items() if d.root.exists()]
    return out


def resolve(target: str) -> Path:
    kind, _, name = target.partition(":")
    if kind == "sample":
        p = SAMPLES / name
    elif kind == "dept" and name in DEPARTMENTS:
        p = DEPARTMENTS[name].root
    elif kind == "path":
        p = Path(name).expanduser().resolve()
    else:
        raise ValueError("target must be sample:<name>, dept:<key> or path:<absolute folder>")
    if not p.is_dir():
        raise ValueError(f"{p} is not a folder")
    return p


def _files(root: Path) -> list[Path]:
    out = []
    for p in sorted(root.rglob("*")):
        if any(part in SKIP for part in p.relative_to(root).parts) or not p.is_file():
            continue
        out.append(p)
        if len(out) >= 400:
            break
    return out


def _entropy(s: str) -> float:
    c = Counter(s)
    return -sum(v / len(s) * math.log2(v / len(s)) for v in c.values())


def _mask(v: str) -> str:
    return v[:4] + "…" + f"({len(v)} chars)"


def scan(target: str, mutants: int = 8, seed: int = 42) -> dict:
    root = resolve(target)
    files = _files(root)
    rel = lambda p: p.relative_to(root).as_posix()  # noqa: E731
    py = [p for p in files if p.suffix == ".py"]
    tests = [p for p in py if p.name.startswith("test_") or "tests" in p.relative_to(root).parts]
    src = [p for p in py if p not in tests]
    findings: list[dict] = []

    def f(kind, sev, where, msg, fix):
        findings.append({"kind": kind, "severity": sev, "where": where, "message": msg, "fix": fix})

    # ---- parse modules, complexity, definitions/references
    trees, defs, names_used = {}, {}, Counter()
    for p in py:
        try:
            trees[p] = ast.parse(p.read_text(errors="ignore", encoding="utf-8"))
        except SyntaxError as e:
            f("syntax", 3, f"{rel(p)}:{e.lineno}", f"does not parse: {e.msg}", "Fix the syntax error")
    for p, t in trees.items():
        for n in ast.walk(t):
            if isinstance(n, ast.Name):
                names_used[n.id] += 1
            elif isinstance(n, ast.Attribute):
                names_used[n.attr] += 1
            elif isinstance(n, ast.alias):
                names_used[n.name.split(".")[-1]] += 1
    organs = []
    test_text = "\n".join(p.read_text(errors="ignore", encoding="utf-8") for p in tests)
    for p in src:
        t = trees.get(p)
        mod = rel(p)[:-3].replace("/", ".")
        short = mod.split(".")[-1]
        tested = bool(re.search(rf"\b(from|import)\s+[\w.]*\b{re.escape(short)}\b", test_text))
        funcs = []
        if t:
            for n in t.body:
                if isinstance(n, (ast.FunctionDef, ast.ClassDef)):
                    cx = cyclomatic(n) if isinstance(n, ast.FunctionDef) else 1
                    funcs.append({"name": n.name, "line": n.lineno, "complexity": cx})
                    if cx > 10:
                        f("complexity", 2, f"{rel(p)}:{n.lineno}", f"`{n.name}` has cyclomatic complexity {cx}", f"Split `{n.name}` into smaller functions and test each branch")
                    if isinstance(n, ast.FunctionDef) and not n.name.startswith(("test_", "__")) and names_used[n.name] <= 0 and p.name != "__init__.py":
                        f("dead-code", 1, f"{rel(p)}:{n.lineno}", f"`{n.name}` is never referenced", f"Delete `{n.name}` or cover it with a test")
            for n in ast.walk(t):   # definition sites count as a use; subtract them
                pass
        loc = len(p.read_text(errors="ignore", encoding="utf-8").splitlines())
        organs.append({"module": rel(p), "loc": loc, "functions": funcs, "tested": tested, "lesions": 0})
        if not tested and p.name not in ("__init__.py",) and loc > 3 and p.name not in ("app.py", "main.py", "setup.py", "conftest.py"):
            f("untested", 2, rel(p), "no test imports this module", f"Write tests for `{rel(p)}`")
    # ---- secrets
    for p in files:
        if p.suffix not in (".py", ".js", ".ts", ".env", ".yml", ".yaml", ".json", ".toml", ".cfg", ".ini", ".txt") and p.name != ".env":
            continue
        for i, line in enumerate(p.read_text(errors="ignore", encoding="utf-8").splitlines(), 1):
            for pat, what in TOKEN_SHAPES:
                m = re.search(pat, line)
                if m:
                    f("secret", 3, f"{rel(p)}:{i}", f"{what} in source ({_mask(m.group(0))})", "Revoke it, move it to an environment variable, rewrite history")
            m = re.search(r"([A-Za-z_][A-Za-z0-9_]*)\s*[:=]\s*[\"']([^\"'\s]{16,})[\"']", line)
            if m and SECRET_NAME.search(m.group(1)) and _entropy(m.group(2)) > 3.8:
                f("secret", 3, f"{rel(p)}:{i}", f"`{m.group(1)}` holds a high-entropy literal ({_mask(m.group(2))}, entropy {_entropy(m.group(2)):.1f} bits/char)",
                  "Move the secret to an environment variable or a secrets manager")
    # ---- dependencies (N08)
    from app.factory import supply
    dep_text = "\n".join((root / n).read_text(encoding="utf-8") for n in ("requirements.txt",) if (root / n).exists())
    deps = supply.scan(dep_text, "requirements.txt")["dependencies"] if dep_text else []
    for p in src:
        for d in supply.scan(p.read_text(errors="ignore", encoding="utf-8"), p.name)["dependencies"]:
            if d["status"] in ("ghost", "typosquat") and d["name"] not in {x["name"] for x in deps}:
                deps.append({**d, "via": rel(p)})
    local = {p.stem for p in src} | {p.name for p in root.iterdir() if p.is_dir()}
    deps = [d for d in deps if d["name"] not in local]
    for d in deps:
        if d["status"] in ("ghost", "typosquat"):
            f("dependency", 3, d.get("via", "requirements.txt"), f"`{d['name']}` — {d['detail']}", f"Remove `{d['name']}`" + (f" (did you mean `{d['did_you_mean']}`?)" if d.get("did_you_mean") else ""))
    # ---- README truthfulness (N29-style checks, relative to the folder)
    readme = next((root / n for n in ("README.md", "readme.md", "README.rst") if (root / n).exists()), None)
    if readme:
        txt = readme.read_text(errors="ignore", encoding="utf-8")
        for m in re.finditer(r"`([\w\-./]+\.(?:py|ya?ml|json|toml|cfg|txt|md))`", txt):
            if not (root / m.group(1)).exists():
                f("readme", 1, "README", f"mentions `{m.group(1)}`, which does not exist", "Update the README")
        for m in re.finditer(r"`python ([\w./-]+\.py)((?:\s+--[\w-]+(?:\s+\S+)?)*)`", txt):
            script = root / m.group(1)
            if not script.exists():
                f("readme", 1, "README", f"command runs `{m.group(1)}`, which does not exist", "Update the README")
            else:
                for flag in re.findall(r"--[\w-]+", m.group(2)):
                    if flag not in script.read_text(errors="ignore", encoding="utf-8"):
                        f("readme", 1, "README", f"`{m.group(1)}` has no `{flag}` option", "Update the README or add the option")
        from app.factory.docrot import run_doctest   # README examples are executed in the sandbox, in this folder
        for m in re.finditer(r"```(?:python|pycon)\n(.*?)```", txt, re.S):
            if ">>>" in m.group(1):
                r_ = run_doctest(m.group(1), root)
                if not r_["ok"]:
                    f("readme", 2, "README", f"example does not run as documented: {r_['note']}", "Fix the README example or the code it documents")
    else:
        f("readme", 1, "README", "no README", "Write a README with setup and test commands")
    # ---- run the suite and sample mutants (sandbox)
    suite = {"ran": False}
    mutation = {"sampled": 0, "killed": 0, "survivors": []}
    if tests:
        base = run_tests_at(root, None, 90, "autopsy")
        suite = {"ran": True, "passed": len(base.passed), "failed": len(base.failed) + len(base.errors), "collection_error": base.collection_error}
        if base.failed or base.errors:
            f("tests", 3, "tests/", f"{suite['failed']} test(s) fail on the current code", "Make the suite green before changing anything")
        elif base.passed:
            rng = random.Random(f"{seed}:{root.name}")
            pool = []
            for o in organs:
                if o["tested"]:
                    s = (root / o["module"]).read_text(encoding="utf-8")
                    pool += [(o["module"], s, e) for e in find_edits(s, 1, len(s.splitlines()))]
            rng.shuffle(pool)
            for mod, s, e in pool[:mutants]:
                r = run_tests_at(root, {mod: apply_edit(s, e)}, 60, "mutant")
                killed = bool(r.failed or r.errors or r.collection_error)
                mutation["sampled"] += 1
                mutation["killed"] += killed
                if not killed:
                    mutation["survivors"].append(f"{mod}:{e.line} {e.original}→{e.replacement}")
            if mutation["sampled"] >= 4 and mutation["killed"] / mutation["sampled"] < 0.7:
                f("weak-tests", 2, "tests/", f"only {mutation['killed']}/{mutation['sampled']} planted bugs were caught", "Add assertions for the surviving mutants")
    else:
        f("tests", 3, "tests/", "no tests at all", "Add a tests/ folder with at least one test per module")
    # ---- organs, score, fix list
    for o in organs:
        o["lesions"] = sum(1 for x in findings if x["where"].split(":")[0] == o["module"])
    sev = sum(x["severity"] for x in findings)
    health = max(0, 100 - sev * 4)
    fixes = sorted(findings, key=lambda x: (-x["severity"], x["kind"], x["where"]))
    tasks = [{"rank": i + 1, "title": x["fix"], "why": x["message"], "where": x["where"], "severity": x["severity"]} for i, x in enumerate(fixes[:12])]
    return {"target": target, "root": str(root), "files": len(files), "python_files": len(py), "test_files": len(tests),
            "organs": organs, "findings": findings, "suite": suite, "mutation": mutation, "dependencies": deps, "health": health,
            "fix_tasks": tasks, "counts": dict(Counter(x["kind"] for x in findings))}


def report_markdown(r: dict) -> str:
    lines = [f"# Vibe-Code Autopsy — {r['target']}", "", f"**Health {r['health']}/100** · {r['python_files']} Python files · {r['test_files']} test files", ""]
    if r["suite"].get("ran"):
        lines.append(f"- Test suite: {r['suite']['passed']} passed, {r['suite']['failed']} failed")
    if r["mutation"]["sampled"]:
        lines.append(f"- Planted bugs caught: {r['mutation']['killed']}/{r['mutation']['sampled']}")
    lines += ["", "## Fix list (highest risk first)", ""]
    lines += [f"{t['rank']}. **{t['title']}** — {t['why']} (`{t['where']}`)" for t in r["fix_tasks"]]
    return "\n".join(lines)

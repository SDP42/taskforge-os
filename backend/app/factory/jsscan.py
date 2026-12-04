"""JavaScript / TypeScript support for the Vibe-Code Autopsy (N28).

Static (no code executed): modules, which modules tests import, per-function complexity (branch tokens inside each
function body, found by brace matching), exported functions nobody imports, package.json dependencies (Slopsquat
Shield) and a missing lockfile.
Dynamic (sandbox only): if the project uses Node's built-in test runner (`node --test`, no install needed) the suite runs
in a tempdir copy with a stripped environment, rlimits and a timeout; single-token mutants of tested modules are run the
same way to measure test strength.
"""
from __future__ import annotations

import json
import random
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

JS_EXT = (".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx")
BRANCH = re.compile(r"\bif\b|\bfor\b|\bwhile\b|\bcase\b|\bcatch\b|&&|\|\||\?(?![.?])")
FUNC = re.compile(r"(?:export\s+)?(?:async\s+)?function\s+(\w+)\s*\([^)]*\)[^{]*\{|(?:export\s+)?(?:const|let)\s+(\w+)\s*=\s*(?:async\s*)?\([^)]*\)\s*=>\s*\{")
MUTATIONS = [(r"(?<![=!<>])>=(?!=)", ">"), (r"(?<![=!<>])<=(?!=)", "<"), (r"===", "!=="), (r"(?<=\s)\+(?=\s)", "-"), (r"(?<=\s)-(?=\s)", "+"), (r"\*", "/")]



def _node_env(node: str) -> dict[str, str]:
    """Stripped env for node --test; Windows needs SYSTEMROOT and node's own folder on PATH."""
    import os
    env = {"PATH": "/usr/bin:/bin", "NODE_OPTIONS": "", "NO_COLOR": "1"}
    if os.name == "nt":
        env["PATH"] = os.pathsep.join((os.path.dirname(node), os.environ.get("SYSTEMROOT", r"C:\Windows") + r"\System32"))
        for k in ("SYSTEMROOT", "TEMP", "TMP", "WINDIR"):
            if k in os.environ:
                env[k] = os.environ[k]
    return env

def is_test(rel: str) -> bool:
    return bool(re.search(r"(\.test\.|\.spec\.|(^|/)__tests__/|(^|/)tests?/)", rel))


def functions(src: str) -> list[dict]:
    out = []
    for m in FUNC.finditer(src):
        name = m.group(1) or m.group(2)
        i, depth = m.end(), 1
        while i < len(src) and depth:
            depth += {"{": 1, "}": -1}.get(src[i], 0)
            i += 1
        body = src[m.end():i]
        out.append({"name": name, "line": src[: m.start()].count("\n") + 1, "complexity": 1 + len(BRANCH.findall(body)),
                    "exported": src[m.start():m.end()].lstrip().startswith("export")})
    return out


def _node() -> str | None:
    return shutil.which("node") or next((p for p in ("/usr/local/bin/node", "/opt/homebrew/bin/node") if Path(p).exists()), None)


def uses_node_test(root: Path, tests: list[Path]) -> bool:
    pkg = root / "package.json"
    script = json.loads(pkg.read_text(encoding="utf-8")).get("scripts", {}).get("test", "") if pkg.exists() else ""
    return "node --test" in script or any("node:test" in t.read_text(errors="ignore", encoding="utf-8") for t in tests)


def run_node_tests(root: Path, overlay: dict[str, str] | None = None, timeout: int = 60) -> dict:
    """`node --test` in a sandboxed copy (stripped env, CPU/file-size limits, timeout). No npm install, no network."""
    from app.factory.sandbox import _limits
    node = _node()
    if not node:
        return {"ran": False, "reason": "node not installed"}
    with tempfile.TemporaryDirectory(prefix="tf-js-") as tmp:
        work = Path(tmp) / "work"
        shutil.copytree(root, work, ignore=shutil.ignore_patterns("node_modules", ".git", "dist", "build"))
        for rel, content in (overlay or {}).items():
            (work / rel).write_text(content, encoding="utf-8", newline="\n")
        try:
            p = subprocess.run([node, "--test"], cwd=work, capture_output=True, text=True, timeout=timeout, preexec_fn=_limits,
                               env=_node_env(node), encoding="utf-8", errors="replace")
        except subprocess.TimeoutExpired:
            return {"ran": True, "passed": 0, "failed": 1, "timeout": True}
    num = lambda k: int(m.group(1)) if (m := re.search(rf"^# {k} (\d+)", p.stdout, re.M)) else 0  # noqa: E731
    return {"ran": True, "passed": num("pass"), "failed": num("fail") + num("cancelled"), "collection_error": p.returncode != 0 and num("tests") == 0}


def scan(root: Path, files: list[Path], f, mutants: int = 8, seed: int = 42) -> dict:
    """Adds findings through `f(kind, severity, where, message, fix)`; returns organs, suite and mutation results."""
    rel = lambda p: p.relative_to(root).as_posix()  # noqa: E731
    js = [p for p in files if p.suffix in JS_EXT]
    tests = [p for p in js if is_test(rel(p))]
    src = [p for p in js if p not in tests and "config" not in p.name]
    test_text = "\n".join(t.read_text(errors="ignore", encoding="utf-8") for t in tests)
    all_text = {p: p.read_text(errors="ignore", encoding="utf-8") for p in js}
    organs = []
    for p in src:
        text = all_text[p]
        stem = p.stem
        tested = bool(re.search(rf"""(?:from|require\()\s*['"][^'"]*{re.escape(stem)}(?:\.[mc]?[jt]sx?)?['"]""", test_text))
        fns = functions(text)
        for fn in fns:
            if fn["complexity"] > 10:
                f("complexity", 2, f"{rel(p)}:{fn['line']}", f"`{fn['name']}` has cyclomatic complexity {fn['complexity']}", f"Split `{fn['name']}` and test each branch")
            others = "\n".join(t for q, t in all_text.items() if q != p)
            if fn["exported"] and not re.search(rf"\b{re.escape(fn['name'])}\b", others):
                f("dead-code", 1, f"{rel(p)}:{fn['line']}", f"exported `{fn['name']}` is never imported", f"Delete `{fn['name']}` or cover it with a test")
        loc = len(text.splitlines())
        organs.append({"module": rel(p), "loc": loc, "functions": [{"name": x["name"], "line": x["line"], "complexity": x["complexity"]} for x in fns],
                       "tested": tested, "lesions": 0, "language": "typescript" if p.suffix in (".ts", ".tsx") else "javascript"})
        if not tested and loc > 3:
            f("untested", 2, rel(p), "no test imports this module", f"Write tests for `{rel(p)}`")
    pkg = root / "package.json"
    deps = []
    if pkg.exists():
        from app.factory import supply
        deps = [d for d in supply.scan(pkg.read_text(encoding="utf-8"), "package.json")["dependencies"]]
        for d in deps:
            if d["status"] in ("ghost", "typosquat"):
                f("dependency", 3, "package.json", f"`{d['name']}` — {d['detail']}", f"Remove `{d['name']}`" + (f" (did you mean `{d['did_you_mean']}`?)" if d.get("did_you_mean") else ""))
        has_deps = bool(json.loads(pkg.read_text(encoding="utf-8")).get("dependencies"))
        if has_deps and not any((root / n).exists() for n in ("package-lock.json", "yarn.lock", "pnpm-lock.yaml", "bun.lockb")):
            f("dependency", 2, "package.json", "no lockfile — installs are not reproducible", "Commit a lockfile (package-lock.json)")
    suite, mutation = {"ran": False}, {"sampled": 0, "killed": 0, "survivors": []}
    if tests and uses_node_test(root, tests):
        suite = run_node_tests(root)
        if suite.get("ran") and suite.get("failed"):
            f("tests", 3, "test/", f"{suite['failed']} test(s) fail on the current code", "Make the suite green before changing anything")
        elif suite.get("ran") and suite.get("passed"):
            rng = random.Random(f"{seed}:{root.name}:js")
            pool = []
            for o in organs:
                if not o["tested"] or o["language"] == "typescript":
                    continue
                text = (root / o["module"]).read_text(encoding="utf-8")
                for pat, rep in MUTATIONS:
                    pool += [(o["module"], text, m.start(), m.end(), rep) for m in re.finditer(pat, text)]
            rng.shuffle(pool)
            for mod, text, a, b, rep in pool[:mutants]:
                r = run_node_tests(root, {mod: text[:a] + rep + text[b:]})
                killed = bool(r.get("failed")) or bool(r.get("collection_error"))
                mutation["sampled"] += 1
                mutation["killed"] += killed
                if not killed:
                    mutation["survivors"].append(f"{mod}:{text[:a].count(chr(10)) + 1} {text[a:b]}→{rep}")
            if mutation["sampled"] >= 4 and mutation["killed"] / mutation["sampled"] < 0.7:
                f("weak-tests", 2, "test/", f"only {mutation['killed']}/{mutation['sampled']} planted bugs were caught", "Add assertions for the surviving mutants")
    elif tests:
        suite = {"ran": False, "reason": "tests need an npm install (not run offline); static checks only"}
    elif src:
        f("tests", 3, "test/", "no tests at all", "Add tests (node:test needs no install)")
    return {"organs": organs, "tests": len(tests), "files": len(js), "suite": suite, "mutation": mutation, "deps": deps}

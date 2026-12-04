"""N29 Doc Rings — find documentation that no longer matches the code (bad docs mislead people AND agents).

For README.md and docs/*.md every checkable claim is verified against the real system:
  * API endpoints (`GET /api/...`, `/api/...`)  → must exist in the FastAPI router (path params normalised)
  * file paths in backticks or links            → must exist (tried from repo root, backend/, backend/app/, frontend/src/)
  * `python -m app.cli <cmd> --flag`            → subcommand and flags must exist (argparse read with AST, not executed)
  * ```python blocks                             → must parse; blocks with `>>>` examples are EXECUTED with doctest in the
                                                   sandbox (a copy of backend/app, stripped env, rlimits, timeout)
Freshness = verified claims / checkable claims. Rings = the doc's git revisions (oldest at the centre); the outer ring
shows the current state — cracked when claims are broken.
"""
from __future__ import annotations

import ast
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
BASES = [ROOT, ROOT / "backend", ROOT / "backend" / "app", ROOT / "frontend" / "src", ROOT / "frontend"]
FUTURE = re.compile(r"\b(planned|deferred|future|todo|roadmap|backlog|idea|proposal|would|could|will)\b", re.I)
# A spec/brief describes planned work from top to bottom: its unresolved claims are "planned", not stale docs.
SPEC_MARKER = "<!-- doc-rings: spec -->"


def _route_paths() -> list[str]:
    """Every API path the app serves: the main router plus Judge, Story and Business (incl. the public v1 API)."""
    from app.api.routes import router
    routers = [router]
    for mod, names in (("app.api.judge", ["router"]), ("app.story.api", ["router"]), ("app.business.api", ["router", "v1"])):
        try:
            m = __import__(mod, fromlist=names)
            routers += [getattr(m, n) for n in names if hasattr(m, n)]
        except Exception:  # noqa: BLE001 - a broken optional router must not break the doc check
            pass
    return sorted({p for r in routers for p in (getattr(x, "path", "") for x in r.routes) if p})


def _routes() -> list[re.Pattern]:
    pats = []
    for p in _route_paths():
        pats.append(re.compile("^" + re.sub(r"\\{[^}]+\\}", r"[^/]+", re.escape(p)) + "$"))
        parts = p.rstrip("/").split("/")   # a namespace reference like `/api/biz` or `/api/biz/v1/` is valid if routes live under it
        for k in range(3, len(parts)):
            pats.append(re.compile("^" + re.escape("/".join(parts[:k])) + "/?$"))
    return pats


def _cli() -> dict[str, set[str]]:
    src = (ROOT / "backend" / "app" / "cli.py").read_text(encoding="utf-8")
    tree = ast.parse(src)
    var_cmd, cmds = {}, {}
    for n in ast.walk(tree):
        if isinstance(n, ast.Assign) and isinstance(n.value, ast.Call) and getattr(n.value.func, "attr", "") == "add_parser":
            name = n.value.args[0].value
            var_cmd[n.targets[0].id] = name
            cmds[name] = set()
    for n in ast.walk(tree):
        if isinstance(n, ast.Call) and getattr(n.func, "attr", "") == "add_argument" and isinstance(n.func.value, ast.Name):
            cmd = var_cmd.get(n.func.value.id)
            if cmd:
                cmds[cmd] |= {a.value for a in n.args if isinstance(a, ast.Constant)}
    return cmds


def _path_exists(p: str) -> bool:
    p = p.split("#")[0].split(":")[0].strip().rstrip("/")
    if not p or "*" in p or "<" in p or "{" in p:
        return True
    return any((b / p).exists() for b in BASES)


def _rel(path: Path) -> str:
    try:
        return path.relative_to(ROOT).as_posix()
    except ValueError:
        return str(path)


def _revisions(path: Path) -> list[int]:
    if not str(path).startswith(str(ROOT)):
        return []
    try:
        out = subprocess.run(["git", "log", "--follow", "--format=%at", "--", path.relative_to(ROOT).as_posix()], cwd=ROOT,
                             capture_output=True, text=True, timeout=20, encoding="utf-8", errors="replace").stdout.split()
        return sorted(int(x) for x in out)
    except (subprocess.SubprocessError, ValueError):
        return []


def scan_doc(path: Path, routes: list[re.Pattern], cli: dict[str, set[str]]) -> dict:
    text = path.read_text(errors="ignore", encoding="utf-8")
    claims = []
    lines = text.splitlines()

    spec = SPEC_MARKER in text

    def add(kind, ref, ok, ln, note=""):
        ctx = lines[ln - 1] if 0 < ln <= len(lines) else ""
        claims.append({"kind": kind, "ref": ref, "ok": ok, "line": ln, "note": note, "future": (spec or bool(FUTURE.search(ctx))) and not ok})
    for i, line in enumerate(lines, 1):
        for m in re.finditer(r"(?:(GET|POST|PUT|DELETE|PATCH)\s+)?`?(?<![\w./])(/api/[A-Za-z0-9_\-/{}.]+)", line):
            ep = m.group(2).rstrip(".,)`}").split("?")[0]
            add("endpoint", f"{m.group(1) or ''} {ep}".strip(), any(r.match(ep) for r in routes), i)
        for m in re.finditer(r"`((?:backend|frontend|docs|app|factory|intel|os|seed_codebases)/[A-Za-z0-9_\-./]+\.(?:py|ts|tsx|js|mjs|md|json|ya?ml|txt|pdf|html|css|toml|ini|cfg|sh))`", line):
            add("path", m.group(1), _path_exists(m.group(1)), i)
        for m in re.finditer(r"\]\(((?!https?:|#|mailto:)[^)]+)\)", line):
            target = (path.parent / m.group(1).split("#")[0]).resolve()
            add("link", m.group(1), target.exists() or _path_exists(m.group(1)), i)
        for m in re.finditer(r"python -m app\.cli\s+([a-z\-]+)((?:\s+--?[a-z\-]+(?:\s+[^\s`-][^\s`]*)?)*)", line):
            cmd, rest = m.group(1), m.group(2)
            flags = re.findall(r"(?:^|\s)(--?[a-z][a-z\-]*)", rest)
            ok = cmd in cli and all(f in cli[cmd] for f in flags)
            add("cli", m.group(0).strip(), ok, i, "" if ok else (f"unknown command `{cmd}`" if cmd not in cli else f"unknown flag(s) {[f for f in flags if f not in cli[cmd]]}"))
    for m in re.finditer(r"```(?:python|pycon)\n(.*?)```", text, re.S):
        ln = text[: m.start()].count("\n") + 1
        code = m.group(1)
        if ">>>" in code:
            r = run_doctest(code, ROOT / "backend" / "app", subdir="app")
            add("doctest", f"example at line {ln}", r["ok"], ln, r["note"])
        else:
            try:
                ast.parse(code)
                add("code", f"python block at line {ln}", True, ln)
            except SyntaxError as e:
                add("code", f"python block at line {ln}", False, ln, f"SyntaxError: {e.msg}")
    checked = [c for c in claims if c["ok"] is not None]
    broken = [c for c in checked if not c["ok"] and not c["future"]]
    planned = [c for c in checked if not c["ok"] and c["future"]]
    fresh = round((len(checked) - len(broken) - len(planned)) / len(checked), 3) if checked else None
    revs = _revisions(path)
    return {"doc": _rel(path), "claims": claims, "checked": len(checked), "broken": len(broken), "planned": len(planned),
            "freshness": fresh, "revisions": revs, "lines": len(lines)}


def scan() -> dict:
    routes, cli = _routes(), _cli()
    docs = [ROOT / "README.md", *sorted((ROOT / "docs").glob("*.md")), *sorted((ROOT / "docs").glob("*/*.md"))]
    out = [scan_doc(p, routes, cli) for p in docs if p.exists()]
    out.sort(key=lambda d: (d["freshness"] if d["freshness"] is not None else 2, d["doc"]))
    total = sum(d["checked"] for d in out)
    broken = sum(d["broken"] for d in out)
    return {"docs": out, "checked": total, "broken": broken, "freshness": round(1 - broken / total, 3) if total else None,
            "routes": len(routes), "cli_commands": sorted(cli)}


DOCTEST_PROBE = r'''
import doctest, io, json, os, sys, contextlib
sys.path.insert(0, os.getcwd())
src = open("_tf_doc.txt").read()
test = doctest.DocTestParser().get_doctest(src, {}, "doc", "doc", 0)
out = io.StringIO()
runner = doctest.DocTestRunner(optionflags=doctest.ELLIPSIS | doctest.NORMALIZE_WHITESPACE)
with contextlib.redirect_stdout(out):
    runner.run(test, out=out.write)
fails = [blk for blk in out.getvalue().split("*" * 70) if "Failed example" in blk]
print(json.dumps({"attempted": len(test.examples), "failed": len(fails), "report": "".join(fails)[-1200:]}))
'''


def run_doctest(code: str, root: Path, subdir: str | None = None, timeout: int = 60) -> dict:
    """Execute `>>>` examples in the sandbox; ok = every example's output matches."""
    from app.factory.sandbox import run_python_at
    r = run_python_at(root, {"_tf_doc.txt": code}, DOCTEST_PROBE, timeout, label="doctest", subdir=subdir)
    if not r.get("ok"):
        return {"ok": False, "attempted": 0, "failed": 0, "note": "examples crashed: " + (r.get("error") or "")[-160:]}
    ok = r["failed"] == 0 and r["attempted"] > 0
    first = ""
    if r["failed"]:
        m = re.search(r"Failed example:\s*\n\s*(.+?)\n.*?Expected:\s*\n\s*(.+?)\n\s*Got:\s*\n\s*(.+?)\n", r["report"], re.S)
        first = f" — `{m.group(1).strip()}` expected {m.group(2).strip()} but got {m.group(3).strip()}" if m else ""
    return {"ok": ok, "attempted": r["attempted"], "failed": r["failed"],
            "note": f"ran {r['attempted']} example(s) in the sandbox, {r['failed']} failed{first}"}

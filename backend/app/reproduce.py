"""Reproduce everything — one command re-runs the claims the README and docs make and writes a report.

    python -m app.cli reproduce            # full (~10 min): seed-42 batch regenerated and compared to the published hash
    python -m app.cli reproduce --quick    # ~2 min: small batch generated twice, sampled oracle/null runs
    ./reproduce.sh [--quick] [--track1]    # same, plus backend tests, frontend build and (optionally) Track 1 repeat

Each step records ok / failed / skipped, its duration and the numbers it measured. Nothing is written into the task
store or the run ledger. Report: docs/reproduce-report.md and backend/data/reproduce.json. Exit code 1 if any step fails.
"""
from __future__ import annotations

import json
import platform
import shutil
import subprocess
import sys
import time
from pathlib import Path

from app.config import BACKEND_DIR, DATA_DIR

ROOT = BACKEND_DIR.parent
REPORT_MD = ROOT / "docs" / "reproduce-report.md"
REPORT_JSON = DATA_DIR / "reproduce.json"


def _step(name: str, fn, log) -> dict:
    log(f"▶ {name}")
    t0 = time.perf_counter()
    try:
        out = fn() or {}
        status = out.pop("_status", "ok")
    except Exception as e:  # noqa: BLE001
        out, status = {"error": f"{type(e).__name__}: {str(e)[:300]}"}, "failed"
    r = {"name": name, "status": status, "seconds": round(time.perf_counter() - t0, 1), **out}
    log(f"  {'✓' if status == 'ok' else '·' if status == 'skipped' else '✕'} {status} ({r['seconds']} s) {json.dumps({k: v for k, v in out.items() if k != 'detail'})[:220]}")
    return r


def _git() -> str:
    try:
        return subprocess.run(["git", "rev-parse", "HEAD"], cwd=ROOT, capture_output=True, text=True, timeout=10, encoding="utf-8", errors="replace").stdout.strip()
    except (OSError, subprocess.SubprocessError):
        return "unknown"


# ---------------------------------------------------------------- steps
def repeatability(quick: bool) -> dict:
    from app.factory import store
    from app.factory.pipeline import generate
    man = store.manifest()
    depts = man.get("departments") or None   # exactly the departments the published batch used (imported repos excluded)
    if quick:
        h1 = generate(42, 14, departments=depts, log=lambda _: None)["manifest"]["batch_hash"]
        h2 = generate(42, 14, departments=depts, log=lambda _: None)["manifest"]["batch_hash"]
        return {"run1": h1[:16], "run2": h2[:16], "identical": h1 == h2, "_status": "ok" if h1 == h2 else "failed"}
    h = generate(man.get("seed", 42), man.get("limit", 84), departments=depts, log=lambda _: None)["manifest"]["batch_hash"]
    same = h == man.get("batch_hash")
    return {"published": str(man.get("batch_hash"))[:16], "regenerated": h[:16], "identical": same, "_status": "ok" if same else "failed"}


def oracle_null(quick: bool) -> dict:
    from concurrent.futures import ThreadPoolExecutor

    from app.factory import store
    from app.factory.repos import restore
    from app.factory.solvers import evaluate
    restore()   # tasks from imported repos (e.g. demo-repo) need their department registered, as at server start.
    # Done here, after repeatability: the RAG index behind requirements' "related" field covers every registered
    # department, so loading imported repos first would change the seed-42 content hashes.
    tasks = sorted((t for t in store.load_all() if (t.get("validation") or {}).get("status") == "validated"), key=lambda t: t["id"])
    if quick:
        tasks = tasks[:: max(1, len(tasks) // 20)][:20]
    with ThreadPoolExecutor(8) as ex:
        o = list(ex.map(lambda t: evaluate(t, "oracle"), tasks))
        n = list(ex.map(lambda t: evaluate(t, "null"), tasks))
    so, sn = sum(r["solved"] for r in o), sum(r["solved"] for r in n)
    ok = so == len(tasks) and sn == 0
    return {"tasks": len(tasks), "oracle_solved": so, "null_solved": sn, "_status": "ok" if ok else "failed",
            "detail": [r["task_id"] for r in o if not r["solved"]][:10] + [r["task_id"] for r in n if r["solved"]][:10]}


def features() -> dict:
    from app import flywheel, vault
    from app.factory import docrot, narrate, store, trustcourt
    checks = {}
    # Trust Court verdicts on the three sample PRs
    expect = {"pr-shipping": "REJECT", "pr-refactor": "APPROVE"}
    for s in trustcourt.samples():
        if s["id"] in expect:
            v = trustcourt.evaluate(s["department"], s["module"], s["new_source"], max_mutants=6)["verdict"]
            checks[f"trust {s['id']}"] = (v == expect[s["id"]], v)
    # Podcast determinism
    tid = sorted(t["id"] for t in store.load_all())[0]
    checks["podcast deterministic"] = (narrate.task_script(tid)["script_hash"] == narrate.task_script(tid)["script_hash"], tid)
    # Vault: seal, try to leave, reopen (unless forced by env)
    was = vault.enabled()
    if not was:
        vault.set_enabled(True)
    try:
        st = vault.selftest()
        checks["vault blocks egress"] = (bool(st.get("ok")), f"{sum(c['blocked'] for c in st.get('checks', []))}/{len(st.get('checks', []))} blocked")
    finally:
        if not was:
            vault.set_enabled(False)
    exp = vault.export()
    checks["vault export signature"] = (vault.verify_export(exp)["valid"], f"{exp['body']['aggregate']['tasks']} tasks")
    d = docrot.scan()
    checks["docs fresh"] = (d["freshness"] is not None and d["freshness"] >= 0.9, f"{d['checked']} claims, {d['broken']} broken")
    fw = {s["id"]: s["value"] for s in flywheel.counts()["stages"]}
    checks["flywheel counts"] = (fw["factory"] > 0, fw)
    bad = [k for k, (ok, _) in checks.items() if not ok]
    return {"checks": {k: {"ok": ok, "value": val} for k, (ok, val) in checks.items()}, "_status": "failed" if bad else "ok", "failed": bad}


def _run(cmd: list[str], cwd: Path, timeout: int) -> tuple[int, str]:
    p = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, timeout=timeout,
                       env={**__import__("os").environ, "TASKFORGE_OFFLINE": "1"}, encoding="utf-8", errors="replace")
    return p.returncode, (p.stdout + p.stderr)[-1500:]


def backend_tests() -> dict:
    code, tail = _run([sys.executable, "-m", "pytest", "-p", "no:warnings", "-p", "no:cacheprovider"], BACKEND_DIR, 1800)   # not -qq, so the summary line prints
    summary = next((ln for ln in reversed(tail.splitlines()) if "passed" in ln or "failed" in ln or "error" in ln), tail.splitlines()[-1] if tail else "")
    return {"summary": summary.strip("= "), "_status": "ok" if code == 0 else "failed"}


def frontend_build() -> dict:
    if not shutil.which("npm") or not (ROOT / "frontend" / "node_modules").exists():
        return {"reason": "npm or frontend/node_modules missing (run npm install in frontend/)", "_status": "skipped"}
    code, tail = _run(["npm", "run", "build"], ROOT / "frontend", 900)
    return {"summary": "built" if code == 0 else tail.splitlines()[-1] if tail else "failed", "_status": "ok" if code == 0 else "failed"}


def frontend_tests() -> dict:
    if not shutil.which("npx") or not (ROOT / "frontend" / "node_modules").exists():
        return {"reason": "npx or frontend/node_modules missing (run npm install in frontend/)", "_status": "skipped"}
    code, tail = _run(["npx", "vitest", "run"], ROOT / "frontend", 600)
    summary = next((ln.strip() for ln in reversed(tail.splitlines()) if "Tests" in ln), tail.splitlines()[-1] if tail else "")
    return {"summary": summary, "_status": "ok" if code == 0 else "failed"}


def track1_repeat() -> dict:
    code, tail = _run([sys.executable, "-m", "taskfactory", "repeat"], ROOT, 3600)
    return {"summary": (tail.strip().splitlines() or [""])[-1][:200], "_status": "ok" if code == 0 else "failed"}


# ---------------------------------------------------------------- runner
def run(quick: bool = False, tests: bool = True, frontend: bool = True, track1: bool = False, log=print) -> dict:
    t0 = time.time()
    steps = []
    if tests:
        steps.append(_step("backend tests (pytest)", backend_tests, log))
    steps.append(_step("repeatability (seed 42)", lambda: repeatability(quick), log))
    steps.append(_step("oracle 100% / null 0%", lambda: oracle_null(quick), log))
    steps.append(_step("feature checks", features, log))
    if frontend:
        steps.append(_step("frontend build (tsc + vite)", frontend_build, log))
        steps.append(_step("frontend tests (vitest: app registry coverage)", frontend_tests, log))
    if track1:
        steps.append(_step("Track 1 repeatability (python -m taskfactory repeat)", track1_repeat, log))
    ok = all(s["status"] != "failed" for s in steps)
    rep = {"ok": ok, "mode": "quick" if quick else "full", "commit": _git(), "platform": f"{platform.system()} {platform.machine()} · Python {platform.python_version()}",
           "started": t0, "seconds": round(time.time() - t0, 1), "steps": steps}
    REPORT_JSON.write_text(json.dumps(rep, indent=2, default=str), encoding="utf-8", newline="\n")
    REPORT_MD.write_text(markdown(rep), encoding="utf-8", newline="\n")
    where = REPORT_MD.relative_to(ROOT) if REPORT_MD.is_relative_to(ROOT) else REPORT_MD
    log(f"{'✓ everything reproduced' if ok else '✕ some steps failed'} — {where}")
    return rep


def markdown(rep: dict) -> str:
    icon = {"ok": "✅", "failed": "❌", "skipped": "⏭"}
    out = ["# Reproduce report", "",
           f"Generated by `python -m app.cli reproduce{' --quick' if rep['mode'] == 'quick' else ''}` · commit `{rep['commit'][:12]}` · {rep['platform']} · "
           f"{time.strftime('%Y-%m-%d %H:%M', time.localtime(rep['started']))} · {rep['seconds']} s", "",
           f"**Result: {'everything reproduced' if rep['ok'] else 'some steps failed'}**", "", "| Step | Result | Time | Measured |", "|---|---|---|---|"]
    for s in rep["steps"]:
        measured = {k: v for k, v in s.items() if k not in ("name", "status", "seconds", "detail", "checks")}
        out.append(f"| {s['name']} | {icon[s['status']]} {s['status']} | {s['seconds']} s | {json.dumps(measured, ensure_ascii=False, default=str)[:180].replace('|', '/')} |")
    feat = next((s for s in rep["steps"] if s.get("checks")), None)
    if feat:
        out += ["", "## Feature checks", "", "| Check | Result | Value |", "|---|---|---|"]
        for k, v in feat["checks"].items():
            out.append(f"| {k} | {'✅' if v['ok'] else '❌'} | {json.dumps(v['value'], ensure_ascii=False, default=str)[:160].replace('|', '/')} |")
    return "\n".join(out) + "\n"

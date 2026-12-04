"""N05 Requirement Web — is every acceptance criterion actually tested?

1. Split a task's acceptance criteria into atoms (one claim each).
2. Run every validating test of the reference solution under coverage.py in the sandbox → the exact code lines each
   test executes (real, per-test coverage).
3. Link atoms ↔ tests by semantic similarity (bge-small embeddings, TF-IDF fallback) of the criterion text vs the test's
   name, docstring and body. A test supports the atom it matches best; an atom's code lines are the union of the lines
   its tests execute.
Output: covered / weakly covered / uncovered atoms, and orphan tests that map to no requirement.
Honest limit: the atom↔test link is a similarity judgement; coverage lines are measured.
"""
from __future__ import annotations

import ast
import json
import re

import numpy as np

from app.config import DEPARTMENTS
from app.factory import store
from app.factory.sandbox import run_python
from app.factory.scanner import codebase_files

STRONG, WEAK, MARGIN = 0.72, 0.66, 0.04   # bge-small cosine; unrelated pairs sit around 0.5–0.6 (TF-IDF fallback is rescaled)
LITERAL_BOOST = 0.08                       # per distinctive literal (code, number) from the criterion found in the test body

COV_PROBE = r'''
import json, os, sys, io, contextlib
sys.path.insert(0, os.getcwd())
import coverage, pytest
cfg = json.load(open("_tf_cov.json"))
root = os.path.realpath(os.getcwd())
P = lambda f: os.path.normcase(os.path.realpath(os.path.join(root, f)))   # one spelling of each path on every OS
out = {}
for nid in cfg["tests"]:
    cov = coverage.Coverage(data_file=None, include=[P(f) for f in cfg["files"]])
    buf = io.StringIO()
    cov.start()
    with contextlib.redirect_stdout(buf), contextlib.redirect_stderr(buf):
        rc = pytest.main(["-q", "-p", "no:cacheprovider", "--no-header", "-x", nid])
    cov.stop()
    d = cov.get_data()
    out[nid] = {"rc": int(rc), "lines": {f: sorted(next((d.lines(m) for m in d.measured_files() if os.path.normcase(os.path.realpath(m)) == P(f)), None) or []) for f in cfg["files"]}}
print(json.dumps({"cov": out}))
'''


def atoms(criteria: list[str]) -> list[str]:
    out = []
    for c in criteria:
        plain = re.sub(r"\*\*|`", "", c).strip()
        parts = [p.strip() for p in re.split(r";\s+", plain) if p.strip()]
        out.extend(parts)
    return out


def _test_text(files: dict[str, str], nodeid: str) -> tuple[str, str]:
    path, _, name = nodeid.partition("::")
    src = files.get(path, "")
    try:
        for node in ast.walk(ast.parse(src)):
            if isinstance(node, ast.FunctionDef) and node.name == name:
                body = ast.get_source_segment(src, node) or ""
                return f"{name.replace('test_', '').replace('_', ' ')}. {ast.get_docstring(node) or ''} {body}", body
    except SyntaxError:
        pass
    return name.replace("_", " "), ""


def _similarity(a: list[str], b: list[str]) -> tuple[np.ndarray, str]:
    from app.ml.models import embed
    va, vb = embed(a), embed(b)
    if va is not None and vb is not None:
        return va @ vb.T, "bge-small-en-v1.5"
    from sklearn.feature_extraction.text import TfidfVectorizer
    vec = TfidfVectorizer(token_pattern=r"[A-Za-z_][A-Za-z0-9_]+", sublinear_tf=True).fit(a + b)
    m = (vec.transform(a) @ vec.transform(b).T).toarray()
    return 0.45 + 0.5 * m, "tfidf-fallback"   # rescale so the same thresholds apply roughly


def _body_lines(src: str) -> set[int]:
    """Lines inside function bodies (import-time lines like `def` are executed by every test, so they carry no signal)."""
    keep: set[int] = set()
    try:
        for node in ast.walk(ast.parse(src)):
            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)) and node.body:
                keep.update(range(node.body[0].lineno, (node.end_lineno or node.lineno) + 1))
    except SyntaxError:
        pass
    return keep


def trace(task_id: str) -> dict:
    tasks = {t["id"]: t for t in store.load_all()}
    if task_id not in tasks:
        raise KeyError(task_id)
    t = tasks[task_id]
    if t["department"] not in DEPARTMENTS:
        raise ValueError("task's codebase is not available here")
    crit = t["requirements"].get("acceptance_criteria") or []
    ats = atoms(crit)
    if not ats:
        raise ValueError("task has no acceptance criteria")
    overlay = {k: v for k, v in {**t["starter_files"], **t["solution_files"]}.items() if v is not None}
    files = {**codebase_files(t["department"]), **overlay}
    tests = list(dict.fromkeys(t["tests"]["fail_to_pass"]))[:20]
    targets = [f for f in t["target_files"] if files.get(f) is not None]
    res = run_python(t["department"], {**overlay, "_tf_cov.json": json.dumps({"tests": tests, "files": targets})}, COV_PROBE, timeout=120)
    if not res.get("ok"):
        raise ValueError(res.get("error", "coverage probe failed"))
    cov = res["cov"]
    body = {f: _body_lines(files[f]) for f in targets}
    texts, bodies = zip(*[_test_text(files, n) for n in tests])
    sim, model = _similarity(ats, list(texts))
    for i, a in enumerate(ats):                         # literal evidence: CM25, 800, 0.5% … quoted in the test itself
        lits = {x for x in re.findall(r"\b[A-Z][A-Z0-9]{2,}\b|\b\d+(?:\.\d+)?\b", a) if x not in {"ValueError"}}
        for jj, b in enumerate(bodies):
            hits = sum(1 for x in lits if re.search(rf"\b{re.escape(x)}\b", b))
            sim[i, jj] += min(2, hits) * LITERAL_BOOST
    tests_lines = {nid: {f: [ln for ln in cov.get(nid, {}).get("lines", {}).get(f, []) if ln in body[f]] for f in targets} for nid in tests}
    links = []
    for i in range(len(ats)):                           # a test supports every atom it is (nearly) the best match for
        row_max = float(sim[i].max()) if len(tests) else 0.0
        for jj, nid in enumerate(tests):
            sv = float(sim[i, jj])
            if sv >= WEAK and sv >= row_max - MARGIN:
                links.append({"test": nid, "atom": i, "similarity": round(sv, 3), "passed": cov.get(nid, {}).get("rc") == 0,
                              "lines": tests_lines[nid], "source": bodies[jj][:600]})
    linked = {ln["test"] for ln in links}
    orphans = [{"test": nid, "atom": None, "similarity": round(float(sim[:, jj].max()), 3), "passed": cov.get(nid, {}).get("rc") == 0,
                "lines": tests_lines[nid], "source": bodies[jj][:600]} for jj, nid in enumerate(tests) if nid not in linked]
    out_atoms = []
    for i, a in enumerate(ats):
        mine = [ln for ln in links if ln["atom"] == i]
        best = float(sim[i].max()) if len(tests) else 0.0
        status = "covered" if best >= STRONG and mine else "weak" if mine else "uncovered"
        lines = {f: sorted({x for ln in mine for x in ln["lines"][f]}) for f in targets}
        out_atoms.append({"id": i, "text": a, "status": status, "best_similarity": round(best, 3), "tests": [ln["test"] for ln in mine], "lines": lines})
    code = {f: files[f].splitlines() for f in targets}
    executed = {f: sorted({x for ln in links + orphans for x in ln["lines"][f]}) for f in targets}
    return {"task_id": task_id, "title": t["title"], "model": model, "thresholds": {"strong": STRONG, "weak": WEAK, "margin": MARGIN, "literal_boost": LITERAL_BOOST}, "atoms": out_atoms,
            "links": links, "orphans": orphans, "code": code, "executed": executed,
            "summary": {"atoms": len(out_atoms), "covered": sum(a["status"] == "covered" for a in out_atoms),
                        "weak": sum(a["status"] == "weak" for a in out_atoms), "uncovered": sum(a["status"] == "uncovered" for a in out_atoms),
                        "tests": len(tests), "orphan_tests": len(orphans)}}


def candidates(limit: int = 30) -> list[dict]:
    out = []
    for t in store.load_all():
        if t["department"] in DEPARTMENTS and len(t["requirements"].get("acceptance_criteria") or []) >= 3 and t["tests"]["fail_to_pass"]:
            out.append({"id": t["id"], "title": t["title"], "line": t["line"], "criteria": len(t["requirements"]["acceptance_criteria"]),
                        "tests": len(t["tests"]["fail_to_pass"])})
    out.sort(key=lambda x: (x["line"] != "blueprint", -x["tests"], x["id"]))
    return out[:limit]

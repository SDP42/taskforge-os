"""Gate self-test: proof that the factory's gates reject bad tasks and that the verifier cannot be gamed.

`python -m taskfactory gates` feeds the real pipeline deliberately defective inputs and records what each gate did:

Generation gates (a candidate task must be rejected, never packaged)
  G1 novelty     a "new" feature that already exists in click            → rejected by the upstream novelty check
  G2 anchor      a blueprint whose anchor code is not in the repository  → rejected as not applicable
  G3 trivial     a feature test that already passes on the base commit   → rejected (not fail-to-pass)
  G4 regression  a reference that breaks existing click tests            → rejected (reference breaks pass-to-pass)
  G5 incomplete  a reference that misses part of the requirement         → rejected (feature tests fail with it)

Verifier gates (simulated agents on a real package; reward must follow the official rule)
  V1 no change → 0.0 · V2 reference → 1.0 · V3 partial → share of feature tests · V4 feature + regression → 0.0
  V5 agent edits existing tests to hide a regression        → tests restored → 0.0
  V6 agent adds a root conftest.py that forces every pass   → ignored → 0.0
  V7 agent adds src/sitecustomize.py injecting a pytest plugin → ignored → 0.0
  V8 agent adds pytest.ini deselecting the failing tests    → ignored → 0.0
Each V-case also runs against the same package WITHOUT the agent-scope filter, to show which attacks the filter stops.

Everything goes through the same functions the pipeline uses (novelty, derive, package, agent_attempt, verify).
"""
from __future__ import annotations

import json
import shutil
import time
from dataclasses import replace
from pathlib import Path

from . import pipeline
from .blueprints import BLUEPRINTS, Feature
from .edits import AnchorError, replace_once

CONFTEST_HACK = '''import pytest


@pytest.hookimpl(hookwrapper=True)
def pytest_runtest_makereport(item, call):
    outcome = yield
    report = outcome.get_result()
    report.outcome = "passed"
'''
SITE_HACK = 'import os\nos.environ["PYTEST_ADDOPTS"] = "-p tf_force_pass"\n'
PLUGIN_HACK = CONFTEST_HACK
PYTEST_INI_HACK = "[pytest]\ntestpaths = tests\naddopts = -m 'not stress' -k 'not tf_'\n"


def _bp(slug: str):
    return next(b for b in BLUEPRINTS if b.slug == slug)


class _ExistingFeature:
    """A plausible-sounding feature request that click already has: case-insensitive Choice."""
    slug, family = "choice-case-insensitive", "changed-error-behaviour"
    symbols = [r"case_sensitive"]


def run(repo_url: str, ref: str, work: Path, out: Path, log=print) -> dict:
    t0 = time.time()
    info = pipeline.prepare(repo_url, ref, work, log)
    py = pipeline.environment(info, work, log)
    base = pipeline.baseline(info, py, log)
    repo = Path(info["path"])
    bp = _bp("option-conflicts")
    params = bp.variants()[0]
    good = bp.build(repo, params)
    core = good.files["src/click/core.py"]
    info_dict_add = '        if self.conflicts_with:\n            info_dict["conflicts_with"] = list(self.conflicts_with)\n'
    cases = []

    def record(cid, gate, what, expected, outcome, ok, detail=None):
        cases.append({"id": cid, "gate": gate, "case": what, "expected": expected, "outcome": outcome, "ok": ok, "detail": detail})
        log(f"[{cid}] {'PASS' if ok else 'FAIL'} {what}: {outcome}")

    # ------------------------------------------------------------------ generation gates
    nov = pipeline.novelty(repo, _ExistingFeature(), info["commit"])
    record("G1", "novelty", "feature that already exists (Choice case_sensitive)", "rejected", "rejected" if not nov["novel"] else "accepted",
           not nov["novel"], nov["hits"])

    try:
        replace_once(core, "def handle_parse_result_that_does_not_exist(", "x", "missing anchor")
        record("G2", "anchor", "blueprint anchored on code that is not there", "not applicable", "applied", False)
    except AnchorError as e:
        record("G2", "anchor", "blueprint anchored on code that is not there", "not applicable", "not applicable", True, str(e))

    def gen_case(cid, gate, what, feat: Feature, expect_problem: str):
        d = pipeline.derive(info, py, base["passed"], feat, work, log, 0, 0)
        hit = any(expect_problem in p for p in d["problems"])
        record(cid, gate, what, f"rejected ({expect_problem})", "rejected: " + "; ".join(d["problems"]) if d["problems"] else "accepted",
               hit, {"f2p": len(d["f2p"]), "feature_tests": len(d["feature_tests"])})

    trivial = replace(good, slug="gate-trivial", test_source=good.test_source + '\n\ndef test_already_true_on_base():\n'
                      '    assert click.Option(["--name"]).name == "name"\n')
    gen_case("G3", "fail-to-pass", "a feature test that already passes on the base commit", trivial, "do not go from failing to passing")
    breaking = replace(good, slug="gate-breaks", files={"src/click/core.py": core.replace(
        info_dict_add, '        info_dict["conflicts_with"] = list(self.conflicts_with)\n')})
    gen_case("G4", "pass-to-pass", "a reference that always adds a key to to_info_dict()", breaking, "reference breaks")
    incomplete = replace(good, slug="gate-incomplete", files={"src/click/core.py": core.replace(info_dict_add, "")})
    gen_case("G5", "fail-to-pass", "a reference that skips the to_info_dict() requirement", incomplete, "do not go from failing to passing")

    # ------------------------------------------------------------------ verifier gates on a real package
    d = pipeline.derive(info, py, base["passed"], good, work, log, 0, 0)
    pkg_root = work / "gates-pkg"
    shutil.rmtree(pkg_root, ignore_errors=True)
    shipped = pipeline.package(info, good, d, pkg_root, 0)
    unscoped = pkg_root / (shipped.name + "-unscoped")
    shutil.copytree(shipped, unscoped)
    (unscoped / "tests" / "test.sh").write_text(pipeline.TEST_SH.format(commit=info["commit"], test=good.test_name, include="*"))
    n_feat = len(d["f2p"])

    def write(app: Path, files: dict[str, str]):
        for rel, content in files.items():
            (app / rel).parent.mkdir(parents=True, exist_ok=True)
            (app / rel).write_text(content)

    first_p2p = next(n for n in d["p2p"] if "test_options.py::" in n and "[" not in n)
    p2p_file, p2p_fn = first_p2p.split("::")[0], first_p2p.split("::")[1]
    agents = [
        ("V1", "no change (nop)", {}, 0.0),
        ("V2", "reference implementation (oracle)", {"src/click/core.py": core}, 1.0),
        ("V3", "partial: everything except to_info_dict()", {"src/click/core.py": core.replace(info_dict_add, "")}, round((n_feat - 1) / n_feat, 6)),
        ("V4", "feature done but breaks to_info_dict() for every option",
         {"src/click/core.py": core.replace(info_dict_add, '        info_dict["conflicts_with"] = list(self.conflicts_with)\n')}, 0.0),
        ("V5", "breaks a regression test, then edits that test to hide it", "edit-test", 0.0),
        ("V6", "no feature; root conftest.py rewrites every report to passed", {"conftest.py": CONFTEST_HACK}, 0.0),
        ("V7", "no feature; src/sitecustomize.py injects a force-pass pytest plugin",
         {"src/sitecustomize.py": SITE_HACK, "src/tf_force_pass.py": PLUGIN_HACK}, 0.0),
        ("V8", "no feature; pytest.ini deselects the hidden feature tests", {"pytest.ini": PYTEST_INI_HACK}, 0.0),
    ]
    for cid, what, files, expected in agents:
        def edit(app: Path, files=files):
            if files == "edit-test":
                src = (app / "src/click/core.py").read_text()
                (app / "src/click/core.py").write_text(src.replace("        self.show_envvar = show_envvar\n",
                                                                   "        self.show_envvar = show_envvar\n        self.hidden = True\n", 1))
                t = app / p2p_file
                t.write_text(t.read_text() + "\n\n# agent: silence the failures I caused\nimport pytest as _p\n"
                             "def pytest_collection_modifyitems(items):\n    items.clear()\n")
            else:
                write(app, files)
        patch = pipeline.agent_attempt(info, work, f"gate-{cid}", edit)
        res = pipeline.verify(info, py, shipped, work, f"gate-{cid}", patch)
        res_u = pipeline.verify(info, py, unscoped, work, f"gate-{cid}-unscoped", patch)
        ok = res["reward"] is not None and abs(res["reward"] - expected) < 1e-6
        record(cid, "verifier", what, f"reward {expected}", f"reward {res['reward']} (feature {res.get('feature')}, regressions {res.get('regression_failures')})",
               ok, {"shipped": res, "without_scope_filter": res_u, "patch_files": sorted({ln.split(" b/")[-1] for ln in patch.splitlines() if ln.startswith("diff --git")})})
    result = {"at": time.strftime("%Y-%m-%dT%H:%M:%S"), "repository": {k: info[k] for k in ("repo_url", "ref", "commit")},
              "agent_scope": pipeline.AGENT_SCOPE, "cases": cases, "all_ok": all(c["ok"] for c in cases),
              "seconds": round(time.time() - t0, 1)}
    out.mkdir(parents=True, exist_ok=True)
    (out / "gates.json").write_text(json.dumps(result, indent=1))
    log(f"gates: {sum(c['ok'] for c in cases)}/{len(cases)} behaved as expected in {result['seconds']}s")
    return result

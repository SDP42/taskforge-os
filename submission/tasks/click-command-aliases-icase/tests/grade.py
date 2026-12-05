"""Verifier for TaskForge Track 1 task packages — runs inside the Harbor task container (and, unchanged, in the
pipeline's local pre-flight check).

Runs the repository's own pytest suite once (existing tests + the task's hidden feature tests) and applies the
official reward rule:
    any regression (pass_to_pass) test not passing  → 0.0
    otherwise                                       → share of feature (fail_to_pass) tests that pass
Writes /logs/verifier/reward.txt (read by Harbor) and /logs/verifier/grading.json (evidence).
Paths can be overridden with TF_TESTS_DIR / TF_APP_DIR / TF_LOGS_DIR for the local pre-flight run.
"""
import json
import os
import sys
import time
from pathlib import Path

import pytest

TESTS = Path(os.environ.get("TF_TESTS_DIR", "/tests"))
APP = Path(os.environ.get("TF_APP_DIR", "/app"))
LOGS = Path(os.environ.get("TF_LOGS_DIR", "/logs/verifier"))


class Collector:
    def __init__(self):
        self.outcome = {}

    def pytest_runtest_logreport(self, report):
        nid = report.nodeid
        if report.failed:
            self.outcome[nid] = "failed"
        elif report.skipped:
            self.outcome.setdefault(nid, "skipped")
        elif report.when == "call" and report.passed:
            self.outcome.setdefault(nid, "passed")

    def pytest_collectreport(self, report):
        if report.failed:
            self.outcome[f"{report.nodeid or '<collection>'}::<collect>"] = "collection-error"


def main() -> float:
    f2p = json.loads((TESTS / "fail_to_pass.json").read_text())
    p2p = json.loads((TESTS / "pass_to_pass.json").read_text())
    LOGS.mkdir(parents=True, exist_ok=True)
    os.chdir(APP)
    started = time.time()
    collector = Collector()
    exit_code = pytest.main(["-q", "-p", "no:cacheprovider", "--continue-on-collection-errors", "tests"], plugins=[collector])
    passed = {n for n, o in collector.outcome.items() if o == "passed"}
    regressions = [n for n in p2p if n not in passed]
    features_passed = [n for n in f2p if n in passed]
    reward = 0.0 if regressions else (len(features_passed) / len(f2p) if f2p else 0.0)
    (LOGS / "reward.txt").write_text(f"{reward}\n")
    (LOGS / "grading.json").write_text(json.dumps({
        "reward": reward, "pytest_exit_code": int(exit_code), "seconds": round(time.time() - started, 2),
        "fail_to_pass": {"total": len(f2p), "passed": len(features_passed), "failing": [n for n in f2p if n not in passed]},
        "pass_to_pass": {"total": len(p2p), "passed": len(p2p) - len(regressions), "failing": regressions[:50]},
        "collection_errors": [n for n, o in collector.outcome.items() if o == "collection-error"],
    }, indent=2))
    print(f"[taskforge-grade] reward={reward} feature={len(features_passed)}/{len(f2p)} regression_failures={len(regressions)}/{len(p2p)}")
    return reward


if __name__ == "__main__":
    main()
    sys.exit(0)

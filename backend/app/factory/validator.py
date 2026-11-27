"""The Validation Gate — FAIL_TO_PASS / PASS_TO_PASS contract."""
from __future__ import annotations

from dataclasses import dataclass, field

from app.factory.sandbox import TestRun, run_tests


@dataclass
class GateResult:
    valid: bool
    reason: str
    fail_to_pass: list[str] = field(default_factory=list)
    pass_to_pass: list[str] = field(default_factory=list)
    starter: dict = field(default_factory=dict)
    oracle: dict = field(default_factory=dict)
    duration_ms: int = 0
    symptoms: dict[str, str] = field(default_factory=dict)

    def to_dict(self) -> dict:
        return self.__dict__.copy()


def gate(department: str, starter_files: dict[str, str | None], solution_files: dict[str, str | None]) -> GateResult:
    """starter must break ≥1 test; starter+solution must pass the full suite."""
    starter_run: TestRun = run_tests(department, starter_files)
    oracle_run: TestRun = run_tests(department, {**starter_files, **solution_files})
    duration = starter_run.duration_ms + oracle_run.duration_ms
    if not oracle_run.ok:
        return GateResult(False, "oracle-failed", starter=starter_run.to_dict(), oracle=oracle_run.to_dict(),
                          duration_ms=duration)
    starter_passed = set(starter_run.passed)
    f2p = sorted(set(oracle_run.passed) - starter_passed)
    p2p = sorted(set(oracle_run.passed) & starter_passed)
    if not f2p:
        return GateResult(False, "starter-not-broken", starter=starter_run.to_dict(), oracle=oracle_run.to_dict(),
                          duration_ms=duration)
    return GateResult(True, "validated", f2p, p2p, starter_run.to_dict(), oracle_run.to_dict(), duration,
                      {k: v for k, v in starter_run.messages.items() if k in f2p})

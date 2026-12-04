"""Isolated execution: copy a codebase, overlay files, run pytest, parse JUnit XML."""
from __future__ import annotations

import shutil
import subprocess
import sys
import tempfile
import time
import xml.etree.ElementTree as ET
from dataclasses import dataclass, field
from pathlib import Path

from app.config import DEPARTMENTS

try:
    import resource   # POSIX only
except ImportError:   # Windows: no rlimits; the subprocess timeouts still bound every run
    resource = None


@dataclass
class TestRun:
    passed: list[str] = field(default_factory=list)
    failed: list[str] = field(default_factory=list)
    errors: list[str] = field(default_factory=list)
    messages: dict[str, str] = field(default_factory=dict)
    duration_ms: int = 0
    collection_error: bool = False
    stdout_tail: str = ""

    @property
    def ok(self) -> bool:
        return not self.failed and not self.errors and not self.collection_error and bool(self.passed)

    def to_dict(self) -> dict:
        return {"passed": self.passed, "failed": self.failed, "errors": self.errors, "messages": self.messages,
                "duration_ms": self.duration_ms, "collection_error": self.collection_error}


def _node_id(case: ET.Element) -> str:
    classname = case.get("classname", "")
    parts = classname.split(".")
    path = "/".join(parts) + ".py" if parts and parts[0] else ""
    return f"{path}::{case.get('name')}"


def _limits() -> None:
    """Child-process limits: CPU seconds, max file size, no core dumps, bounded process count."""
    for lim, val in ((resource.RLIMIT_CPU, 60), (resource.RLIMIT_FSIZE, 20 * 1024 * 1024), (resource.RLIMIT_CORE, 0)):
        try:
            resource.setrlimit(lim, (val, val))
        except (ValueError, OSError):
            pass


if resource is None:   # preexec_fn is not supported on Windows, so pass None there
    _limits = None  # type: ignore[assignment]  # noqa: F811


def child_env(**extra: str) -> dict[str, str]:
    """The stripped environment every sandboxed child gets. On Windows the interpreter cannot start without SYSTEMROOT
    (and needs TEMP and the real PATH to find its DLLs); UTF-8 mode makes children read and print text the same way on
    every host."""
    import os
    env = {"PYTHONDONTWRITEBYTECODE": "1", "PYTHONUTF8": "1", "PYTHONIOENCODING": "utf-8", "PATH": "/usr/bin:/bin"}
    if os.name == "nt":
        env["PATH"] = os.pathsep.join(p for p in (os.path.dirname(sys.executable), os.environ.get("SYSTEMROOT", r"C:\Windows") + r"\System32") if p)
        for k in ("SYSTEMROOT", "SYSTEMDRIVE", "TEMP", "TMP", "WINDIR", "COMSPEC", "PATHEXT"):
            if k in os.environ:
                env[k] = os.environ[k]
    env.update(extra)
    return env


def run_tests(department: str, overlay: dict[str, str | None] | None = None, timeout: int = 60) -> TestRun:
    """Run the department test-suite with `overlay` files written over (None deletes a file)."""
    return run_tests_at(DEPARTMENTS[department].root, overlay, timeout, label=department)


def run_tests_at(root: Path, overlay: dict[str, str | None] | None = None, timeout: int = 60, label: str = "dir") -> TestRun:
    """Same sandbox (tempdir copy, stripped env, rlimits, timeout) for any folder — used by the Autopsy."""
    with tempfile.TemporaryDirectory(prefix=f"tf-{label}-") as tmp:
        work = Path(tmp) / "work"
        shutil.copytree(root, work, ignore=shutil.ignore_patterns("__pycache__", ".pytest_cache", ".git", ".venv", "venv", "node_modules"))
        for rel, content in (overlay or {}).items():
            target = work / rel
            if content is None:
                target.unlink(missing_ok=True)
                continue
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(content, encoding="utf-8", newline="\n")
        report = Path(tmp) / "report.xml"
        start = time.perf_counter()
        from app import vault   # N31: in Private Vault mode the child gets the no-egress guard as a pytest plugin
        proc = subprocess.run(
            [sys.executable, "-m", "pytest", "-q", "-p", "no:cacheprovider", *vault.sandbox_pytest_args(work),
             "--continue-on-collection-errors", f"--junitxml={report}"],
            cwd=work, capture_output=True, text=True, timeout=timeout, preexec_fn=_limits,
            env=child_env(), encoding="utf-8", errors="replace",
        )
        result = TestRun(duration_ms=int((time.perf_counter() - start) * 1000), stdout_tail=proc.stdout[-2000:])
        if not report.exists():
            result.collection_error = True
            return result
        for case in ET.parse(report).getroot().iter("testcase"):
            nid = _node_id(case)
            failure = case.find("failure")
            error = case.find("error")
            if failure is not None:
                result.failed.append(nid)
                result.messages[nid] = (failure.get("message") or "")[:400]
            elif error is not None:
                result.errors.append(nid)
                result.messages[nid] = (error.get("message") or "")[:400]
                if case.get("name", "").startswith("tests.") or "collect" in (error.get("message") or "").lower():
                    result.collection_error = True
            elif case.find("skipped") is None:
                result.passed.append(nid)
        return result


def run_python(department: str, overlay: dict[str, str | None], script: str, timeout: int = 60) -> dict:
    """Run an arbitrary probe script inside a copy of the department (same limits as run_tests).
    Untrusted code is only ever executed here, never imported into the API process. Returns parsed JSON from stdout."""
    return run_python_at(DEPARTMENTS[department].root, overlay, script, timeout, label=department)


def run_python_at(root: Path, overlay: dict[str, str | None], script: str, timeout: int = 60, label: str = "dir",
                  subdir: str | None = None) -> dict:
    """run_python for any folder (`subdir` copies the folder INTO work/<subdir>, e.g. a package)."""
    import json as _json
    with tempfile.TemporaryDirectory(prefix=f"tf-probe-{label}-") as tmp:
        work = Path(tmp) / "work"
        dest = work / subdir if subdir else work
        shutil.copytree(root, dest, ignore=shutil.ignore_patterns("__pycache__", ".pytest_cache", ".git", ".venv", "venv", "node_modules", "data"))
        for rel, content in (overlay or {}).items():
            target = work / rel
            if content is None:
                target.unlink(missing_ok=True)
                continue
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(content, encoding="utf-8", newline="\n")
        (work / "_tf_probe.py").write_text(script, encoding="utf-8", newline="\n")
        from app import vault   # N31: wrap the probe so the no-egress guard is installed first
        wrapper = vault.sandbox_probe_wrapper("_tf_probe.py")
        if wrapper:
            (work / "_tf_vault_run.py").write_text(wrapper, encoding="utf-8", newline="\n")
        proc = subprocess.run([sys.executable, "-I", "_tf_vault_run.py" if wrapper else "_tf_probe.py"], cwd=work, capture_output=True, text=True, timeout=timeout,
                              env=child_env(PYTHONPATH=str(work)), encoding="utf-8", errors="replace",
                              preexec_fn=_limits)
        if proc.returncode != 0:
            return {"ok": False, "error": proc.stderr[-800:]}
        try:
            return {"ok": True, **_json.loads(proc.stdout.strip().splitlines()[-1])}
        except (ValueError, IndexError):
            return {"ok": False, "error": "probe produced no JSON", "stdout": proc.stdout[-400:]}

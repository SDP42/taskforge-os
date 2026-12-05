"""TaskForge Track 1 pipeline: repository → validated Harbor task packages.

Stages (each recorded in the evidence folder):
  1. prepare   clone the starter repository, check out the chosen release tag, record the 40-char commit
  2. env       an isolated virtualenv with the repository installed (editable) and its pinned pytest
  3. baseline  run the repository's own test suite at the base commit — must have zero failures
  4. generate  for every blueprint: seeded variant → novelty check against upstream `main` → reference edits
  5. derive    run the suite on the clean base and on base+reference (both with the hidden feature tests):
               FAIL_TO_PASS = feature tests failing on base and passing with the reference (must be ALL of them)
               PASS_TO_PASS = existing tests passing on both (the reference may not break any)
  6. mutate    mutation testing: deliberately broken variants of the reference must fail the feature tests
  7. package   Harbor 0.25 task directory (instruction.md, task.toml, environment/, solution/, tests/)
  8. preflight the shipped verifier (tests/grade.py) run locally for nop (expect 0.0) and oracle (expect 1.0)
  9. harbor    (when Docker is available) `harbor run -a nop` / `-a oracle` for the official validation matrix
 10. report    variation analysis across tasks + a summary of everything above
Deterministic: same repository commit + seed ⇒ byte-identical task packages (content hashes in the manifest).
"""
from __future__ import annotations

import ast
import hashlib
import json
import os
import random
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

from .blueprints import BLUEPRINTS, Feature, choose_variant
from .edits import AnchorError

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
GENERATOR = "taskforge-track1/1.0"
# Runs in the agent's container after the agent phase: snapshot its source changes (tests excluded — the verifier
# restores the original tests) into the artifacts folder that Harbor copies into the separate verifier container.
COLLECT = ("mkdir -p /logs/artifacts && cd /app && git add -A && "
           "git diff --cached --binary {commit} -- . ':(exclude)tests' > /logs/artifacts/agent.patch")

# What the verifier takes from the agent: only the library's source. Tests, pytest configuration (pytest.ini, tox.ini,
# setup.cfg, pyproject.toml), a root conftest.py or a sitecustomize.py on the import path are never applied, so an agent
# cannot change how it is graded. (Found by `python -m taskfactory gates`: before this, a root conftest.py that rewrote every
# test report to "passed" scored 1.0 without implementing anything.)
AGENT_SCOPE = "src/click/*"
TEST_SH = """#!/bin/bash
# Verifier (separate, clean container built from environment/Dockerfile = the untouched base commit):
#  1. apply the agent's changes, collected from its container as /logs/artifacts/agent.patch — library source only
#     ({include}); anything else the agent touched (tests, pytest config, conftest.py, sitecustomize.py) is ignored
#  2. restore the original tests and add the hidden feature tests
#  3. run the full suite and write the reward (tests/grade.py)
# Paths can be overridden (TF_APP_DIR, TF_TESTS_DIR, TF_LOGS_ROOT, TF_PYTHON) so the pipeline's pre-flight check runs
# this exact script outside Docker.
set -uo pipefail
APP="${{TF_APP_DIR:-/app}}"; TESTS="${{TF_TESTS_DIR:-/tests}}"; LOGS="${{TF_LOGS_ROOT:-/logs}}"; PY="${{TF_PYTHON:-python}}"
export TF_APP_DIR="$APP" TF_TESTS_DIR="$TESTS" TF_LOGS_DIR="$LOGS/verifier"
mkdir -p "$LOGS/verifier"
cd "$APP"
if [ -s "$LOGS/artifacts/agent.patch" ]; then
  if ! git apply --whitespace=nowarn --include='{include}' "$LOGS/artifacts/agent.patch"; then
    echo "[taskforge] agent patch does not apply"; echo 0.0 > "$LOGS/verifier/reward.txt"; exit 0
  fi
fi
git checkout {commit} -- tests >/dev/null 2>&1 || true
cp "$TESTS/{test}.py" "$APP/tests/{test}.py"
"$PY" "$TESTS/grade.py" || echo 0.0 > "$LOGS/verifier/reward.txt"
"""


def sh(cmd: list[str], cwd: Path | None = None, env: dict | None = None, timeout: int = 900, check: bool = True) -> subprocess.CompletedProcess:
    p = subprocess.run(cmd, cwd=cwd, env=env, capture_output=True, text=True, timeout=timeout)
    if check and p.returncode != 0:
        raise RuntimeError(f"{' '.join(cmd[:4])}… failed ({p.returncode}): {(p.stderr or p.stdout)[-600:]}")
    return p


class Log:
    def __init__(self, path: Path | None = None):
        self.path, self.lines = path, []

    def __call__(self, msg: str) -> None:
        line = f"[{time.strftime('%H:%M:%S')}] {msg}"
        self.lines.append(line)
        print(line, flush=True)
        if self.path:
            with self.path.open("a") as f:
                f.write(line + "\n")


# ---------------------------------------------------------------- 1–3: repository, environment, baseline
def prepare(repo_url: str, ref: str, work: Path, log: Log) -> dict:
    work.mkdir(parents=True, exist_ok=True)
    repo = work / Path(repo_url.rstrip("/")).name.removesuffix(".git")
    if not (repo / ".git").exists():
        log(f"clone {repo_url}")
        sh(["git", "clone", "--quiet", repo_url, str(repo)], timeout=900)
    # Offline is fine once cloned: a failed fetch only means the novelty check uses the last-fetched upstream main.
    if sh(["git", "fetch", "--quiet", "--tags", "origin"], cwd=repo, timeout=900, check=False).returncode != 0:
        log("fetch failed (offline?) — using the existing clone and its last-fetched origin/main")
    sh(["git", "fetch", "--quiet", "origin", "main"], cwd=repo, timeout=900, check=False)
    sh(["git", "checkout", "--quiet", "--detach", ref], cwd=repo)
    sh(["git", "reset", "--quiet", "--hard"], cwd=repo)
    sh(["git", "clean", "-qfdx"], cwd=repo)
    commit = sh(["git", "rev-parse", "HEAD"], cwd=repo).stdout.strip()
    date = sh(["git", "log", "-1", "--format=%cI", commit], cwd=repo).stdout.strip()
    upstream = sh(["git", "rev-parse", "origin/main"], cwd=repo, check=False).stdout.strip()
    import tomllib
    pyproject = tomllib.loads((repo / "pyproject.toml").read_text()) if (repo / "pyproject.toml").exists() else {}
    lic = pyproject.get("project", {}).get("license")
    license_name = lic if isinstance(lic, str) else (lic or {}).get("text", "see repository") if isinstance(lic, dict) else "see repository"
    pytest_pin = _pinned(repo, "pytest") or "9.0.2"
    log(f"base {ref} = {commit} ({date}); upstream main = {upstream[:12]}; pytest {pytest_pin}")
    return {"repo_url": repo_url, "ref": ref, "commit": commit, "commit_date": date, "upstream_main": upstream, "path": str(repo),
            "license": license_name, "pytest": pytest_pin}


def _pinned(repo: Path, name: str) -> str | None:
    lock = repo / "uv.lock"
    if not lock.exists():
        return None
    cur = None
    for line in lock.read_text().splitlines():
        if line.startswith("name = "):
            cur = line.split("=", 1)[1].strip().strip('"')
        elif line.startswith("version = ") and cur == name:
            return line.split("=", 1)[1].strip().strip('"')
    return None


def environment(info: dict, work: Path, log: Log) -> Path:
    venv = work / f"venv-{info['commit'][:10]}"
    py = venv / ("Scripts/python.exe" if os.name == "nt" else "bin/python")   # Windows hosts: local checks only
    if not py.exists():
        log(f"create virtualenv {venv.name}")
        if shutil.which("uv"):
            sh(["uv", "venv", "-q", str(venv), "--python", "3.12"])
            sh(["uv", "pip", "install", "-q", "--python", str(py), "-e", info["path"], f"pytest=={info['pytest']}"], timeout=900)
        else:
            sh([sys.executable, "-m", "venv", str(venv)])
            sh([str(py), "-m", "pip", "install", "-q", "-e", info["path"], f"pytest=={info['pytest']}"], timeout=900)
    return py


IMPORT_ERROR = "@import-error"   # key in a run_suite outcome when `import click` fails with the code under test


def run_suite(py: Path, app: Path, f2p: list[str], p2p: list[str], logs: Path) -> dict:
    """Run the shipped verifier against a checkout (identical logic to the container)."""
    tests = logs / "_tests"
    tests.mkdir(parents=True, exist_ok=True)
    (tests / "fail_to_pass.json").write_text(json.dumps(f2p))
    (tests / "pass_to_pass.json").write_text(json.dumps(p2p))
    probe = r'''
import json, os, sys
sys.path.insert(0, os.environ["TF_GRADE_DIR"])
import grade, pytest
c = grade.Collector()
os.chdir(os.environ["TF_APP_DIR"])
pytest.main(["-q", "-p", "no:cacheprovider", "--continue-on-collection-errors", "tests"], plugins=[c])
try:
    import click
    where, error = click.__file__, None
except BaseException as e:   # the code under test does not import: every test errors, report why
    where, error = None, f"{type(e).__name__}: {e}"[:300]
print("@@OUTCOMES@@" + json.dumps({"outcome": c.outcome, "click_file": where, "import_error": error}))
'''
    env = {**os.environ, "PYTHONPATH": str(app / "src"), "TF_APP_DIR": str(app), "TF_GRADE_DIR": str(HERE), "PYTHONDONTWRITEBYTECODE": "1"}
    p = sh([str(py), "-c", probe], cwd=app, env=env, check=False, timeout=900)
    if "@@OUTCOMES@@" not in p.stdout:
        raise RuntimeError(f"the test run produced no results (exit {p.returncode}): {(p.stderr or p.stdout).strip()[-300:]}")
    data = json.loads(p.stdout.split("@@OUTCOMES@@")[-1].strip().splitlines()[0])
    if data.get("import_error"):
        # Not an infrastructure error: the code under test is broken. Every test is then a failure (so nothing built on
        # it can pass a gate) and the reason travels with the outcome for the caller to report.
        return {**data["outcome"], IMPORT_ERROR: data["import_error"]}
    if not data["click_file"].startswith(str(app)):
        raise RuntimeError(f"wrong click imported: {data['click_file']}")
    return data["outcome"]


def baseline(info: dict, py: Path, log: Log) -> dict:
    outcome = run_suite(py, Path(info["path"]), [], [], Path(info["path"]).parent / "_baseline")
    if IMPORT_ERROR in outcome:
        raise SystemExit(f"click does not import at the base commit: {outcome[IMPORT_ERROR]}")
    failed = sorted(n for n, o in outcome.items() if o in ("failed", "collection-error"))
    passed = sorted(n for n, o in outcome.items() if o == "passed")
    log(f"baseline: {len(passed)} passed, {len(failed)} failed, {sum(o == 'skipped' for o in outcome.values())} skipped")
    if failed:
        raise RuntimeError(f"base commit is not green: {failed[:5]}")
    return {"passed": passed, "skipped": sorted(n for n, o in outcome.items() if o == "skipped")}


# ---------------------------------------------------------------- 4–6: generate, derive, mutate
def worktree(repo: Path, commit: str, where: Path) -> Path:
    if where.exists():
        sh(["git", "worktree", "remove", "--force", str(where)], cwd=repo, check=False)
        shutil.rmtree(where, ignore_errors=True)
    sh(["git", "worktree", "add", "--quiet", "--detach", str(where), commit], cwd=repo)
    return where


_GREP_MODE: list[str] = []


def git_grep(repo: Path, pattern: str, ref: str, *paths: str) -> subprocess.CompletedProcess:
    """`git grep` for a blueprint symbol. Symbols use Perl-style \\b; POSIX -E silently ignores it on some builds (Apple
    Git matches nothing), so use -P when this git has PCRE and fall back to -E otherwise."""
    if not _GREP_MODE:
        probe = sh(["git", "grep", "-q", "-P", r"\bx\b", "HEAD", "--", "."], cwd=repo, check=False)
        _GREP_MODE.append("-P" if probe.returncode in (0, 1) else "-E")
    return sh(["git", "grep", "-n", _GREP_MODE[0], pattern, ref, "--", *(paths or ("src",))], cwd=repo, check=False)


def novelty(repo: Path, bp, base_ref: str) -> dict:
    hits = {}
    for ref in (base_ref, "origin/main"):
        for pat in bp.symbols:
            p = git_grep(repo, pat, ref)
            if p.stdout.strip():
                hits.setdefault(ref, []).append(pat)
    return {"novel": not hits, "hits": hits}


MUTATORS = [(r"(?<![<>=!])>=(?!=)", ">"), (r"(?<![<>=!])<=(?!=)", "<"), (r"(?<![<>=!-])>(?![=>])", ">="), (r"(?<![<>=!])<(?![=<])", "<="),
            (r"==", "!="), (r"!=", "=="), (r"(?<=\s)\+(?=\s)", "-"), (r"(?<=\s)-(?=\s)", "+"), (r"(?<=\s)\*(?=\s)", "/"),
            (r"\bis not None\b", "is None"), (r"\bis None\b", "is not None"), (r"\band\b", "or"), (r"\bor\b", "and"),
            (r"\bTrue\b", "False"), (r"\bFalse\b", "True"), (r"(?<![\w.])(\d+)(?![\w.])", None), (r"\bnot\s+", "")]


def mutants(original: str, changed: str, limit: int, seed: int) -> list[tuple[int, str, str]]:
    """Single-token mutants of the lines the reference ADDED (never of untouched code)."""
    import difflib
    old_lines, new_lines = original.splitlines(), changed.splitlines()
    added = set()
    for tag, _, _, j1, j2 in difflib.SequenceMatcher(None, old_lines, new_lines, autojunk=False).get_opcodes():
        if tag in ("replace", "insert"):
            added.update(range(j1, j2))
    strings: set[int] = set()   # lines inside string literals / docstrings: editing prose is not a behavioural mutant
    for node in ast.walk(ast.parse(changed)):
        if isinstance(node, ast.Constant) and isinstance(node.value, str) and node.end_lineno and node.end_lineno > node.lineno:
            strings.update(range(node.lineno - 1, node.end_lineno))
    out = []
    for i in sorted(added - strings):
        line = new_lines[i]
        code = line.split("#", 1)[0]
        if not code.strip() or code.strip().startswith(('"', "'", ":", "..")) or '"""' in code:
            continue
        for pat, rep in MUTATORS:
            for m in re.finditer(pat, code):
                r = str(int(m.group(1)) + 1) if rep is None else rep
                mutated = line[: m.start()] + r + line[m.end():]
                if mutated == line or re.search(r"[*/]\s*1\b(?!\.)", mutated) and re.search(r"\*\s*1\b(?!\.)", line):
                    continue   # multiplying by 1 ↔ dividing by 1 is an equivalent mutant
                src = "\n".join(new_lines[:i] + [mutated] + new_lines[i + 1:]) + "\n"
                try:
                    ast.parse(src)
                except SyntaxError:
                    continue
                out.append((i + 1, f"{m.group(0).strip()} → {r.strip() or '∅'}", src))
    random.Random(seed).shuffle(out)
    return out[:limit]


def derive(info: dict, py: Path, base_pass: list[str], feat: Feature, work: Path, log: Log, mut_limit: int, seed: int) -> dict:
    repo = Path(info["path"])
    test_rel = f"tests/{feat.test_name}.py"
    base_wt = worktree(repo, info["commit"], work / f"wt-{feat.slug}-base")
    (base_wt / test_rel).write_text(feat.test_source)
    ref_wt = worktree(repo, info["commit"], work / f"wt-{feat.slug}-ref")
    for rel, content in feat.files.items():
        (ref_wt / rel).write_text(content)
    patch = sh(["git", "diff", "--no-color", "--", *feat.files], cwd=ref_wt).stdout
    (ref_wt / test_rel).write_text(feat.test_source)
    base_out = run_suite(py, base_wt, [], [], work / "_tmp")
    ref_out = run_suite(py, ref_wt, [], [], work / "_tmp")
    feature_ids = sorted(n for n in set(base_out) | set(ref_out) if n.startswith(test_rel + "::") and not n.endswith("<collect>"))
    f2p = [n for n in feature_ids if ref_out.get(n) == "passed" and base_out.get(n) != "passed"]
    broken = [n for n in base_pass if ref_out.get(n) != "passed"]
    p2p = [n for n in base_pass if ref_out.get(n) == "passed" and base_out.get(n) == "passed"]
    problems = []
    if IMPORT_ERROR in ref_out:
        problems.append(f"click does not import with the reference ({ref_out[IMPORT_ERROR]})")
        mut_limit = 0   # nothing to mutate: every mutant would "fail" for the same reason
    if not feature_ids:
        problems.append("no feature tests collected")
    if set(f2p) != set(feature_ids):
        problems.append(f"{len(set(feature_ids) - set(f2p))} feature test(s) do not go from failing to passing")
    if broken:
        problems.append(f"reference breaks {len(broken)} existing test(s): {broken[:3]}")
    log(f"  derive {feat.slug}: F2P {len(f2p)}/{len(feature_ids)} · P2P {len(p2p)} · {'OK' if not problems else '; '.join(problems)}")
    # ---- mutation testing on the reference (feature tests only — they must catch every planted bug they can see)
    results = []
    for rel, content in feat.files.items():
        orig = (repo / rel).read_text()
        for line, desc, src in mutants(orig, content, mut_limit, seed):
            (ref_wt / rel).write_text(src)
            env = {**os.environ, "PYTHONPATH": str(ref_wt / "src"), "PYTHONDONTWRITEBYTECODE": "1"}
            p = sh([str(py), "-m", "pytest", "-q", "-x", "-p", "no:cacheprovider", test_rel], cwd=ref_wt, env=env, check=False, timeout=300)
            by = "feature-tests" if p.returncode != 0 else None
            if by is None:   # not caught by the new tests — does the repository's own suite catch it (a regression)?
                q = sh([str(py), "-m", "pytest", "-q", "-x", "-p", "no:cacheprovider", "tests"], cwd=ref_wt, env=env, check=False, timeout=600)
                by = "regression-tests" if q.returncode != 0 else None
            results.append({"file": rel, "line": line, "mutation": desc, "killed": by is not None, "killed_by": by})
            (ref_wt / rel).write_text(content)
        if len(results) >= mut_limit:
            break
    killed = sum(r["killed"] for r in results)
    by_feature = sum(r["killed_by"] == "feature-tests" for r in results)
    log(f"  mutate {feat.slug}: {killed}/{len(results)} mutants killed ({by_feature} by the feature tests, {killed - by_feature} by regression tests)")
    for wt in (base_wt, ref_wt):
        sh(["git", "worktree", "remove", "--force", str(wt)], cwd=repo, check=False)
    return {"f2p": f2p, "p2p": p2p, "patch": patch, "problems": problems, "feature_tests": feature_ids,
            "mutation": {"total": len(results), "killed": killed, "killed_by_feature_tests": by_feature,
                         "score": round(killed / len(results), 3) if results else None, "mutants": results}}


# ---------------------------------------------------------------- 7: Harbor package
def _toml_str(s: str) -> str:
    return json.dumps(s, ensure_ascii=False)


def package(info: dict, feat: Feature, d: dict, out: Path, seed: int) -> Path:
    task_id = f"click-{feat.slug}"
    root = out / task_id
    if root.exists():
        shutil.rmtree(root)
    for sub in ("environment", "solution", "tests"):
        (root / sub).mkdir(parents=True)
    (root / "instruction.md").write_text(feat.instruction)
    (root / "solution" / "feature.patch").write_text(d["patch"])
    (root / "solution" / "solve.sh").write_text(
        "#!/bin/bash\n# Reference implementation: apply the feature patch to the repository at the base commit.\nset -euo pipefail\n"
        "cd /app\ngit apply --whitespace=nowarn /solution/feature.patch\necho \"[taskforge] reference patch applied\"\n")
    (root / "tests" / f"{feat.test_name}.py").write_text(feat.test_source)
    (root / "tests" / "fail_to_pass.json").write_text(json.dumps(d["f2p"], indent=1) + "\n")
    (root / "tests" / "pass_to_pass.json").write_text(json.dumps(d["p2p"], indent=1) + "\n")
    shutil.copy(HERE / "grade.py", root / "tests" / "grade.py")
    (root / "tests" / "test.sh").write_text(TEST_SH.format(commit=info["commit"], test=feat.test_name, include=AGENT_SCOPE))
    for f in ("solution/solve.sh", "tests/test.sh"):
        (root / f).chmod(0o755)
    (root / "environment" / "Dockerfile").write_text(
        f"# {info['repo_url']} at {info['ref']} ({info['commit']}) — the unmodified starting state for this task\n"
        "FROM python:3.12-slim\n"
        "RUN apt-get update \\\n && apt-get install -y --no-install-recommends git less \\\n && rm -rf /var/lib/apt/lists/*\n"
        f"RUN git clone --filter=blob:none {info['repo_url']} /app \\\n && cd /app \\\n && git checkout --quiet --detach {info['commit']}\n"
        "WORKDIR /app\n"
        f"RUN pip install --no-cache-dir -e . \"pytest=={info['pytest']}\"\n")
    content_hash = hashlib.sha256("".join(sorted(
        p.relative_to(root).as_posix() + ":" + hashlib.sha256(p.read_bytes()).hexdigest() for p in root.rglob("*") if p.is_file())).encode()).hexdigest()
    toml = f'''schema_version = "1.4"
artifacts = []

[task]
name = "taskforge/{task_id}"
version = "1.0.0"
description = {_toml_str(feat.summary)}
authors = [{{ name = "TaskForge Track 1 pipeline" }}]
keywords = ["click", "python", "feature-development", {_toml_str(feat.family)}]

[metadata]
repository = {_toml_str(info["repo_url"])}
base_tag = {_toml_str(info["ref"])}
base_commit = {_toml_str(info["commit"])}
base_commit_date = {_toml_str(info["commit_date"])}
license = {_toml_str(info["license"])}
license_note = "Task derived from pallets/click (BSD-3-Clause); generated task files are released under the same licence."
task_type = "feature-development"
family = {_toml_str(feat.family)}
title = {_toml_str(feat.title)}
variant = {_toml_str(json.dumps(feat.params, sort_keys=True))}
seed = {seed}
difficulty = {_toml_str(feat.difficulty)}
behaviours = {json.dumps(feat.behaviours, ensure_ascii=False)}
public_api = {json.dumps(feat.api)}
fail_to_pass = {len(d["f2p"])}
pass_to_pass = {len(d["p2p"])}
mutation_score = {d["mutation"]["score"] if d["mutation"]["score"] is not None else -1}
generator = {_toml_str(GENERATOR)}
content_hash = {_toml_str(content_hash)}

[verifier]
timeout_sec = 900.0
environment_mode = "separate"
collect = [{{ command = {_toml_str(COLLECT.format(commit=info["commit"]))}, timeout_sec = 120.0 }}]

[verifier.env]

[agent]
timeout_sec = 1800.0

[environment]
network_mode = "public"
build_timeout_sec = 1200.0
os = "linux"
mcp_servers = []

[environment.env]

[solution.env]
'''
    (root / "task.toml").write_text(toml)
    (root / "README.md").write_text(f"# {task_id}\n\n{feat.title} — generated by {GENERATOR} from {info['repo_url']} @ {info['ref']} "
                                    f"(`{info['commit']}`).\n\nOnly `instruction.md` is shown to the coding agent.\n")
    return root


# ---------------------------------------------------------------- 8–9: validation
def agent_attempt(info: dict, work: Path, name: str, edit) -> str:
    """Emulate the agent's container: start from the base commit, let `edit(checkout)` change files, then run the
    task's collect hook exactly as Harbor does and return the collected agent.patch."""
    repo = Path(info["path"])
    agent = worktree(repo, info["commit"], work / f"wt-agent-{name}")
    edit(agent)
    art = work / "_art" / name
    shutil.rmtree(art, ignore_errors=True)
    sh(["bash", "-c", COLLECT.format(commit=info["commit"]).replace("/logs/artifacts", art.as_posix()).replace("cd /app", f"cd {agent.as_posix()}")])   # posix: bash on Windows hosts too
    patch = (art / "agent.patch").read_text()
    sh(["git", "worktree", "remove", "--force", str(agent)], cwd=repo, check=False)
    return patch


def verify(info: dict, py: Path, root: Path, work: Path, name: str, agent_patch: str) -> dict:
    """Emulate the separate verifier container: a clean checkout of the base commit, the agent's patch in
    /logs/artifacts, then the package's own tests/test.sh (unchanged) with its paths pointed at the checkout."""
    repo = Path(info["path"])
    wt = worktree(repo, info["commit"], work / f"wt-verify-{name}")
    logs = work / f"logs-{name}"
    shutil.rmtree(logs, ignore_errors=True)
    (logs / "artifacts").mkdir(parents=True)
    (logs / "artifacts" / "agent.patch").write_text(agent_patch)
    env = {**os.environ, "PYTHONPATH": str(wt / "src"), "PYTHONDONTWRITEBYTECODE": "1", "TF_APP_DIR": wt.as_posix(),
           "TF_TESTS_DIR": (root / "tests").as_posix(), "TF_LOGS_ROOT": logs.as_posix(), "TF_PYTHON": Path(py).as_posix()}
    p = sh(["bash", (root / "tests" / "test.sh").as_posix()], cwd=wt, env=env, check=False, timeout=900)
    grading_f = logs / "verifier" / "grading.json"
    reward = float((logs / "verifier" / "reward.txt").read_text().strip()) if (logs / "verifier" / "reward.txt").exists() else None
    out = {"reward": reward, "log_tail": [ln for ln in p.stdout.strip().splitlines() if ln.startswith("[taskforge")][-2:]}
    if grading_f.exists():
        g = json.loads(grading_f.read_text())
        out.update(feature=f"{g['fail_to_pass']['passed']}/{g['fail_to_pass']['total']}", regression_failures=len(g["pass_to_pass"]["failing"]))
    sh(["git", "worktree", "remove", "--force", str(wt)], cwd=repo, check=False)
    return out


def preflight(info: dict, py: Path, root: Path, work: Path) -> dict:
    """Run the package end to end outside Docker for nop (no change, expect 0.0) and oracle (solve.sh's patch, expect
    1.0): agent container → collect hook → clean verifier container running the shipped tests/test.sh."""
    def oracle(app: Path) -> None:
        sh(["git", "apply", "--whitespace=nowarn", str(root / "solution" / "feature.patch")], cwd=app)
    res = {mode: verify(info, py, root, work, f"{root.name}-{mode}", agent_attempt(info, work, f"{root.name}-{mode}", fn))
           for mode, fn in (("nop", lambda app: None), ("oracle", oracle))}
    res["expected"] = {"nop": 0.0, "oracle": 1.0}
    res["ok"] = res["nop"]["reward"] == 0.0 and res["oracle"]["reward"] == 1.0
    return res


_HARBOR: list = []


def harbor_bin() -> str | None:
    """The Harbor CLI on PATH, else the repository's .venv-harbor — whichever actually runs here (a macOS venv mounted
    into the Linux judge container exists but cannot execute)."""
    if not _HARBOR:
        found = None
        for c in (shutil.which("harbor"), ROOT / ".venv-harbor" / "bin" / "harbor"):
            if c and Path(c).exists():
                try:
                    if subprocess.run([str(c), "--version"], capture_output=True, timeout=60).returncode == 0:
                        found = str(c)
                        break
                except OSError:
                    continue
        _HARBOR.append(found)
    return _HARBOR[0]


def docker_ok() -> bool:
    return bool(shutil.which("docker")) and sh(["docker", "info"], check=False, timeout=60).returncode == 0


def harbor_lint(root: Path) -> dict:
    hb = harbor_bin()
    if not hb:
        return {"ran": False, "reason": "harbor not installed"}
    p = sh([hb, "lint", str(root)], check=False, timeout=300)
    return {"ran": True, "ok": p.returncode == 0, "output": (p.stdout + p.stderr)[-1500:]}


def harbor_run(root: Path, agent: str, out: Path, extra: list[str] | None = None, timeout: int = 3600) -> dict:
    hb = harbor_bin()
    if not hb or not docker_ok():
        return {"ran": False, "reason": "Docker is not running" if hb else "harbor not installed"}
    free_gb = shutil.disk_usage(ROOT).free / 1e9
    if free_gb < 2:   # a full disk corrupts Docker's state mid-build; stop cleanly instead
        return {"ran": False, "reason": f"only {free_gb:.1f} GB free on the host disk — free space and re-run `python -m taskfactory harbor`"}
    shutil.rmtree(out, ignore_errors=True)   # evidence shows only the latest job for this package
    out.mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    p = sh([hb, "run", "-p", str(root), "-a", agent, "-k", "1", "-o", str(out), "--no-delete", "-y", *(extra or [])], check=False, timeout=timeout)
    rewards = []
    for f in out.rglob("reward.txt"):
        try:
            rewards.append(float(f.read_text().strip()))
        except ValueError:
            pass
    for f in out.rglob("result.json"):
        try:
            j = json.loads(f.read_text())
            r = (j.get("verifier_result") or {}).get("rewards", {}).get("reward")
            if r is not None:
                rewards.append(float(r))
        except (ValueError, AttributeError):
            pass
    return {"ran": True, "exit_code": p.returncode, "reward": rewards[0] if rewards else None, "seconds": round(time.time() - t0, 1),
            "output_tail": (p.stdout + p.stderr)[-1200:]}


# ---------------------------------------------------------------- 10: variation
def variation(features: list[Feature]) -> dict:
    tok = lambda s: set(re.findall(r"[a-z_]{4,}", s.lower()))  # noqa: E731
    rows = []
    for i, a in enumerate(features):
        for b in features[i + 1:]:
            ta, tb = tok(a.instruction), tok(b.instruction)
            beh_a, beh_b = set(a.behaviours), set(b.behaviours)
            rows.append({"a": a.slug, "b": b.slug, "instruction_jaccard": round(len(ta & tb) / len(ta | tb), 3),
                         "same_family": a.family == b.family, "shared_files": sorted(set(a.files) & set(b.files)),
                         "behaviour_overlap": sorted(beh_a & beh_b), "api_overlap": sorted(set(a.api) & set(b.api))})
    return {"pairs": rows, "families": sorted({f.family for f in features}), "max_instruction_jaccard": max((r["instruction_jaccard"] for r in rows), default=0),
            "distinct": all(not r["api_overlap"] and not r["behaviour_overlap"] for r in rows)}


# ---------------------------------------------------------------- orchestration
def run(repo_url: str, ref: str, out: Path, work: Path, seed: int = 42, only: list[str] | None = None, mut_limit: int = 20,
        use_harbor: bool = True) -> dict:
    out, work = Path(out).resolve(), Path(work).resolve()   # later steps run git from inside checkouts
    out.mkdir(parents=True, exist_ok=True)
    ev = out.parent / "evidence"
    ev.mkdir(parents=True, exist_ok=True)
    log = Log(ev / "pipeline.log")
    (ev / "pipeline.log").write_text("")
    t0 = time.time()
    info = prepare(repo_url, ref, work, log)
    py = environment(info, work, log)
    base = baseline(info, py, log)
    repo = Path(info["path"])
    built, tasks, skipped = [], [], []
    for bp in BLUEPRINTS:
        if only and bp.slug not in only:
            continue
        params = choose_variant(bp, seed)
        nov = novelty(repo, bp, info["commit"])
        if not nov["novel"]:
            skipped.append({"blueprint": bp.slug, "reason": f"already exists upstream: {nov['hits']}"})
            log(f"skip {bp.slug}: exists upstream {nov['hits']}")
            continue
        try:
            feat = bp.build(repo, params)
        except AnchorError as e:
            skipped.append({"blueprint": bp.slug, "reason": f"not applicable: {e}"})
            log(f"skip {bp.slug}: {e}")
            continue
        log(f"generate {feat.slug} ({feat.family}) variant={params}")
        d = derive(info, py, base["passed"], feat, work, log, mut_limit, seed)
        if d["problems"]:
            skipped.append({"blueprint": bp.slug, "reason": "; ".join(d["problems"])})
            continue
        root = package(info, feat, d, out, seed)
        pre = preflight(info, py, root, work)
        lint = harbor_lint(root)
        log(f"  preflight {root.name}: nop={pre['nop']['reward']} oracle={pre['oracle']['reward']} → {'OK' if pre['ok'] else 'FAIL'}; harbor lint {'ok' if lint.get('ok') else lint}")
        hv = {}
        if use_harbor:
            for agent in ("nop", "oracle"):
                hv[agent] = harbor_run(root, agent, ev / "harbor" / root.name / agent)
                if hv[agent].get("ran"):
                    log(f"  harbor {agent} {root.name}: reward={hv[agent]['reward']}")
        built.append(feat)
        tasks.append({"task_id": root.name, "slug": feat.slug, "family": feat.family, "title": feat.title, "variant": params,
                      "f2p": len(d["f2p"]), "p2p": len(d["p2p"]), "mutation": {k: v for k, v in d["mutation"].items() if k != "mutants"},
                      "preflight": pre, "lint": lint, "harbor": hv, "content_hash": next(
                          (ln.split("=", 1)[1].strip().strip('"') for ln in (root / "task.toml").read_text().splitlines() if ln.startswith("content_hash")), "")})
        (ev / f"mutation-{root.name}.json").write_text(json.dumps(d["mutation"], indent=1))
    if not only:   # a full run owns `out`: packages (and their evidence) from earlier runs that this run did not produce go
        produced = {t["task_id"] for t in tasks}
        for old in sorted(p for p in out.iterdir() if (p / "task.toml").exists() and p.name not in produced):
            shutil.rmtree(old)
            shutil.rmtree(ev / "harbor" / old.name, ignore_errors=True)
            (ev / f"mutation-{old.name}.json").unlink(missing_ok=True)
            log(f"removed stale package {old.name} (not produced by this run)")
    var = variation(built)
    manifest = {"generator": GENERATOR, "seed": seed, "repository": info, "baseline": {"passed": len(base["passed"]), "skipped": len(base["skipped"])},
                "tasks": tasks, "skipped": skipped, "variation": {k: v for k, v in var.items() if k != "pairs"},
                "batch_hash": hashlib.sha256("".join(sorted(t["content_hash"] for t in tasks)).encode()).hexdigest(),
                "seconds": round(time.time() - t0, 1)}
    if use_harbor:   # keep the standalone matrix file in step with this run (the report reads it)
        (ev / "harbor-matrix.json").write_text(json.dumps({t["task_id"]: t["harbor"] for t in tasks}, indent=1))
    (ev / "variation.json").write_text(json.dumps(var, indent=1))
    (ev / "manifest.json").write_text(json.dumps(manifest, indent=1))
    log(f"done: {len(tasks)} task(s), {len(skipped)} skipped, batch {manifest['batch_hash'][:16]} in {manifest['seconds']}s")
    return manifest

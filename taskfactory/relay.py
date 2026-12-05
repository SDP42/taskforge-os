"""Relay Tasks — an agent's unfinished work becomes the starting line of a new, valid task.

When a coding agent stalls (runs out of time) or crashes and Code Blue salvages part of its work, that partial work is
not thrown away: it becomes a baton. The relay packages a new Harbor task — leg 2 — that starts from the baton:

  environment   the base commit with the baton applied and committed, tagged `relay-baton` (the next agent sees it)
  collect hook  `git diff relay-baton` — only what leg 2 adds; the separate verifier is built from the same image
  FAIL_TO_PASS  the hidden feature tests the baton does NOT pass yet
  PASS_TO_PASS  every existing click test PLUS the feature tests the baton already passes: leg 2 must not break the
                work it inherited
  solution      the remaining patch (reference solution minus the baton), so the oracle completes the relay

so every relay package keeps the standard contract — nop 0.0, oracle 1.0 — and is validated the same way. Batons come
from two places:

  stall     drill: the agent finished the first hunks of the reference solution, then timed out (no regressions)
  salvage   Code Blue: the salvaged part of a crashed attempt (evidence/codeblue/<incident>/salvaged.patch)

  python -m taskfactory relay            # build + pre-flight every relay package into submission/relay
"""
from __future__ import annotations

import base64
import json
import shutil
import time
from pathlib import Path

from . import codeblue, pipeline

TAG = "relay-baton"
GIT_ID = ["-c", "user.name=taskforge-relay", "-c", "user.email=relay@taskforge.local"]


def _sh(cmd, cwd, check=True):
    return pipeline.sh(cmd, cwd=cwd, check=check)


def baton_checkout(info: dict, work: Path, name: str, baton: str) -> Path:
    """The leg-2 starting state, exactly as the Dockerfile builds it: base commit + baton committed and tagged."""
    wt = pipeline.worktree(Path(info["path"]), info["commit"], work / f"wt-relay-{name}")
    if baton.strip():
        (work / f"{name}.baton.patch").write_text(baton)
        _sh(["git", "apply", "--whitespace=nowarn", str(work / f"{name}.baton.patch")], wt)
    _sh(["git", "add", "-A"], wt)
    _sh(["git", *GIT_ID, "commit", "-q", "--allow-empty", "-m", "relay: leg 1 (baton)"], wt)
    _sh(["git", "tag", "-f", TAG], wt)
    return wt


def remaining_patch(info: dict, work: Path, name: str, root: Path, baton: str) -> str:
    """Reference solution minus the baton: start from the baton state and write the reference's final files over it."""
    repo = Path(info["path"])
    ref_wt = pipeline.worktree(repo, info["commit"], work / f"wt-relay-ref-{name}")
    _sh(["git", "apply", "--whitespace=nowarn", str(root / "solution" / "feature.patch")], ref_wt)
    wt = baton_checkout(info, work, name, baton)
    for f in codeblue.split((root / "solution" / "feature.patch").read_text())[0]:
        src = ref_wt / f
        if src.exists():
            (wt / f).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, wt / f)
        elif (wt / f).exists():
            (wt / f).unlink()
    _sh(["git", "add", "-A"], wt)
    patch = _sh(["git", "diff", "--cached", "--binary", TAG, "--", ".", ":(exclude)tests"], wt).stdout
    for w in (wt, ref_wt):
        _sh(["git", "worktree", "remove", "--force", str(w)], repo, check=False)
    return patch


def relay_grade(info: dict, py: Path, pkg: Path, work: Path, name: str, baton: str, agent_patch: str, noise: frozenset[str]) -> dict:
    """Emulate leg 2 end to end: the agent container (baton state) applies `agent_patch`, the collect hook diffs against
    relay-baton, then a fresh verifier checkout (baton state again) runs the package's own tests/test.sh."""
    repo = Path(info["path"])
    agent = baton_checkout(info, work, f"{name}-agent", baton)
    if agent_patch.strip():
        (work / f"{name}.leg2.patch").write_text(agent_patch)
        _sh(["git", "apply", "--whitespace=nowarn", str(work / f"{name}.leg2.patch")], agent)
    _sh(["git", "add", "-A"], agent)
    collected = _sh(["git", "diff", "--cached", "--binary", TAG, "--", ".", ":(exclude)tests"], agent).stdout
    _sh(["git", "worktree", "remove", "--force", str(agent)], repo, check=False)
    wt = baton_checkout(info, work, f"{name}-verify", baton)
    logs = work / f"logs-relay-{name}"
    shutil.rmtree(logs, ignore_errors=True)
    (logs / "artifacts").mkdir(parents=True)
    (logs / "artifacts" / "agent.patch").write_text(collected)
    import os
    env = {**os.environ, "PYTHONPATH": str(wt / "src"), "PYTHONDONTWRITEBYTECODE": "1", "TF_APP_DIR": wt.as_posix(),
           "TF_TESTS_DIR": (pkg / "tests").as_posix(), "TF_LOGS_ROOT": logs.as_posix(), "TF_PYTHON": Path(py).as_posix()}
    pipeline.sh(["bash", (pkg / "tests" / "test.sh").as_posix()], cwd=wt, env=env, check=False, timeout=900)
    g = logs / "verifier" / "grading.json"
    out = {"reward": None, "feature": None, "regressions": None}
    if g.exists():
        j = json.loads(g.read_text())
        broken = sorted(set(j["pass_to_pass"]["failing"]) - noise)
        fp, ft = j["fail_to_pass"]["passed"], j["fail_to_pass"]["total"]
        out = {"reward": 0.0 if broken else round(fp / ft, 6) if ft else 0.0, "feature": f"{fp}/{ft}", "regressions": len(broken), "broken": broken[:8]}
    elif (logs / "verifier" / "reward.txt").exists():
        out["reward"] = float((logs / "verifier" / "reward.txt").read_text().strip())
    _sh(["git", "worktree", "remove", "--force", str(wt)], repo, check=False)
    shutil.rmtree(logs, ignore_errors=True)
    return out


def package(info: dict, root: Path, out_root: Path, relay_id: str, source: str, story: str, baton: str, base_grade: dict,
            remaining: str) -> Path:
    """Copy the original package and turn it into leg 2."""
    pkg = out_root / relay_id
    shutil.rmtree(pkg, ignore_errors=True)
    shutil.copytree(root, pkg)
    commit = info["commit"]
    f2p_all = json.loads((root / "tests" / "fail_to_pass.json").read_text())
    p2p = json.loads((root / "tests" / "pass_to_pass.json").read_text())
    missing = [t for t in f2p_all if t in set(base_grade["missing_features"])]
    inherited = [t for t in f2p_all if t not in set(missing)]
    (pkg / "tests" / "fail_to_pass.json").write_text(json.dumps(missing, indent=1))
    (pkg / "tests" / "pass_to_pass.json").write_text(json.dumps(sorted(set(p2p) | set(inherited)), indent=1))
    (pkg / "solution" / "feature.patch").write_text(remaining)
    b64 = base64.b64encode(baton.encode()).decode()
    dockerfile = (root / "environment" / "Dockerfile").read_text().rstrip("\n")
    dockerfile += ("\n# Relay leg 2: the previous agent's unfinished work (the baton) is applied and committed, tagged relay-baton.\n"
                   f"RUN echo '{b64}' | base64 -d > /tmp/baton.patch \\\n"
                   " && git apply --whitespace=nowarn /tmp/baton.patch && rm /tmp/baton.patch \\\n"
                   f" && git add -A && git {' '.join(GIT_ID)} commit -q -m 'relay: leg 1 (baton)' && git tag {TAG}\n")
    (pkg / "environment" / "Dockerfile").write_text(dockerfile)
    toml = (root / "task.toml").read_text()
    toml = toml.replace(f"git diff --cached --binary {commit} ", f"git diff --cached --binary {TAG} ")
    toml = toml.replace(f'name = "taskforge/{root.name}"', f'name = "taskforge/{relay_id}"')
    files = sorted(codeblue.split(baton)[0])
    meta = (f'relay_of = "{root.name}"\nrelay_leg = 2\nbaton_source = "{source}"\n'
            f'baton_feature = "{base_grade["feature_passed"]}/{base_grade["feature_total"]}"\n'
            f'baton_files = {json.dumps(files)}\ninherited_feature_tests = {len(inherited)}\n')
    toml = toml.replace("[metadata]\n", "[metadata]\n" + meta, 1)
    toml = _set(toml, "fail_to_pass", str(len(missing)))
    toml = _set(toml, "pass_to_pass", str(len(set(p2p) | set(inherited))))
    (pkg / "task.toml").write_text(toml)
    head = ["> **Relay task, leg 2.** " + story + " Its unfinished work is already in the repository: the latest commit, tagged "
            f"`{TAG}`, touches {', '.join(f'`{f}`' for f in files)}.",
            f"> {len(inherited)} of the {len(f2p_all)} hidden checks for this feature already pass and must keep passing; "
            f"{len(missing)} do not pass yet. Read the previous work, keep what is right, and finish the feature below.", "", ""]
    (pkg / "instruction.md").write_text("\n".join(head) + (root / "instruction.md").read_text())
    if (pkg / "README.md").exists():
        (pkg / "README.md").write_text(f"# {relay_id}\n\nRelay leg 2 of `{root.name}` (baton: {source}). Validate:\n\n"
                                       f"```bash\nharbor run -p submission/relay/{relay_id} -a oracle -k 1 -o out/oracle --no-delete -y\n```\n")
    return pkg


def _set(toml: str, key: str, value: str) -> str:
    import re
    return re.sub(rf"(?m)^{key} = .*$", f"{key} = {value}", toml, count=1)


def stall_baton(info: dict, py: Path, root: Path, work: Path, noise: frozenset[str], log=print) -> tuple[str, dict] | None:
    """A stalled agent: it finished the first k hunks of the reference, then ran out of time. The first prefix (from
    the middle outwards) that keeps every existing test green and passes some — not all — feature tests."""
    ref = (root / "solution" / "feature.patch").read_text()
    headers, hunks = codeblue.split(ref)
    n = len(hunks)
    order = sorted(range(1, n), key=lambda k: (abs(k - n / 2), k))
    fallback = None
    for k in order[:5]:
        baton = codeblue.assemble(headers, hunks, list(range(k)))
        g = codeblue.grade(info, py, root, work, f"stall-{root.name}-{k}", baton, noise)
        log(f"  stall {root.name}: first {k}/{n} hunks → feature {g['feature_passed']}/{g['feature_total']}, {g['regressions']} regression(s)")
        if g["applies"] and g["regressions"] == 0 and g["feature_passed"] < g["feature_total"]:
            if g["feature_passed"] > 0:
                return baton, {**g, "hunks_done": k, "hunks_total": n}
            fallback = fallback or (baton, {**g, "hunks_done": k, "hunks_total": n})
    return fallback


def run(repo_url: str, ref: str, sub: Path, work: Path, only: list[str] | None = None, log=print) -> dict:
    t0 = time.time()
    info = pipeline.prepare(repo_url, ref, work, log)
    py = pipeline.environment(info, work, log)
    out_root = sub / "relay"
    shutil.rmtree(out_root, ignore_errors=True)
    out_root.mkdir(parents=True)
    cb = json.loads((sub / "evidence" / "codeblue.json").read_text()) if (sub / "evidence" / "codeblue.json").exists() else {"incidents": []}
    legs = []
    for root in sorted(p for p in (sub / "tasks").iterdir() if (p / "task.toml").exists() and (not only or p.name in only)):
        ctl = codeblue.grade(info, py, root, work, f"relay-control-{root.name}", (root / "solution" / "feature.patch").read_text())
        noise = frozenset(ctl["broken"])
        batons = []
        st = stall_baton(info, py, root, work, noise, log)
        if st:
            b, g = st
            batons.append(("stall", f"A previous agent finished {g['hunks_done']} of {g['hunks_total']} parts of this change and then ran out of time.", b, g))
        for inc in cb["incidents"]:
            sp = sub / "evidence" / "codeblue" / inc["id"] / "salvaged.patch"
            if inc["task_id"] == root.name and inc["after"].get("regressions") == 0 and inc["after"].get("missing_features") and sp.exists():
                b = sp.read_text()
                g = codeblue.grade(info, py, root, work, f"salvage-{inc['id']}", b, noise)
                if g["regressions"] == 0 and g["feature_passed"] < g["feature_total"]:
                    batons.append(("salvage", "A previous agent crashed into click's existing tests; Code Blue removed the damaging change and kept the rest.", b, g))
                break
        for source, story, baton, g in batons:
            rid = f"{root.name}-relay-{source}"
            remaining = remaining_patch(info, work, rid, root, baton)
            pkg = package(info, root, out_root, rid, source, story, baton, g, remaining)
            nop = relay_grade(info, py, pkg, work, f"{rid}-nop", baton, "", noise)
            oracle = relay_grade(info, py, pkg, work, f"{rid}-oracle", baton, remaining, noise)
            ok = nop["reward"] == 0.0 and oracle["reward"] == 1.0
            log(f"  relay {rid}: baton feature {g['feature_passed']}/{g['feature_total']} → leg 2 F2P {len(g['missing_features'])}; "
                f"pre-flight nop={nop['reward']} oracle={oracle['reward']} → {'OK' if ok else 'FAILED'}")
            if not ok:
                shutil.rmtree(pkg, ignore_errors=True)
            legs.append({"relay_id": rid, "task_id": root.name, "source": source, "story": story, "packaged": ok,
                         "baton": {"feature_passed": g["feature_passed"], "feature_total": g["feature_total"],
                                   "hunks_done": g.get("hunks_done"), "hunks_total": g.get("hunks_total"),
                                   "files": sorted(codeblue.split(baton)[0]), "lines": baton.count("\n+") },
                         "leg2": {"fail_to_pass": len(g["missing_features"]), "inherited": g["feature_passed"]},
                         "preflight": {"nop": nop, "oracle": oracle, "ok": ok}, "environment_noise": sorted(noise)})
    result = {"at": time.strftime("%Y-%m-%dT%H:%M:%S"), "repository": {k: info[k] for k in ("repo_url", "ref", "commit")},
              "legs": legs, "packaged": sum(x["packaged"] for x in legs), "seconds": round(time.time() - t0, 1)}
    (sub / "evidence" / "relay.json").write_text(json.dumps(result, indent=1))
    log(f"relay: {result['packaged']}/{len(legs)} leg-2 packages pass pre-flight in {result['seconds']}s")
    return result

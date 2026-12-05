"""One-shot difficulty check with a hosted model: one request per task, graded by the shipped verifier.

`python -m taskfactory oneshot --model nvidia/nemotron-3-ultra-550b-a55b:free`

Free hosted tiers allow very few requests (OpenRouter's free models: 50 a day without bought credits), and a normal
agent loop spends one request per step. So this check spends exactly one request per task: the model sees the task's
instruction.md and the whole of click's library source at the base commit (every file in src/click, so the request
does not hint which file to change) and answers once with search/replace edits. The edits are applied to a clean
checkout, turned into a patch and graded by the same tests/test.sh as Harbor's verifier (pipeline.verify): reward 0.0 if
any existing test breaks, otherwise the share of hidden feature tests that pass.

It measures single-shot difficulty (can a model write the feature without running anything?), not agent skill. The
key is read from the environment (OPENROUTER_API_KEY by default) and never written anywhere. Every request and answer is
kept in submission/evidence/agent-eval/oneshot/<model>/ so the result can be checked by hand.
"""
from __future__ import annotations

import json
import os
import re
import time
import urllib.error
import urllib.request
from pathlib import Path

from . import codeblue, pipeline

API = "https://openrouter.ai/api/v1/chat/completions"
SYSTEM = (
    "You are a senior Python engineer working on the click library. You cannot run code. Implement the requested "
    "change in click's library source (src/click only; do not write tests). Answer ONLY with edit blocks in this exact "
    "format, one block per change, and nothing else:\n\n"
    "src/click/<file>.py\n<<<<<<< SEARCH\n<exact lines copied from the current file>\n=======\n<replacement lines>\n"
    ">>>>>>> REPLACE\n\n"
    "The SEARCH text must match the current file exactly (including indentation) and occur once. Keep each SEARCH "
    "short but unique. To add code, SEARCH for nearby lines and repeat them in REPLACE with the new code added.")
BLOCK = re.compile(r"(?ms)^\s*`*\s*(src/click/[\w/]+\.py)\s*`*\s*\n<<<<<<< SEARCH\n(.*?)\n?=======\n(.*?)\n?>>>>>>> REPLACE")


def _slug(s: str) -> str:
    return re.sub(r"[^A-Za-z0-9._-]+", "-", s).strip("-")


def source_bundle(repo: Path) -> str:
    """Every library file at the base commit, in a stable order."""
    parts = []
    for f in sorted((repo / "src" / "click").glob("*.py")):
        rel = f.relative_to(repo).as_posix()
        parts.append(f"### {rel}\n```python\n{f.read_text()}\n```")
    return "\n\n".join(parts)


def ask(model: str, system: str, user: str, key: str, api: str = API, timeout: int = 900, log=print) -> dict:
    """One chat completion. Waits and retries on 429 (per-minute limit) up to 3 times; nothing else is retried."""
    body = json.dumps({"model": model, "temperature": 0, "messages": [{"role": "system", "content": system},
                                                                      {"role": "user", "content": user}]}).encode()
    for attempt in range(4):
        req = urllib.request.Request(api, data=body, method="POST", headers={
            "Authorization": f"Bearer {key}", "Content-Type": "application/json", "X-Title": "taskforge-oneshot"})
        t0 = time.time()
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                j = json.loads(r.read())
            if "error" in j:
                return {"ok": False, "error": str(j["error"])[:500], "seconds": round(time.time() - t0, 1)}
            msg = (j.get("choices") or [{}])[0].get("message") or {}
            return {"ok": True, "text": msg.get("content") or "", "usage": j.get("usage") or {},
                    "provider": j.get("provider"), "seconds": round(time.time() - t0, 1)}
        except urllib.error.HTTPError as e:
            detail = e.read().decode(errors="replace")[:500]
            if e.code == 429 and attempt < 3 and "per-day" not in detail and "daily" not in detail.lower() and "upstream" not in detail:
                wait = 65
                log(f"    429 (per-minute limit) — waiting {wait}s")
                time.sleep(wait)
                continue
            return {"ok": False, "error": f"HTTP {e.code}: {detail}", "seconds": round(time.time() - t0, 1)}
        except (urllib.error.URLError, TimeoutError) as e:
            return {"ok": False, "error": f"network: {e}", "seconds": round(time.time() - t0, 1)}
    return {"ok": False, "error": "rate limited", "seconds": 0}


def apply_blocks(text: str, wt: Path) -> dict:
    """Apply search/replace blocks to a checkout. Exact match first, then a match that ignores trailing spaces."""
    blocks = BLOCK.findall(text)
    applied, failed = 0, []
    for rel, search, replace in blocks:
        f = wt / rel
        if not f.exists() or ".." in rel:
            failed.append(f"{rel}: no such file")
            continue
        src = f.read_text()
        if search and src.count(search) == 1:
            f.write_text(src.replace(search, replace, 1))
            applied += 1
            continue
        norm = lambda s: "\n".join(line.rstrip() for line in s.split("\n"))
        if search and norm(src).count(norm(search)) == 1:
            f.write_text(norm(src).replace(norm(search), replace, 1))
            applied += 1
            continue
        failed.append(f"{rel}: SEARCH text found {src.count(search) if search else 0}x")
    return {"blocks": len(blocks), "applied": applied, "failed": failed}


def run(repo_url: str, ref: str, tasks_dir: Path, out: Path, work: Path, model: str, key_env: str = "OPENROUTER_API_KEY",
        only: list[str] | None = None, max_requests: int = 20, log=print) -> dict:
    key = os.environ.get(key_env, "").strip()
    if not key:
        raise SystemExit(f"{key_env} is not set. Put the key in your environment; it is never stored by TaskForge.")
    t0 = time.time()
    info = pipeline.prepare(repo_url, ref, work, log)
    py = pipeline.environment(info, work, log)
    repo = Path(info["path"])
    bundle = source_bundle(repo)
    ev = out / "agent-eval"
    raw = ev / "oneshot" / _slug(model)
    raw.mkdir(parents=True, exist_ok=True)
    roots = [p for p in sorted(tasks_dir.iterdir()) if (p / "task.toml").exists() and (not only or p.name in only)]
    rows, used = [], 0
    for root in roots:
        if used >= max_requests:
            log(f"  {root.name}: skipped — request budget ({max_requests}) used up")
            rows.append({"task_id": root.name, "skipped": "request budget"})
            continue
        control = codeblue.grade(info, py, root, work, f"oneshot-control-{root.name}",
                                 (root / "solution" / "feature.patch").read_text())
        noise = frozenset(control["broken"])
        user = (f"# Task\n\n{(root / 'instruction.md').read_text()}\n\n# click library source (base commit "
                f"{info['commit'][:12]})\n\n{bundle}\n\nAnswer with edit blocks only.")
        log(f"  {root.name}: asking {model} ({len(user) // 1000}k characters) …")
        r = ask(model, SYSTEM, user, key, log=log)
        used += 1
        row = {"task_id": root.name, "seconds": r["seconds"], "usage": r.get("usage", {}), "provider": r.get("provider"),
               "control_reward": control["reward"], "environment_noise": sorted(noise)}
        (raw / f"{root.name}.md").write_text(r.get("text") or f"(no answer: {r.get('error')})\n")
        if not r["ok"]:
            row.update(error=r["error"], reward=0.0, feature_passed=0, feature_total=control["feature_total"], regressions=None)
            log(f"    error: {r['error'][:160]}")
            rows.append(row)
            if "HTTP 429" in r["error"] or "HTTP 401" in r["error"] or "HTTP 402" in r["error"]:
                log("    stopping: rate limit or key problem")
                break
            continue
        wt = pipeline.worktree(repo, info["commit"], work / f"wt-oneshot-{root.name}")
        a = apply_blocks(r["text"], wt)
        patch = pipeline.sh(["git", "diff", "--no-color", "--", "src/click"], cwd=wt).stdout
        pipeline.sh(["git", "worktree", "remove", "--force", str(wt)], cwd=repo, check=False)
        (raw / f"{root.name}.patch").write_text(patch)
        g = codeblue.grade(info, py, root, work, f"oneshot-{root.name}", patch, noise)
        row.update(edits=a, reward=g["reward"], feature_passed=g["feature_passed"], feature_total=g["feature_total"],
                   regressions=g["regressions"], broken=g["broken"][:10], patch_lines=patch.count("\n+") + patch.count("\n-"))
        log(f"    {a['applied']}/{a['blocks']} edits applied · reward {g['reward']} · feature {g['feature_passed']}/"
            f"{g['feature_total']} · regressions {g['regressions']}")
        rows.append(row)
    graded = [x for x in rows if "reward" in x and not x.get("error")]
    result = {"kind": "one-shot", "model": model, "api": "openrouter", "at": time.strftime("%Y-%m-%dT%H:%M:%S"),
              "repository": {k: info[k] for k in ("repo_url", "ref", "commit")}, "requests": used,
              "tasks": rows, "graded": len(graded), "solved": sum(x["reward"] == 1.0 for x in graded),
              "partial": sum(0 < x["reward"] < 1 for x in graded), "mean_reward": round(sum(x["reward"] for x in graded) / len(graded), 3) if graded else None,
              "seconds": round(time.time() - t0, 1)}
    (ev / f"oneshot__{_slug(model)}.json").write_text(json.dumps(result, indent=1))
    log(f"oneshot {model}: {result['solved']} solved, {result['partial']} partial of {result['graded']} graded · mean reward "
        f"{result['mean_reward']} · {used} request(s) in {result['seconds']}s")
    return result

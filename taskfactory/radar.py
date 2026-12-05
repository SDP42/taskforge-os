"""Novelty Radar — keeps watching upstream after the tasks ship.

The guide requires that a generated feature does not already exist upstream. The pipeline checks that once, at
generation time. Upstream keeps moving, so the radar re-checks every shipped task against the newest upstream:

  storm   a task's novelty symbols now appear in upstream code (a release tag, `main` or another upstream branch):
          the feature has shipped upstream and the task is no longer novel
  drift   no collision, but the reference solution no longer applies cleanly to upstream `main` (the task is pinned
          to its base commit, so it stays valid — this is an early warning that the code around it is moving)
  clear   neither

For each task it also measures upstream activity near it: commits since the base commit that touched the files its
solution edits. A storm drill rehearses the response without waiting for a real one: it commits the task's own
reference solution on a local, clearly labelled drill ref ("upstream ships the feature"), confirms the radar catches it,
quarantines the task, checks the submission still meets the guide (≥ 5 distinct tasks) and picks a validated stand-in
whose symbols are clear. Git only — no tests are run, so it is cheap.

  python -m taskfactory radar              # live scan + a storm drill for every task
  python -m taskfactory radar --no-drill
"""
from __future__ import annotations

import json
import shutil
import time
from pathlib import Path

from . import blueprints, pipeline

GUIDE_MIN_TASKS = 5


def _bp_for(task_id: str):
    """The blueprint a package came from: the longest slug that prefixes its id (click-<slug>[-variant])."""
    name = task_id.removeprefix("click-")
    cands = [bp for bp in blueprints.BLUEPRINTS if name == bp.slug or name.startswith(bp.slug + "-")]
    return max(cands, key=lambda b: len(b.slug)) if cands else None


def _files(patch: str) -> list[str]:
    return sorted({ln.split(" b/", 1)[-1] for ln in patch.splitlines() if ln.startswith("diff --git ")})


def _git(repo: Path, *args: str, check: bool = False) -> str:
    return pipeline.sh(["git", *args], cwd=repo, check=check).stdout


def _grep(repo: Path, ref: str, patterns: list[str]) -> list[dict]:
    hits = []
    for pat in patterns:
        out = pipeline.git_grep(repo, pat, ref).stdout
        for ln in out.splitlines()[:6]:
            parts = ln.split(":", 3)    # ref:file:line:text
            if len(parts) == 4:
                hits.append({"symbol": pat, "file": parts[1], "line": int(parts[2]), "text": parts[3].strip()[:140]})
    return hits


def upstream_refs(repo: Path, base: str) -> list[dict]:
    """Every upstream ref that is newer than the base: release tags that contain it, origin/main, other origin branches."""
    refs = []
    for t in _git(repo, "tag", "--contains", base).split():
        if _git(repo, "rev-parse", t + "^{commit}").strip() != base:
            refs.append({"ref": t, "kind": "release"})
    for r in _git(repo, "for-each-ref", "--format=%(refname:short)", "refs/remotes/origin").split():
        if r in ("origin", "origin/HEAD"):
            continue
        refs.append({"ref": r, "kind": "main" if r == "origin/main" else "branch"})
    for r in refs:
        r["sha"] = _git(repo, "rev-parse", r["ref"] + "^{commit}").strip()
        r["date"] = _git(repo, "log", "-1", "--format=%cI", r["sha"]).strip()
        r["ahead"] = int((_git(repo, "rev-list", "--count", f"{base}..{r['sha']}").strip() or 0))
    return refs


def scan_task(repo: Path, base: str, root: Path, refs: list[dict], main_wt: Path | None) -> dict:
    bp = _bp_for(root.name)
    patch = (root / "solution" / "feature.patch").read_text()
    files = _files(patch)
    storms = []
    for r in refs:
        if not r["ahead"]:
            continue
        hits = _grep(repo, r["sha"], bp.symbols if bp else [])
        if hits:
            introduced = _git(repo, "log", "-1", "--format=%h %cI %s", "-S", hits[0]["text"][:60], f"{base}..{r['sha']}", "--", hits[0]["file"]).strip()
            storms.append({"ref": r["ref"], "kind": r["kind"], "hits": hits, "introduced_by": introduced or None})
    touches = [ln for ln in _git(repo, "log", "--format=%h|%cI|%s", f"{base}..origin/main", "--", *files).splitlines() if ln]
    applies = None
    if main_wt is not None:
        p = pipeline.sh(["git", "apply", "--check", str(root / "solution" / "feature.patch")], cwd=main_wt, check=False)
        applies = p.returncode == 0
    status = "storm" if storms else "drift" if applies is False else "clear"
    return {"task_id": root.name, "blueprint": bp.slug if bp else None, "family": bp.family if bp else None,
            "symbols": bp.symbols if bp else [], "files": files, "status": status, "storms": storms,
            "upstream_touches": len(touches), "recent_touches": [dict(zip(("sha", "date", "subject"), t.split("|", 2))) for t in touches[:5]],
            "applies_on_main": applies}


def drill(repo: Path, base: str, info_main: str, root: Path, pool: list[Path], shipped: list[dict], log=print) -> dict:
    """Storm drill: 'upstream ships this task's feature' on a local, labelled ref; the radar must catch it, quarantine the
    task and pick a stand-in whose symbols stay clear."""
    t0 = time.time()
    bp = _bp_for(root.name)
    work = Path(repo).parent / f"wt-radar-drill-{root.name}"
    on = info_main
    wt = pipeline.worktree(repo, on, work)
    if pipeline.sh(["git", "apply", str(root / "solution" / "feature.patch")], cwd=wt, check=False).returncode != 0:
        on = base                                         # the patch no longer applies on main: ship it on the base instead
        wt = pipeline.worktree(repo, on, work)
        pipeline.sh(["git", "apply", str(root / "solution" / "feature.patch")], cwd=wt)
    pipeline.sh(["git", "add", "-A"], cwd=wt)
    pipeline.sh(["git", "-c", "user.name=radar-drill", "-c", "user.email=drill@taskforge.local", "commit", "-q", "-m",
                 f"DRILL (not real): upstream ships {root.name}"], cwd=wt)
    sha = _git(wt, "rev-parse", "HEAD").strip()
    ref = f"refs/radar-drill/{root.name}"
    _git(repo, "update-ref", ref, sha)
    pipeline.sh(["git", "worktree", "remove", "--force", str(wt)], cwd=repo, check=False)
    hits = _grep(repo, ref, bp.symbols)
    caught = bool(hits)
    remaining = [t for t in shipped if t["task_id"] != root.name]
    fams = {t["family"] for t in remaining}
    standin = None
    for cand in pool:                                     # validated packages not in the submission (variants), in order
        cbp = _bp_for(cand.name)
        if not cbp or cbp.slug == bp.slug:
            continue                                      # same blueprint = same public API = same storm
        if _grep(repo, ref, cbp.symbols):
            continue
        standin = {"task_id": cand.name, "blueprint": cbp.slug, "family": cbp.family, "symbols_clear": True}
        break
    _git(repo, "update-ref", "-d", ref)
    after = len(remaining) + (1 if standin else 0)
    log(f"  drill {root.name}: {'caught' if caught else 'MISSED'} ({len(hits)} hit(s)) → quarantined; stand-in "
        f"{standin['task_id'] if standin else 'none'}; {after} tasks remain (guide needs ≥ {GUIDE_MIN_TASKS})")
    return {"task_id": root.name, "drill_ref": ref, "drill_commit": sha[:12], "shipped_on": "main" if on == info_main else "base",
            "caught": caught, "hits": hits, "quarantined": caught, "standin": standin,
            "tasks_after": after, "families_after": len(fams | ({standin["family"]} if standin else set())),
            "meets_guide": after >= GUIDE_MIN_TASKS, "seconds": round(time.time() - t0, 2)}


def run(repo_url: str, ref: str, sub: Path, work: Path, do_drill: bool = True, log=print) -> dict:
    t0 = time.time()
    info = pipeline.prepare(repo_url, ref, work, log)
    repo, base = Path(info["path"]), info["commit"]
    refs = upstream_refs(repo, base)
    main = next((r for r in refs if r["ref"] == "origin/main"), None)
    main_wt = pipeline.worktree(repo, main["sha"], work / "wt-radar-main") if main else None
    tasks = sorted(p for p in (sub / "tasks").iterdir() if (p / "task.toml").exists())
    pool = sorted(p for p in (sub / "variants").iterdir() if (p / "task.toml").exists()) if (sub / "variants").exists() else []
    scans = [scan_task(repo, base, t, refs, main_wt) for t in tasks]
    for s in scans:
        log(f"  {s['status']:<5} {s['task_id']}: {s['upstream_touches']} upstream commit(s) touched its files; "
            f"applies on main: {s['applies_on_main']}")
    if main_wt:
        pipeline.sh(["git", "worktree", "remove", "--force", str(main_wt)], cwd=repo, check=False)
        shutil.rmtree(main_wt, ignore_errors=True)
    drills = [drill(repo, base, main["sha"] if main else base, t, pool, scans, log) for t in tasks] if do_drill else []
    out = {"at": time.strftime("%Y-%m-%dT%H:%M:%S"), "repository": {k: info[k] for k in ("repo_url", "ref", "commit")},
           "upstream": {"main": main, "refs": refs, "fetched_at": time.strftime("%Y-%m-%dT%H:%M:%S")},
           "tasks": scans, "storms": sum(s["status"] == "storm" for s in scans), "drifting": sum(s["status"] == "drift" for s in scans),
           "clear": sum(s["status"] == "clear" for s in scans), "drills": drills,
           "drills_caught": sum(d["caught"] for d in drills), "seconds": round(time.time() - t0, 1)}
    (sub / "evidence").mkdir(parents=True, exist_ok=True)
    (sub / "evidence" / "radar.json").write_text(json.dumps(out, indent=1))
    log(f"radar: {out['clear']} clear · {out['drifting']} drifting · {out['storms']} storm(s); drills caught "
        f"{out['drills_caught']}/{len(drills)} in {out['seconds']}s")
    return out


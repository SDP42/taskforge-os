"""Code Blue — emergency response for a coding agent that crashed into click's existing tests.

The guide's reward rule is strict: one broken PASS_TO_PASS test and the whole attempt scores 0.0, however much of the
feature was done. Code Blue treats that as an accident on the road and answers it like a fleet SOS:

  SOS        grade the agent's patch exactly as the judge container does (tests/test.sh, separate checkout) and name the
             existing tests it broke
  ambulance  split the patch into hunks and re-grade it with each hunk left out, to find the hunk(s) that caused the
             crash (greedy: drop the hunk whose removal removes the most regressions, repeat until none are left)
  backup     re-grade what is left — the salvaged work — and write a handover brief for a second agent: what already
             works and must be kept, the culprit hunk(s) and the tests they broke, and the feature tests still to deliver

Every number comes from a real grading run; nothing is estimated. Drills build realistic crashed patches for each shipped
task from its reference solution (labelled as drills), and `--patch` answers a real agent's agent.patch the same way:

  python -m taskfactory codeblue                                  # drills on every shipped task
  python -m taskfactory codeblue --only click-option-conflicts-env
  python -m taskfactory codeblue --task click-option-conflicts-env --patch path/to/agent.patch
"""
from __future__ import annotations

import ast
import json
import random
import re
import shutil
import subprocess
import time
import zlib
from dataclasses import dataclass, field
from pathlib import Path

from . import pipeline

DRILLS = {
    "collateral": "The feature is finished, but the agent also changed unrelated click code further down the same file.",
    "entangled": "The agent changed an existing line right next to its feature code, so the damage sits inside a feature hunk.",
}


# ---------------------------------------------------------------------------------------------------------- patches
@dataclass
class Hunk:
    file: str
    header: str                      # the "@@ -a,b +c,d @@ context" line
    lines: list[str] = field(default_factory=list)

    @property
    def added(self) -> int:
        return sum(1 for ln in self.lines if ln.startswith("+"))

    @property
    def removed(self) -> int:
        return sum(1 for ln in self.lines if ln.startswith("-"))

    def summary(self) -> str:
        ctx = self.header.split("@@")[-1].strip()
        first = next((ln[1:].strip() for ln in self.lines if ln[:1] in "+-" and ln[1:].strip()), "")
        return f"{self.file}{' · ' + ctx if ctx else ''} — {first[:90]}"

    def text(self) -> str:
        return "\n".join([self.header, *self.lines])


def split(patch: str) -> tuple[dict[str, list[str]], list[Hunk]]:
    """A git patch → per-file headers and an ordered list of hunks (binary diffs stay whole, as one pseudo-hunk)."""
    headers: dict[str, list[str]] = {}
    hunks: list[Hunk] = []
    cur_file, cur = None, None
    for ln in patch.splitlines():
        if ln.startswith("diff --git "):
            cur_file = ln.split(" b/", 1)[-1]
            headers[cur_file] = [ln]
            cur = None
        elif cur_file is None:
            continue
        elif ln.startswith("@@"):
            cur = Hunk(cur_file, ln)
            hunks.append(cur)
        elif cur is None:
            headers[cur_file].append(ln)
        else:
            cur.lines.append(ln)
    for f, h in headers.items():                       # a file without text hunks (binary, mode change): keep it whole
        if not any(x.file == f for x in hunks) and len(h) > 1:
            hunks.append(Hunk(f, "", []))
    return headers, hunks


def assemble(headers: dict[str, list[str]], hunks: list[Hunk], keep: list[int]) -> str:
    """Rebuild a patch from the kept hunks, file by file, in the original order (git apply tolerates the offsets)."""
    out: list[str] = []
    for f, head in headers.items():
        mine = [hunks[i] for i in keep if hunks[i].file == f]
        if not mine:
            continue
        out += head
        for h in mine:
            if h.header:
                out += [h.header, *h.lines]
    return ("\n".join(out) + "\n") if out else ""


# ---------------------------------------------------------------------------------------------------------- grading
def grade(info: dict, py: Path, root: Path, work: Path, name: str, patch: str, noise: frozenset[str] = frozenset()) -> dict:
    """pipeline.verify (the shipped tests/test.sh against a clean checkout) plus the failing test names from grading.json.
    `noise`: existing tests that fail even for the reference solution in THIS environment (the control run, e.g. a
    filesystem test on macOS). They are reported, not counted; in the Linux judge container the set is empty."""
    if not patch.strip():
        patch = ""
    r = pipeline.verify(info, py, root, work, name, patch)
    g = work / f"logs-{name}" / "verifier" / "grading.json"
    applies = g.exists()
    out = {"reward": r["reward"], "applies": applies, "feature_passed": 0, "feature_total": 0, "regressions": None,
           "broken": [], "missing_features": []}
    if applies:
        j = json.loads(g.read_text())
        broken = sorted(set(j["pass_to_pass"]["failing"]) - noise)
        fp, ft = j["fail_to_pass"]["passed"], j["fail_to_pass"]["total"]
        out.update(feature_passed=fp, feature_total=ft, regressions=len(broken), broken=broken,
                   missing_features=sorted(j["fail_to_pass"]["failing"]))
        if noise:   # the guide's rule, applied to the tests that are real in this environment
            out["reward"] = 0.0 if broken else round(fp / ft, 6) if ft else 0.0
    shutil.rmtree(work / f"logs-{name}", ignore_errors=True)
    return out


def respond(info: dict, py: Path, root: Path, work: Path, patch: str, name: str, log=print, noise: frozenset[str] = frozenset()) -> dict:
    """SOS → triage → salvage → handover, as a timeline of real grading runs."""
    t0 = time.time()
    events: list[dict] = []

    def ev(kind: str, **kw):
        events.append({"t": round(time.time() - t0, 2), "kind": kind, **kw})

    first = grade(info, py, root, work, f"{name}-sos", patch, noise)
    headers, hunks = split(patch)
    ev("sos", reward=first["reward"], feature=f"{first['feature_passed']}/{first['feature_total']}",
       regressions=first["regressions"], broken=first["broken"][:12], hunks=len(hunks))
    log(f"  SOS {name}: reward {first['reward']} · {first['regressions']} existing test(s) broken · {len(hunks)} hunk(s)")
    result = {"name": name, "hunks": [{"i": i, "file": h.file, "summary": h.summary(), "added": h.added, "removed": h.removed,
                                       "diff": h.text()[:2400]} for i, h in enumerate(hunks)],
              "before": first, "culprits": [], "events": events}
    if not first["applies"] or not first["regressions"]:
        ev("stand-down", reason="patch does not apply" if not first["applies"] else "no regression crash: nothing to rescue")
        result.update(after=first, salvaged_patch=patch, brief=None, seconds=round(time.time() - t0, 1))
        return result

    keep = list(range(len(hunks)))
    current, scans = first, 0
    while current["regressions"] and len(keep) > 1:
        best = None
        for i in keep:
            trial = assemble(headers, hunks, [k for k in keep if k != i])
            r = grade(info, py, root, work, f"{name}-scan{scans}", trial, noise)
            scans += 1
            ev("scan", hunk=i, applies=r["applies"], regressions=r["regressions"],
               feature=f"{r['feature_passed']}/{r['feature_total']}", reward=r["reward"])
            score = (r["regressions"] if r["applies"] else 10 ** 9, -r["feature_passed"])
            if best is None or score < best[0]:
                best = (score, i, r)
        if best[0][0] >= current["regressions"]:
            ev("no-single-culprit", note="no single hunk removal reduces the regressions")
            break
        _, i, current = best
        keep.remove(i)
        cleared = sorted(set(first["broken"]) - set(current["broken"]))
        result["culprits"].append({"i": i, "summary": hunks[i].summary(), "cleared": cleared[:12], "cleared_count": len(cleared)})
        ev("culprit", hunk=i, summary=hunks[i].summary(), regressions_left=current["regressions"])
        log(f"  culprit hunk {i}: {hunks[i].summary()} → {current['regressions']} regression(s) left")

    salvaged = assemble(headers, hunks, keep)
    ev("salvage", reward=current["reward"], feature=f"{current['feature_passed']}/{current['feature_total']}",
       regressions=current["regressions"], kept=len(keep))
    brief = handover(root.name, first, current, [hunks[c["i"]] for c in result["culprits"]], [hunks[k] for k in keep], result["culprits"])
    ev("handover", missing=len(current["missing_features"]), done=not current["missing_features"] and not current["regressions"])
    log(f"  salvage {name}: reward {first['reward']} → {current['reward']} ({scans} scan runs, {round(time.time() - t0)}s)")
    result.update(after=current, kept=keep, scans=scans, salvaged_patch=salvaged, brief=brief, seconds=round(time.time() - t0, 1))
    return result


def handover(task: str, before: dict, after: dict, culprits: list[Hunk], kept: list[Hunk], cinfo: list[dict]) -> str:
    """The brief a second agent gets: keep this, don't repeat that, deliver the rest."""
    L = [f"# Handover brief — `{task}`", "",
         f"The first attempt crashed: **{before['regressions']} existing click test(s) broke**, so the reward rule scored it "
         f"**{before['reward']}** even though {before['feature_passed']}/{before['feature_total']} feature tests passed.",
         f"Code Blue removed {len(culprits)} culprit hunk(s) and re-graded the rest: reward **{after['reward']}** "
         f"({after['feature_passed']}/{after['feature_total']} feature tests, {after['regressions']} regressions).", "",
         "## Start from", "", "`git apply salvaged.patch` — it already passes these checks. Then finish the task in `instruction.md`.", "",
         "## Keep (already working)", ""]
    L += [f"- {h.summary()}" for h in kept] or ["- nothing"]
    L += ["", "## Do not repeat", ""]
    for h, c in zip(culprits, cinfo):
        L += [f"- {h.summary()}", f"  broke {c['cleared_count']} test(s), e.g. " + ", ".join(f"`{t}`" for t in c["cleared"][:3]), "",
              "```diff", h.text()[:1500], "```", ""]
    L += ["## Still to deliver", ""]
    L += [f"- `{t}`" for t in after["missing_features"]] or ["- nothing: the salvaged work completes the task"]
    if after["regressions"]:
        L += ["", f"Warning: {after['regressions']} regression(s) remain; no single hunk could be removed to clear them."]
    return "\n".join(L) + "\n"


# ---------------------------------------------------------------------------------------------------------- drills
def _added_lines(patch: str, file: str) -> set[int]:
    """1-based line numbers, in the new file, that the patch adds."""
    out, n, in_file = set(), 0, False
    for ln in patch.splitlines():
        if ln.startswith("diff --git "):
            in_file = ln.split(" b/", 1)[-1] == file
        elif in_file and ln.startswith("@@"):
            n = int(re.search(r"\+(\d+)", ln).group(1))
        elif in_file and n:
            if ln.startswith("+") and not ln.startswith("+++"):
                out.add(n); n += 1
            elif ln.startswith(" "):
                n += 1
    return out


def _candidates(src: str, added: set[int], kind: str) -> list[tuple[int, str, str]]:
    """Single-token mutations of EXISTING lines (never the reference's own): far from the feature (collateral) or right
    next to it (entangled)."""
    lines = src.splitlines()
    strings: set[int] = set()
    for node in ast.walk(ast.parse(src)):
        if isinstance(node, ast.Constant) and isinstance(node.value, str) and node.end_lineno and node.end_lineno > node.lineno:
            strings.update(range(node.lineno, node.end_lineno + 1))
    out = []
    for no, line in enumerate(lines, 1):
        if no in added or no in strings or len(line) - len(line.lstrip()) < 8:
            continue
        code = line.split("#", 1)[0]
        if not code.strip() or code.strip().startswith(('"', "'")):
            continue
        dist = min((abs(no - a) for a in added), default=10 ** 6)
        if (kind == "collateral" and dist < 12) or (kind == "entangled" and not 1 <= dist <= 2):
            continue
        for pat, rep in pipeline.MUTATORS:
            for m in re.finditer(pat, code):
                r = str(int(m.group(1)) + 1) if rep is None else rep
                mutated = line[: m.start()] + r + line[m.end():]
                if mutated == line:
                    continue
                trial = "\n".join(lines[: no - 1] + [mutated] + lines[no:]) + "\n"
                try:
                    ast.parse(trial)
                except SyntaxError:
                    continue
                out.append((no, f"{m.group(0).strip()} → {r.strip() or '∅'}", trial))
    return out


def drill(info: dict, py: Path, root: Path, work: Path, kind: str, seed: int, attempts: int, log=print, noise: frozenset[str] = frozenset()) -> dict | None:
    """Build a crashed agent patch for a shipped task: its reference solution plus one damaging edit of existing code."""
    ref = (root / "solution" / "feature.patch").read_text()
    files = [f for f in split(ref)[0] if f.endswith(".py") and not f.startswith("tests/")]
    rng = random.Random(seed + zlib.crc32(f"{root.name}:{kind}".encode()))
    tried = 0
    for f in sorted(files, key=lambda x: (x != files[0], x)):
        wt = pipeline.worktree(Path(info["path"]), info["commit"], work / f"wt-drill-{root.name}")
        subprocess.run(["git", "apply", "--whitespace=nowarn", str(root / "solution" / "feature.patch")], cwd=wt, check=True)
        src = (wt / f).read_text()
        subprocess.run(["git", "worktree", "remove", "--force", str(wt)], cwd=info["path"], check=False, capture_output=True)
        cands = _candidates(src, _added_lines(ref, f), kind)
        rng.shuffle(cands)
        for line_no, mutation, mutated in cands:
            if tried >= attempts:
                return None
            tried += 1

            def edit(app: Path, mutated=mutated, f=f):
                subprocess.run(["git", "apply", "--whitespace=nowarn", str(root / "solution" / "feature.patch")], cwd=app, check=True)
                (app / f).write_text(mutated)

            patch = pipeline.agent_attempt(info, work, f"drill-{root.name}-{kind}", edit)
            g = grade(info, py, root, work, f"drill-{root.name}-{kind}-probe", patch, noise)
            log(f"  drill {kind} {root.name}: {f}:{line_no} {mutation} → {g['regressions']} regression(s)")
            if g["applies"] and g["regressions"]:
                return {"kind": kind, "story": DRILLS[kind], "file": f, "line": line_no, "mutation": mutation, "patch": patch}
    return None


# ---------------------------------------------------------------------------------------------------------- run
def run(repo_url: str, ref: str, tasks_dir: Path, out: Path, work: Path, only: list[str] | None = None, seed: int = 42,
        attempts: int = 8, kinds: tuple[str, ...] = ("collateral", "entangled"), patch_file: Path | None = None,
        task: str | None = None, label: str | None = None, log=print) -> dict:
    t0 = time.time()
    info = pipeline.prepare(repo_url, ref, work, log)
    py = pipeline.environment(info, work, log)
    ev_dir = out / "codeblue"
    incidents = []
    controls: dict[str, dict] = {}

    def control(root: Path) -> frozenset[str]:
        """Grade the task's own reference solution here: whatever it breaks is this environment, not the agent."""
        if root.name not in controls:
            c = grade(info, py, root, work, f"control-{root.name}", (root / "solution" / "feature.patch").read_text())
            controls[root.name] = {"reward": c["reward"], "feature": f"{c['feature_passed']}/{c['feature_total']}", "noise": frozenset(c["broken"])}
            log(f"  control {root.name}: reference reward {c['reward']}" + (f" · environment noise: {sorted(c['broken'])}" if c["broken"] else " · no environment noise"))
        return controls[root.name]["noise"]

    if patch_file:
        roots = [tasks_dir / task]
        control(roots[0])
        kind = re.sub(r"[^a-z0-9-]+", "-", (label or "agent").lower()).strip("-") or "agent"
        jobs = [(roots[0], {"kind": kind, "story": f"A real patch from {label or 'an agent'} ({patch_file.name}), not a drill.",
                            "patch": patch_file.read_text(), "real": True})]
    else:
        roots = [p for p in sorted(tasks_dir.iterdir()) if (p / "task.toml").exists() and (not only or p.name in only)]
        jobs = []
        for root in roots:
            noise = control(root)
            for k in kinds:
                d = drill(info, py, root, work, k, seed, attempts, log, noise)
                if d:
                    jobs.append((root, d))
                else:
                    log(f"  drill {k} {root.name}: no damaging edit found in {attempts} tries — skipped")
    for root, d in jobs:
        name = f"{root.name}-{d['kind']}"
        r = respond(info, py, root, work, d["patch"], name, log, controls[root.name]["noise"])
        folder = ev_dir / name
        shutil.rmtree(folder, ignore_errors=True)
        folder.mkdir(parents=True)
        (folder / "agent.patch").write_text(d["patch"])
        (folder / "salvaged.patch").write_text(r["salvaged_patch"])
        if r["brief"]:
            (folder / "handover.md").write_text(r["brief"])
        ctl = controls[root.name]
        incidents.append({"id": name, "task_id": root.name, "drill": {k: v for k, v in d.items() if k != "patch"},
                          "control": {"reference_reward": ctl["reward"], "feature": ctl["feature"], "environment_noise": sorted(ctl["noise"])},
                          **{k: v for k, v in r.items() if k not in ("salvaged_patch",)}})
    old = out / "codeblue.json"
    if (only or patch_file) and old.exists():   # a partial run adds to the evidence instead of replacing it
        mine = {i["id"] for i in incidents}
        incidents = [i for i in json.loads(old.read_text())["incidents"] if i["id"] not in mine] + incidents
        for i in incidents:
            n = i.get("control", {}).get("environment_noise") or []
            controls.setdefault(i["task_id"], {"noise": frozenset(n)})
    rescued = [i for i in incidents if i["before"]["regressions"] and i["after"]["regressions"] == 0]
    summary = {"at": time.strftime("%Y-%m-%dT%H:%M:%S"), "repository": {k: info[k] for k in ("repo_url", "ref", "commit")},
               "seed": seed, "incidents": incidents, "crashes": sum(1 for i in incidents if i["before"]["regressions"]),
               "rescued": len(rescued), "environment_noise": sorted({t for c in controls.values() for t in c["noise"]}),
               "reward_recovered": round(sum((i["after"]["reward"] or 0) - (i["before"]["reward"] or 0) for i in rescued), 4),
               "seconds": round(time.time() - t0, 1)}
    out.mkdir(parents=True, exist_ok=True)
    (out / "codeblue.json").write_text(json.dumps(summary, indent=1))
    log(f"codeblue: {summary['rescued']}/{summary['crashes']} crashes rescued, reward recovered {summary['reward_recovered']} "
        f"in {summary['seconds']}s")
    return summary

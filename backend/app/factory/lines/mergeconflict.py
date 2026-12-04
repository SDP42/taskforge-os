"""N14 Merge-Conflict Dojo — resolve a real git conflict so BOTH branches' fixes survive.

Construction (seeded, real git):
  base   = original module with two bugs planted on adjacent lines (single-token mutations)
  ours   = base with bug #1 fixed      (branch fix/<first>)
  theirs = base with bug #2 fixed      (branch hotfix/<second>)
  starter = `git merge-file ours base theirs` → a file with conflict markers (does not even import)
  solution = the original module (both fixes)
Extra check: resolving by taking only one side must still fail the tests — so the task really needs both changes.
"""
from __future__ import annotations

import random

from app.config import DEPARTMENTS
from app.factory.candidate import Candidate
from app.factory.lines.mutation import apply_edit, find_edits
from app.factory.sandbox import run_tests
from app.factory.scanner import scan_department
from app.factory.swarm import merge3

LINE = "merge-conflict"
AUTHORS = ["Priya", "Arjun", "Meera", "Kabir", "Ananya", "Rohan"]


def _pairs(src: str):
    edits = [e for e in find_edits(src, 1, len(src.splitlines())) if e.operator in ("cmp_flip", "arith_swap", "const_shift", "logic_swap")]
    for a in edits:
        for b in edits:
            if a.line < b.line <= a.line + 1:
                yield a, b


def _breaks(department: str, path: str, src: str) -> bool:
    return not run_tests(department, {path: src}).ok


def candidates(seed: int = 42, n: int = 3) -> list[Candidate]:
    rng = random.Random(f"merge:{seed}")
    depts = sorted(DEPARTMENTS)
    rng.shuffle(depts)
    out: list[Candidate] = []
    for d in depts:
        if len(out) >= n:
            break
        mods = sorted({f.module for f in scan_department(d)})
        rng.shuffle(mods)
        for mod in mods:
            orig = (DEPARTMENTS[d].root / mod).read_text(encoding="utf-8")
            pairs = list(_pairs(orig))
            rng.shuffle(pairs)
            for a, b in pairs[:12]:
                if a.operator == "const_shift" or b.operator == "const_shift":
                    for e in (a, b):
                        if e.operator == "const_shift":
                            try:
                                v = float(e.original)
                                e.replacement = repr(int(v) + 1) if e.original.lstrip("-").isdigit() else repr(round(v * 1.1, 4))
                            except ValueError:
                                continue
                try:
                    with_b = apply_edit(orig, b)
                    base = apply_edit(with_b, a)          # both bugs (a and b are on different lines)
                    ours = with_b                          # fix a  → only bug b left
                    theirs = apply_edit(orig, a)           # fix b  → only bug a left
                except (IndexError, ValueError):
                    continue
                who1, who2 = rng.sample(AUTHORS, 2)
                fn = next((f.name for f in scan_department(d) if f.module == mod and f.lineno <= a.line <= f.end_lineno), mod)
                short = fn.split(".")[-1]
                merged, conflicts = merge3(ours, base, theirs, (f"fix/{short}-{who1.lower()}", "merge-base", f"hotfix/{short}-{who2.lower()}"))
                if not conflicts or not _breaks(d, mod, ours) or not _breaks(d, mod, theirs):
                    continue
                body = (f"`git merge hotfix/{fn.split('.')[-1]}-{who2.lower()}` into `fix/{fn.split('.')[-1]}-{who1.lower()}` stopped with a conflict in `{mod}`.\n\n"
                        f"- **{who1}'s branch** fixed the `{a.replacement}` → `{a.original}` bug on line {a.line}.\n"
                        f"- **{who2}'s branch** fixed the `{b.replacement}` → `{b.original}` bug on line {b.line}.\n\n"
                        "The file in your working tree still contains the conflict markers. Resolve the conflict so that **both** fixes are kept.")
                out.append(Candidate(
                    department=d, line=LINE, kind="textual", title=f"Resolve merge conflict in {fn} ({mod})", target_files=[mod],
                    target_symbol=fn.split(".")[-1], starter_files={mod: merged}, solution_files={mod: orig},
                    skills=["git", "merge-conflicts", "code-reading", "boundary-conditions"],
                    context={"body": body, "acceptance": ["No conflict markers remain", f"{who1}'s fix on line {a.line} is kept",
                                                          f"{who2}'s fix on line {b.line} is kept", "All tests pass"],
                             "complexity": 4, "loc": len(orig.splitlines()), "ours": ours, "theirs": theirs, "base": base},
                    params={"seed": seed, "lines": [a.line, b.line]}))
                break
            if len(out) >= n or (out and out[-1].department == d):
                break
    return out


def extra_check(task: dict) -> tuple[bool, str]:
    """Taking only one side must fail: otherwise the task does not test that both changes were merged."""
    path = task["target_files"][0]
    start = task["starter_files"][path]
    if "<<<<<<<" not in start or ">>>>>>>" not in start:
        return False, "starter has no conflict markers"
    ours, theirs = [], []
    side = None
    for line in start.splitlines():
        if line.startswith("<<<<<<<"):
            side = "ours"
            continue
        if line.startswith("=======") and side == "ours":
            side = "theirs"
            continue
        if line.startswith(">>>>>>>"):
            side = None
            continue
        if side in (None, "ours"):
            ours.append(line)
        if side in (None, "theirs"):
            theirs.append(line)
    for name, text in (("ours", ours), ("theirs", theirs)):
        if run_tests(task["department"], {path: "\n".join(text) + "\n"}).ok:
            return False, f"taking only {name} already passes"
    return True, "taking only one side fails the tests (checked both)"

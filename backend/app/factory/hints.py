"""N22 Hint Ladder + Rubber-Duck Mentor.

Hint ladder: five levels generated deterministically from the oracle diff WITHOUT revealing it —
  0 nudge (which file) · 1 location (function + line range) · 2 concept (what kind of mistake) · 3 test clue (a failing
  assertion from the validation run) · 4 partial patch (the changed line with the fixing token masked).
Each level used lowers the task's maximum XP.

Rubber duck: the learner submits their current file; it is run against the task's tests in the sandbox and the duck
answers with Socratic questions built from the real failure output — never with the fix. Deterministic templates;
no LLM needed (an optional local model could rephrase later).
"""
from __future__ import annotations

import difflib
import re

from app.factory import store
from app.factory.sandbox import run_tests

XP_MAX = 100
XP_COST = [5, 10, 15, 20, 30]          # cost of revealing level 0..4

CONCEPT = {
    "cmp_flip": "a comparison operator — think about what should happen exactly AT the boundary value",
    "arith_swap": "an arithmetic operator — one operation is doing the opposite of what the formula needs",
    "const_shift": "a constant — one number is slightly off from what the rule says",
    "logic_swap": "boolean logic — an `and`/`or` combines the conditions the wrong way",
    "bool_negate": "a negated condition — a check is inverted",
    "return_none": "a missing return value — a branch returns nothing",
    "textual": "a merge conflict — both sides contain a fix you need to keep",
    "order": "shared state between tests — one test depends on another having run first",
    "randomness": "unseeded randomness — the test's input changes from run to run",
}
LINE_CONCEPT = {"excavation": "a missing implementation — the function body was removed; rebuild it from its docstring and callers",
                "blueprint": "a missing feature — a new module must be created to satisfy the acceptance criteria",
                "pipeline": "configuration, not code — read the checker's message for the broken file",
                "legacy": "style, not behaviour — the golden outputs must not change by a single character",
                "datapipe": "data correctness — compare row counts and values at each stage against the contracts",
                "a11y": "accessibility — what does a screen-reader or keyboard user experience?",
                "bharat": "an India-specific rule — lakh/crore grouping, IST, GSTIN format or Unicode normalisation",
                "upgrade": "an API migration — the changelog lists every renamed or removed call"}


def _hunks(task: dict) -> list[dict]:
    """Hunks of the reference diff with the NEW-file line number of the first changed line."""
    out, cur, line = [], None, 0
    for ln in task["solution_patch"].splitlines():
        if ln.startswith("@@"):
            m = re.match(r"@@ -\d+(?:,\d+)? \+(\d+)", ln)
            line = int(m.group(1))
            cur = {"start": None, "minus": [], "plus": []}
            out.append(cur)
        elif cur is None or ln.startswith(("+++", "---")):
            continue
        elif ln.startswith("-"):
            cur["minus"].append(ln[1:])
            cur["start"] = cur["start"] or line
        elif ln.startswith("+"):
            cur["plus"].append(ln[1:])
            cur["start"] = cur["start"] or line
            line += 1
        else:
            line += 1
    return [h for h in out if h["start"]]


def _mask(old: str, new: str) -> str:
    """Show the fixed line with the changed characters replaced by ▢ — enough to see WHERE, not WHAT."""
    sm = difflib.SequenceMatcher(None, old, new)
    out = []
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        out.append(new[j1:j2] if tag == "equal" else "▢" * max(1, j2 - j1))
    return "".join(out)


def ladder(task_id: str) -> dict:
    t = store.load(task_id)
    if not t:
        raise KeyError(task_id)
    target = t["target_files"][0]
    hunks = _hunks(t)
    h = hunks[0] if hunks else None
    sym = t.get("target_symbol") or target
    levels = [{"level": 0, "name": "nudge", "text": f"Start in `{target}`. Read the task's acceptance criteria once more, then run the tests."}]
    end = h["start"] + max(len(h["plus"]), 1) - 1 if h else 0
    span = (f"line {h['start']}" if end == h["start"] else f"lines {h['start']}–{end}") if h else "the target file"
    levels.append({"level": 1, "name": "location", "text": f"Look at `{sym}` around {span} of `{target}`."})
    concept = CONCEPT.get(t["kind"]) or LINE_CONCEPT.get(t["line"]) or "a small logic error"
    levels.append({"level": 2, "name": "concept", "text": f"The problem is {concept}."})
    sym_msgs = (t.get("validation") or {}).get("symptoms") or {}
    if sym_msgs:
        test, msg = sorted(sym_msgs.items())[0]
        clue = msg.splitlines()[0][:160]
        levels.append({"level": 3, "name": "test clue", "text": f"`{test.split('::')[-1]}` fails with: `{clue}`. What input produces that, and which line computes it?"})
    else:
        f2p = t["tests"]["fail_to_pass"]
        levels.append({"level": 3, "name": "test clue", "text": f"`{f2p[0].split('::')[-1]}` is one of {len(f2p)} tests that must go from red to green. Read what it asserts."})
    if h and h["minus"] and h["plus"]:
        masked = _mask(h["minus"][0], h["plus"][0])
        levels.append({"level": 4, "name": "partial patch", "text": f"Line {h['start']}: the fixed line looks like this (▢ = what you must change):", "code": masked.rstrip()})
    elif h and h["plus"]:
        levels.append({"level": 4, "name": "partial patch", "text": f"Around line {h['start']} a new line is needed; it begins with:", "code": h["plus"][0][: max(6, len(h["plus"][0]) // 3)] + " …"})
    else:
        levels.append({"level": 4, "name": "partial patch", "text": "Compare your file against the documented behaviour line by line."})
    xp, left = [], XP_MAX
    for i in range(len(levels) + 1):
        xp.append(max(0, XP_MAX - sum(XP_COST[:i])))
    return {"task_id": task_id, "title": t["title"], "line": t["line"], "levels": levels, "xp_after_hints": xp,
            "markdown": t["requirements"]["markdown"], "target": target}


def _starter(t: dict) -> str:
    from app.factory.scanner import codebase_files
    return {**codebase_files(t["department"]), **t["starter_files"]}.get(t["target_files"][0]) or ""


def duck(task_id: str, source: str | None = None, hints_used: int = 0) -> dict:
    """Run the learner's current file in the sandbox and reply with questions, not answers."""
    t = store.load(task_id)
    if not t:
        raise KeyError(task_id)
    target = t["target_files"][0]
    src = _starter(t) if source is None else source
    run = run_tests(t["department"], {**t["starter_files"], target: src})
    need = t["tests"]["fail_to_pass"] + t["tests"]["pass_to_pass"]
    failing = [x for x in need if x not in run.passed]
    if not failing:
        xp = max(0, XP_MAX - sum(XP_COST[:hints_used]))
        return {"status": "solved", "mood": "happy", "failing": [], "xp": xp,
                "questions": ["Quack! Every test passes. Can you explain in one sentence why your change is right?",
                              "Which edge case would you add a test for next?"]}
    regressed = [x for x in failing if x in t["tests"]["pass_to_pass"]]
    qs = []
    if run.collection_error or any("SyntaxError" in (run.messages.get(x) or "") or "ImportError" in (run.messages.get(x) or "") for x in failing):
        qs.append("The tests can't even load your file. Does it still parse — any half-finished line, stray conflict marker or missing import?")
    first = failing[0]
    msg = (run.messages.get(first) or "").strip()
    m = re.search(r"assert (.+?) == (.+?)(?:\n|$)", msg)
    if m:
        qs.append(f"`{first.split('::')[-1]}` got `{m.group(1).strip()}` but wanted `{m.group(2).strip()}`. Which line of your code produces the first value?")
        w = re.search(r"where .+? = (\w+)\((.*)\)", msg)
        if w:
            qs.append(f"Trace `{w.group(1)}({w.group(2)})` by hand, one line at a time. Where does your trace first disagree with what the test expects?")
    elif msg:
        qs.append(f"`{first.split('::')[-1]}` says: “{msg.splitlines()[-1][:140]}”. What does that tell you about the state your code reached?")
    if regressed:
        qs.append(f"{len(regressed)} test(s) that used to pass now fail (e.g. `{regressed[0].split('::')[-1]}`). What else did your change affect?")
    qs.append("If you had to bet on ONE line being wrong, which one — and what would you print to prove it?")
    return {"status": "failing", "mood": "worried" if regressed else "thinking", "failing": [x.split("::")[-1] for x in failing][:8],
            "passed": len(need) - len(failing), "total": len(need), "questions": qs[:4]}


def candidates(limit: int = 40) -> list[dict]:
    out = [{"id": t["id"], "title": t["title"], "line": t["line"], "difficulty": t["difficulty"]["bucket"]} for t in store.load_all()
           if t["line"] in ("mutation", "excavation", "merge-conflict", "datapipe", "bharat", "a11y", "pipeline") and len(t["target_files"]) == 1]
    out.sort(key=lambda x: (x["line"] != "mutation", x["id"]))
    return out[:limit]

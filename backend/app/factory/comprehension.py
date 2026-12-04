"""N04 Comprehension Gate — did the human actually understand the AI's change?

For a changed function we ask 3–5 predict-the-output questions ("what does `bulk_unit_price(10.0, 60)` return now?").
Ground truth comes from EXECUTING the new code in the sandbox — never from an LLM's opinion. Inputs where the change
altered behaviour are asked first, because those are exactly what a rubber-stamp reviewer misses. Distractors include
the OLD behaviour, so picking it means "you didn't notice the change". A personal Understanding Score is kept.
"""
from __future__ import annotations

import ast
import hashlib
import json
import random
import threading
import time

from app.config import DATA_DIR, DEPARTMENTS
from app.factory import behaviordiff, trustcourt
from app.factory.sandbox import run_python

ANSWERS = DATA_DIR / "gate_answers.json"
SCORES = DATA_DIR / "understanding.json"
_lock = threading.Lock()


def _read(p) -> dict:
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def _show(res: list) -> str:
    return f"raises {res[1]}" if res[0] == "raise" else f"returns {res[1]}"


def _distractors(correct: list, old: list | None, others: list[list], rng: random.Random) -> list[str]:
    out = []
    if old and old != correct:
        out.append(_show(old))
    if correct[0] == "ok":
        try:
            v = float(correct[1])
            for alt in (v * 1.1, v * 0.9, v + 1, round(v), v * 2, -v):
                alt = round(alt, 2)
                s = repr(int(alt)) if isinstance(ast.literal_eval(correct[1]), int) else repr(float(alt))
                out.append(f"returns {s}")
        except (ValueError, SyntaxError):
            pass
        out.append("raises ValueError")
    for o in others:
        out.append(_show(o))
    out.append("returns None")
    seen, uniq = {_show(correct)}, []
    for d in out:
        if d not in seen:
            seen.add(d)
            uniq.append(d)
    keep = uniq[:1] if old and old != correct else []
    rest = [d for d in uniq if d not in keep]
    rng.shuffle(rest)
    return (keep + rest)[:3]


def call_graph(source: str) -> dict:
    """Module-level functions and the calls between them (for the synapse visual)."""
    tree = ast.parse(source)
    funcs = {n.name: n for n in tree.body if isinstance(n, ast.FunctionDef)}
    edges = []
    for name, node in funcs.items():
        for c in ast.walk(node):
            if isinstance(c, ast.Call) and isinstance(c.func, ast.Name) and c.func.id in funcs and c.func.id != name:
                edges.append([name, c.func.id])
    return {"nodes": sorted(funcs), "edges": sorted({tuple(e) for e in edges})}


def questions(department: str, module: str, new_source: str, old_source: str | None = None, function: str | None = None,
              seed: int = 42, n: int = 4) -> dict:
    if department not in DEPARTMENTS:
        raise ValueError(f"unknown department {department}")
    if old_source is None:
        p = DEPARTMENTS[department].root / module
        old_source = p.read_text(encoding="utf-8") if p.exists() else ""
    changed = [f for f in trustcourt.changed_functions(old_source, new_source) if not f["new"]]
    func = function or (changed[0]["name"] if changed else None)
    if not func:
        raise ValueError("no changed (existing) function to ask about")
    inputs = behaviordiff.build_inputs(department, func, seed)
    if not inputs:
        raise ValueError(f"no test-derived inputs for {func}")
    overlay = {"_tf_old.py": old_source, "_tf_new.py": new_source,
               "_tf_inputs.json": json.dumps({"func": func, "inputs": [[repr(a) for a in args] for args in inputs]})}
    res = run_python(department, overlay, behaviordiff.PROBE)
    if not res.get("ok"):
        raise ValueError(res.get("error", "probe failed"))
    rows = list(zip(inputs, res["results"]))
    rng = random.Random(f"{seed}:{func}:{hashlib.sha256(new_source.encode()).hexdigest()[:8]}")
    changed_rows = [r for r in rows if r[1][0] != r[1][1]]
    same = [r for r in rows if r[1][0] == r[1][1]]
    rng.shuffle(changed_rows)
    rng.shuffle(same)
    picked, outs = [], set()
    for args, (o, nw) in changed_rows[: max(1, n // 2)] + same:   # changed behaviour first, then distinct outputs
        if len(picked) >= n:
            break
        if (o, nw) in [(p[1][0], p[1][1]) for p in picked] or (tuple(nw) in outs and len(same) > n):
            continue
        outs.add(tuple(nw))
        picked.append((args, (o, nw)))
    new_hash = hashlib.sha256(new_source.encode()).hexdigest()
    qs, store = [], {}
    for args, (o, nw) in picked:
        qid = hashlib.sha256(f"{seed}:{func}:{args!r}:{new_hash}".encode()).hexdigest()[:12]
        options = [_show(nw)] + _distractors(nw, o, [r[1][1] for r in rows[:6] if r[1][1] != nw], rng)
        rng.shuffle(options)
        call = f"{func}({', '.join(repr(a) for a in args)})"
        qs.append({"id": qid, "prompt": f"After this change, what does `{call}` do?", "call": call, "options": options,
                   "behaviour_changed": o != nw})
        store[qid] = {"answer": _show(nw), "old": _show(o), "call": call, "function": func, "at": int(time.time())}
    with _lock:
        known = _read(ANSWERS)
        known.update(store)
        ANSWERS.write_text(json.dumps(dict(list(known.items())[-2000:])), encoding="utf-8", newline="\n")
    graph = call_graph(new_source)
    return {"function": func, "department": department, "module": module, "seed": seed, "questions": qs, "graph": graph,
            "probed_inputs": len(rows), "changed_inputs": len(changed_rows)}


def answer(qid: str, choice: str, person: str = "reviewer") -> dict:
    with _lock:
        known = _read(ANSWERS)
        if qid not in known:
            raise KeyError(qid)
        q = known[qid]
        ok = choice == q["answer"]
        scores = _read(SCORES)
        p = scores.setdefault(person[:60] or "reviewer", {"asked": 0, "correct": 0, "history": []})
        p["asked"] += 1
        p["correct"] += ok
        p["history"] = (p["history"] + [{"qid": qid, "ok": ok, "at": int(time.time())}])[-200:]
        SCORES.write_text(json.dumps(scores, indent=1), encoding="utf-8", newline="\n")
    note = "" if ok else (" — that was the OLD behaviour: the change altered this case." if choice == q["old"] and q["old"] != q["answer"] else "")
    return {"correct": ok, "answer": q["answer"], "explanation": f"Executed in the sandbox: `{q['call']}` {q['answer']}.{note}",
            "understanding": score(person)}


def score(person: str = "reviewer") -> dict:
    p = _read(SCORES).get(person[:60] or "reviewer", {"asked": 0, "correct": 0})
    return {"person": person, "asked": p["asked"], "correct": p["correct"],
            "score": round((p["correct"] + 1) / (p["asked"] + 2), 3)}   # Laplace-smoothed so one answer isn't 0% / 100%

"""Code-review task line (deep-dive #17): approve or request changes on a pull-request diff.

Buggy PRs  = killed mutants (a test proves they are wrong) → correct answer: request changes + the faulty line.
Benign PRs = semantics-preserving edits (swap operands of commutative + / * on simple operands) → correct answer: approve.
"""
from __future__ import annotations

import ast
import difflib
import hashlib
import random

from app.config import DEPARTMENTS
from app.factory.lines import mutation
from app.factory.mutscore import load as load_matrix
from app.factory.scanner import scan_department

SIMPLE = (ast.Name, ast.Constant, ast.Attribute)


def _benign_edits(src: str, start: int, end: int):
    tree = ast.parse(src); lines = src.splitlines()
    for node in ast.walk(tree):
        if isinstance(node, ast.BinOp) and isinstance(node.op, (ast.Add, ast.Mult)) and isinstance(node.left, SIMPLE) and isinstance(node.right, SIMPLE) \
                and start <= node.lineno <= end and node.lineno == node.end_lineno and not (isinstance(node.left, ast.Constant) and isinstance(node.left.value, str)):
            ln = lines[node.lineno - 1]
            a = ln[node.left.col_offset:node.left.end_col_offset]; b = ln[node.right.col_offset:node.right.end_col_offset]
            op = ln[node.left.end_col_offset:node.right.col_offset]
            new = ln[:node.col_offset] + b + op + a + ln[node.end_col_offset:]
            yield node.lineno, "\n".join(lines[:node.lineno - 1] + [new] + lines[node.lineno:]) + "\n"


def _diff(path: str, a: str, b: str) -> str:
    return "".join(difflib.unified_diff(a.splitlines(True), b.splitlines(True), f"a/{path}", f"b/{path}", n=3))


def make_reviews(department: str, n: int = 6, seed: int = 7) -> list[dict]:
    rng = random.Random(f"{seed}:{department}:review")
    root = DEPARTMENTS[department].root
    matrix = load_matrix().get("functions", {})
    out = []
    muts = mutation.candidates(department); rng.shuffle(muts)
    for c in muts:
        if len([r for r in out if r["answer"] == "request_changes"]) >= n // 2:
            break
        if (c.context["line"], c.kind) in {(s["line"], s["operator"]) for s in matrix.get(f"{department}:{c.target_symbol}", {}).get("survivors", [])}:
            continue
        f = c.target_files[0]; orig = (root / f).read_text(encoding="utf-8")
        out.append({"diff": _diff(f, orig, c.starter_files[f]), "file": f, "function": c.target_symbol, "answer": "request_changes", "line": c.context["line"],
                    "explanation": f"`{c.context['original']}` was changed to `{c.context['mutated']}` — a {c.kind.replace('_', ' ')} that breaks behaviour (a hidden test fails)."})
    funcs = list(scan_department(department)); rng.shuffle(funcs)
    for fn in funcs:
        if len([r for r in out if r["answer"] == "approve"]) >= n - n // 2:
            break
        orig = (root / fn.module).read_text(encoding="utf-8")
        for line, new in _benign_edits(orig, fn.lineno, fn.end_lineno):
            out.append({"diff": _diff(fn.module, orig, new), "file": fn.module, "function": fn.name, "answer": "approve", "line": None,
                        "explanation": "Operands of a commutative operation were swapped — behaviour is identical; safe to approve."})
            break
    rng.shuffle(out)
    for r in out:
        r["id"] = "rev-" + hashlib.sha1(r["diff"].encode()).hexdigest()[:8]
        r["title"] = f"Review PR: change to `{r['function']}` in {r['file']}"
    return out


def grade(review: dict, verdict: str, line: int | None) -> dict:
    correct = verdict == review["answer"]
    located = review["answer"] == "approve" or (line is not None and abs(int(line) - review["line"]) <= 1)
    return {"correct_verdict": correct, "located": bool(correct and located), "score": (0.6 if correct else 0) + (0.4 if correct and located else 0),
            "answer": review["answer"], "line": review["line"], "explanation": review["explanation"]}

"""N17 Legacy Rosetta — port legacy-style code to modern Python with behaviour pinned by a golden master.

The data codebase ships a MODERN module (analytics/reports/summary.py) plus tests/families/test_rosetta_summary.py:
golden-master tests (outputs recorded from the modern code on fixed inputs) and idiom checks (no %-formatting,
no range(len()) loops). The legacy starter is produced by an AST *downgrader*, not written by hand:
  * f-strings            → "..." % (...) with equivalent conversion specs
  * for x in seq:        → for _i in range(len(seq)): x = seq[_i]
The downgraded code still passes every golden test (checked by the gate) and fails only the idiom check(s).
"""
from __future__ import annotations

import ast
import re

from app.config import DEPARTMENTS
from app.factory.candidate import Candidate

LINE = "legacy"
MODULE = "analytics/reports/summary.py"


def _spec(spec: str) -> str | None:
    """f-string format spec → %-format conversion, or None if there is no exact equivalent."""
    if spec == "":
        return "s"
    m = re.fullmatch(r"([<>])?(\+)?(\d+)?(?:\.(\d+))?([fds])?", spec)
    if not m:
        return None
    align, plus, width, prec, typ = m.groups()
    if align == "<" and not width:
        return None
    flags = ("-" if align == "<" else "") + (plus or "")
    typ = typ or ("f" if prec else "s")
    return f"{flags}{width or ''}{'.' + prec if prec else ''}{typ}"


class _Downgrade(ast.NodeTransformer):
    def __init__(self, fstrings: bool, loops: bool):
        self.fstrings, self.loops, self.n = fstrings, loops, 0

    def visit_JoinedStr(self, node: ast.JoinedStr):
        if not self.fstrings:
            return node
        fmt, args = "", []
        for v in node.values:
            if isinstance(v, ast.Constant):
                fmt += str(v.value).replace("%", "%%")
            elif isinstance(v, ast.FormattedValue):
                spec = "".join(c.value for c in (v.format_spec.values if v.format_spec else []) if isinstance(c, ast.Constant))
                conv = "r" if v.conversion == ord("r") else _spec(spec)
                if conv is None:
                    return node                       # no exact %-equivalent: leave this f-string modern
                fmt += "%" + conv
                args.append(self.visit(v.value))
            else:
                return node
        self.n += 1
        right = args[0] if len(args) == 1 else ast.Tuple(elts=args, ctx=ast.Load())
        return ast.BinOp(left=ast.Constant(fmt), op=ast.Mod(), right=right)

    def visit_For(self, node: ast.For):
        self.generic_visit(node)
        if not self.loops or not isinstance(node.target, ast.Name) or not isinstance(node.iter, (ast.Name, ast.Attribute)):
            return node
        self.n += 1
        idx = ast.Name(id="_i", ctx=ast.Store())
        rng = ast.Call(func=ast.Name("range", ast.Load()), args=[ast.Call(func=ast.Name("len", ast.Load()), args=[node.iter], keywords=[])], keywords=[])
        assign = ast.Assign(targets=[node.target], value=ast.Subscript(value=node.iter, slice=ast.Name("_i", ast.Load()), ctx=ast.Load()))
        return ast.For(target=idx, iter=rng, body=[assign, *node.body], orelse=node.orelse)


def downgrade(src: str, fstrings: bool = True, loops: bool = True) -> tuple[str, int]:
    tree = ast.parse(src)
    t = _Downgrade(fstrings, loops)
    tree = ast.fix_missing_locations(t.visit(tree))
    return ast.unparse(tree) + "\n", t.n


KINDS = {"format": (True, False, "Uses %-formatting everywhere. Port every string build to f-strings."),
         "loops": (False, True, "Walks lists by index (`for i in range(len(xs))`). Iterate directly instead."),
         "both": (True, True, "Written in pre-3.6 style: %-formatting and index loops. Port it to idiomatic modern Python.")}


def candidates(seed: int = 42) -> list[Candidate]:
    modern = (DEPARTMENTS["data"].root / MODULE).read_text(encoding="utf-8")
    out = []
    for kind, (fs, lp, what) in KINDS.items():
        legacy, n = downgrade(modern, fs, lp)
        body = (f"`{MODULE}` came from the 2016 reporting service. {what}\n\n"
                "**Behaviour must not change by a single character**: the golden-master tests in "
                "`tests/families/test_rosetta_summary.py` record today's exact output for fixed inputs.")
        out.append(Candidate(department="data", line=LINE, kind=kind, title=f"Legacy Rosetta: modernise summary.py ({kind})",
                             target_files=[MODULE], target_symbol="summary", starter_files={MODULE: legacy}, solution_files={MODULE: modern},
                             skills=["refactoring", "modern-python", "characterisation-tests"],
                             context={"body": body, "acceptance": ["Every golden-master test still passes", "No %-formatting" if fs else "No index-based loops",
                                                                   "Public functions keep their signatures"] if kind != "both" else
                                      ["Every golden-master test still passes", "No %-formatting", "No index-based loops", "Public functions keep their signatures"],
                                      "complexity": 3, "loc": len(modern.splitlines()), "downgrades": n},
                             params={"seed": seed, "kind": kind}))
    return out


def extra_check(task: dict) -> tuple[bool, str]:
    """The legacy starter must keep the golden master green — only idiom tests may fail."""
    bad = [t for t in task["tests"]["fail_to_pass"] if "matches_recorded_output" in t]
    if bad:
        return False, f"downgrade changed behaviour: {bad}"
    return True, f"legacy starter keeps all golden outputs; only idiom checks fail ({len(task['tests']['fail_to_pass'])})"

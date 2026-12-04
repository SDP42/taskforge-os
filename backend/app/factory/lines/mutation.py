"""L2 · Bug Injection — precise, source-span AST mutations; only killed mutants become tasks."""
from __future__ import annotations

import ast
from dataclasses import dataclass

from app.config import DEPARTMENTS
from app.factory.candidate import Candidate
from app.factory.lines.excavation import infer_skills
from app.factory.scanner import scan_department

CMP_SWAP = {ast.GtE: (">=", ">"), ast.Gt: (">", ">="), ast.LtE: ("<=", "<"), ast.Lt: ("<", "<="),
            ast.Eq: ("==", "!="), ast.NotEq: ("!=", "==")}
ARITH_SWAP = {ast.Add: ("+", "-"), ast.Sub: ("-", "+"), ast.Mult: ("*", "/"), ast.Div: ("/", "*"),
              ast.FloorDiv: ("//", "/")}
BOOL_SWAP = {ast.And: (" and ", " or "), ast.Or: (" or ", " and ")}

OPERATOR_META = {
    "cmp_flip": ("boundary-conditions", "Wrong result at a boundary value"),
    "arith_swap": ("arithmetic", "Calculation produces incorrect totals"),
    "const_shift": ("magic-numbers", "Business constant appears to be wrong"),
    "bool_negate": ("control-flow", "Condition is evaluated the wrong way round"),
    "logic_swap": ("control-flow", "Compound condition matches the wrong cases"),
    "return_none": ("control-flow", "Function silently returns nothing"),
}


@dataclass
class Edit:
    operator: str
    line: int          # 1-based
    col: int
    end_col: int
    replacement: str
    original: str


def _gap_edit(lines, op_name, left, right, old, new) -> Edit | None:
    if left.end_lineno != right.lineno:
        return None
    line = lines[left.end_lineno - 1]
    segment = line[left.end_col_offset:right.col_offset]
    idx = segment.find(old)
    if idx < 0:
        return None
    col = left.end_col_offset + idx
    return Edit(op_name, left.end_lineno, col, col + len(old), new, old)


def find_edits(source: str, start: int, end: int) -> list[Edit]:
    tree = ast.parse(source)
    lines = source.splitlines()
    edits: list[Edit] = []
    for node in ast.walk(tree):
        lineno = getattr(node, "lineno", None)
        if lineno is None or not (start <= lineno <= end):
            continue
        if isinstance(node, ast.Compare) and len(node.ops) == 1 and type(node.ops[0]) in CMP_SWAP:
            old, new = CMP_SWAP[type(node.ops[0])]
            e = _gap_edit(lines, "cmp_flip", node.left, node.comparators[0], old, new)
            if e:
                edits.append(e)
        elif isinstance(node, ast.BinOp) and type(node.op) in ARITH_SWAP:
            old, new = ARITH_SWAP[type(node.op)]
            e = _gap_edit(lines, "arith_swap", node.left, node.right, old.strip(), new.strip())
            if e:
                edits.append(e)
        elif isinstance(node, ast.BoolOp) and type(node.op) in BOOL_SWAP:
            old, new = BOOL_SWAP[type(node.op)]
            e = _gap_edit(lines, "logic_swap", node.values[0], node.values[1], old, new)
            if e:
                edits.append(e)
        elif isinstance(node, ast.Constant) and isinstance(node.value, (int, float)) \
                and not isinstance(node.value, bool) and node.lineno == node.end_lineno:
            text = lines[node.lineno - 1][node.col_offset:node.end_col_offset]
            value = node.value
            shifted = value + 1 if isinstance(value, int) else round(value * 1.1, 4)
            if shifted == value:
                shifted = value + 1
            edits.append(Edit("const_shift", node.lineno, node.col_offset, node.end_col_offset, repr(shifted), text))
        elif isinstance(node, ast.If) and node.test.lineno == node.test.end_lineno:
            t = node.test
            text = lines[t.lineno - 1][t.col_offset:t.end_col_offset]
            edits.append(Edit("bool_negate", t.lineno, t.col_offset, t.end_col_offset, f"not ({text})", text))
        elif isinstance(node, ast.Return) and node.value is not None and node.value.lineno == node.value.end_lineno:
            v = node.value
            text = lines[v.lineno - 1][v.col_offset:v.end_col_offset]
            if text != "None":
                edits.append(Edit("return_none", v.lineno, v.col_offset, v.end_col_offset, "None", text))
    edits.sort(key=lambda e: (e.line, e.col, e.operator))
    return edits


def apply_edit(source: str, edit: Edit) -> str:
    lines = source.splitlines()
    line = lines[edit.line - 1]
    lines[edit.line - 1] = line[:edit.col] + edit.replacement + line[edit.end_col:]
    return "\n".join(lines) + "\n"


def candidates(department: str) -> list[Candidate]:
    root = DEPARTMENTS[department].root
    out = []
    for func in scan_department(department):
        original = (root / func.module).read_text(encoding="utf-8")
        body_start = func.lineno + 1
        for edit in find_edits(original, body_start, func.end_lineno):
            line_text = original.splitlines()[edit.line - 1].strip()
            if line_text.startswith(('"""', "'''")) or line_text.startswith("raise"):
                continue
            skill, symptom = OPERATOR_META[edit.operator]
            mutated = apply_edit(original, edit)
            out.append(Candidate(
                department=department, line="mutation", kind=edit.operator, target_symbol=func.name,
                title=f"Bug: {symptom.lower()} in `{func.name}`",
                target_files=[func.module], starter_files={func.module: mutated}, solution_files={func.module: original},
                skills=sorted({skill, *infer_skills(func)}),
                context={"operator": edit.operator, "line": edit.line, "original": edit.original,
                         "mutated": edit.replacement, "signature": func.signature, "docstring": func.docstring,
                         "complexity": func.complexity, "loc": func.loc, "module": func.module, "symptom": symptom},
                params={"line": edit.line, "col": edit.col},
            ))
    return out

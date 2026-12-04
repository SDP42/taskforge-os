"""L1 · Feature Excavation — stub a function out and ask for it back from its spec."""
from __future__ import annotations

import ast

from app.config import DEPARTMENTS
from app.factory.candidate import Candidate
from app.factory.scanner import FunctionInfo, scan_department

SKILL_HINTS = {
    "round": "arithmetic", "sum": "aggregation", "sorted": "sorting", "min": "boundary-conditions",
    "max": "boundary-conditions", "timedelta": "date-time", "date": "date-time", "sqrt": "math",
    "urlencode": "string-processing", "zip": "iteration", "ceil": "math",
}


def infer_skills(func: FunctionInfo) -> list[str]:
    skills = {SKILL_HINTS[c] for c in func.calls if c in SKILL_HINTS}
    src = func.source
    if " if " in src or "\n    if" in src or "elif" in src:
        skills.add("control-flow")
    if "raise" in src:
        skills.add("validation")
    if "for " in src:
        skills.add("iteration")
    if "datetime" in src or "date" in func.signature:
        skills.add("date-time")
    if ".lower()" in src or "str" in func.signature:
        skills.add("string-processing")
    if "dict" in func.signature or "list" in func.signature:
        skills.add("data-structures")
    return sorted(skills or {"arithmetic"})


def stub_function(source: str, func: FunctionInfo) -> str:
    """Replace the body of `func` (keeping its docstring) with NotImplementedError."""
    tree = ast.parse(source)
    target = None
    for node in ast.walk(tree):
        if isinstance(node, ast.FunctionDef) and node.lineno == func.lineno:
            target = node
    assert target is not None
    lines = source.splitlines()
    body = target.body
    has_doc = isinstance(body[0], ast.Expr) and isinstance(getattr(body[0], "value", None), ast.Constant) \
        and isinstance(body[0].value.value, str)
    first = body[1] if has_doc and len(body) > 1 else body[0]
    indent = " " * first.col_offset
    start = (body[0].end_lineno if has_doc else first.lineno - 1)
    new = lines[:start] + [f'{indent}raise NotImplementedError("{func.name.split(".")[-1]} is not implemented yet")'] \
        + lines[target.end_lineno:]
    return "\n".join(new) + "\n"


def candidates(department: str) -> list[Candidate]:
    root = DEPARTMENTS[department].root
    out = []
    for func in scan_department(department):
        if func.loc < 3:
            continue
        original = (root / func.module).read_text(encoding="utf-8")
        starter = stub_function(original, func)
        out.append(Candidate(
            department=department, line="excavation", kind="implement", target_symbol=func.name,
            title=f"Implement `{func.name}` in `{func.module}`",
            target_files=[func.module], starter_files={func.module: starter}, solution_files={func.module: original},
            skills=infer_skills(func),
            context={"signature": func.signature, "docstring": func.docstring, "complexity": func.complexity,
                     "loc": func.loc, "module": func.module, "calls": func.calls},
        ))
    return out

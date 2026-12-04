"""Test-writing task line (deep-dive #6): "write tests for function X".

The solver submits a pytest file. Score = it must PASS on the reference code, and it is graded by the fraction of
held-out *killed* mutants of X it detects (mutation kill rate) — a far stronger signal than coverage.
"""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor

from app.config import DEPARTMENTS
from app.factory.lines import mutation
from app.factory.mutscore import load as load_matrix
from app.factory.sandbox import run_tests
from app.factory.scanner import scan_department


def make_task(department: str, func: str) -> dict:
    info = next(f for f in scan_department(department) if f.name == func)
    matrix = load_matrix().get("functions", {}).get(f"{department}:{func}", {})
    survivors = {(s["line"], s["operator"]) for s in matrix.get("survivors", [])}
    mutants = [c for c in mutation.candidates(department) if c.target_symbol == func and (c.context["line"], c.kind) not in survivors]
    mod = info.module[:-3].replace("/", ".")
    return {"id": f"testgen-{department}-{func}", "department": department, "function": func, "module": info.module,
            "title": f"Write tests for `{func}` ({DEPARTMENTS[department].name})",
            "requirements": (f"Write a pytest file `tests/test_written_{func.replace('.', '_')}.py` that thoroughly tests `{func}` "
                             f"from `{mod}`.\n\n**Signature**\n```python\n{info.signature}\n```\n\n**Documented behaviour**\n> {info.docstring}\n\n"
                             "Your tests must pass on the correct implementation. They are graded on how many hidden realistic bugs "
                             f"({len(mutants)} held-out mutants) they catch."),
            "held_out_mutants": len(mutants), "_mutants": mutants}


def grade(department: str, func: str, test_source: str) -> dict:
    task = make_task(department, func)
    path = f"tests/test_written_{func.replace('.', '_')}.py"
    base = run_tests(department, {path: test_source})
    mine = [t for t in base.passed + base.failed + base.errors if t.startswith(path)]
    if not mine:
        return {"valid": False, "reason": "no tests collected from your file", "kill_rate": 0.0}
    if any(t.startswith(path) for t in base.failed + base.errors):
        return {"valid": False, "reason": "your tests fail on the correct implementation", "failing": [t for t in base.failed if t.startswith(path)], "kill_rate": 0.0}

    def killed(c):
        r = run_tests(department, {path: test_source, **c.starter_files})
        return any(t.startswith(path) for t in r.failed + r.errors)
    with ThreadPoolExecutor(8) as ex:
        kills = list(ex.map(killed, task["_mutants"]))
    n = len(kills)
    return {"valid": True, "tests_written": len(mine), "mutants": n, "killed": sum(kills),
            "kill_rate": round(sum(kills) / n, 3) if n else 0.0,
            "missed": [{"line": c.context["line"], "operator": c.kind, "original": c.context["original"], "mutated": c.context["mutated"]}
                       for c, k in zip(task["_mutants"], kills) if not k][:10]}


def reference_tests(department: str, func: str) -> str:
    """The department's own tests that reference `func` — a baseline 'solution' to grade against."""
    import ast
    root = DEPARTMENTS[department].root
    short = func.split(".")[-1]
    out = ["import pytest  # noqa: F401", "from datetime import date, datetime  # noqa: F401", ""]
    imports = set()
    for p in sorted((root / "tests").glob("test_*.py")):
        src = p.read_text(encoding="utf-8"); tree = ast.parse(src)
        for node in tree.body:
            if isinstance(node, (ast.Import, ast.ImportFrom)):
                imports.add(ast.get_source_segment(src, node))
            if isinstance(node, ast.FunctionDef) and short in {n.id for n in ast.walk(node) if isinstance(n, ast.Name)} | {n.attr for n in ast.walk(node) if isinstance(n, ast.Attribute)}:
                out.append(ast.get_source_segment(src, node)); out.append("")
    return "\n".join(sorted(imports) + [""] + out)

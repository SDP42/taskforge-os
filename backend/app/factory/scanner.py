"""Static analysis of seed codebases (AST)."""
from __future__ import annotations

import ast
from dataclasses import asdict, dataclass, field
from functools import lru_cache
from pathlib import Path

from app.config import DEPARTMENTS


@dataclass
class FunctionInfo:
    department: str
    module: str          # e.g. storefront/pricing.py (relative to department root)
    name: str            # qualified, e.g. Cart.add
    lineno: int
    end_lineno: int
    args: list[str]
    docstring: str
    signature: str
    complexity: int
    loc: int
    calls: list[str] = field(default_factory=list)
    source: str = ""

    def to_dict(self) -> dict:
        return asdict(self)


_BRANCH_NODES = (ast.If, ast.For, ast.While, ast.IfExp, ast.BoolOp, ast.Try, ast.With, ast.comprehension, ast.Match)


def cyclomatic(node: ast.AST) -> int:
    return 1 + sum(isinstance(n, _BRANCH_NODES) for n in ast.walk(node))


def _signature(src_lines: list[str], node: ast.FunctionDef) -> str:
    header = []
    for line in src_lines[node.lineno - 1: node.body[0].lineno - 1]:
        header.append(line.strip())
        if line.rstrip().endswith(":"):
            break
    return " ".join(header)


def scan_module(department: str, root: Path, path: Path) -> list[FunctionInfo]:
    text = path.read_text(encoding="utf-8")
    tree = ast.parse(text)
    lines = text.splitlines()
    rel = path.relative_to(root).as_posix()
    out: list[FunctionInfo] = []

    def visit(node: ast.AST, prefix: str = "") -> None:
        for child in ast.iter_child_nodes(node):
            if isinstance(child, ast.ClassDef):
                visit(child, prefix + child.name + ".")
            elif isinstance(child, ast.FunctionDef) and not child.name.startswith("_"):
                calls = sorted({n.func.id for n in ast.walk(child) if isinstance(n, ast.Call) and isinstance(n.func, ast.Name)})
                out.append(FunctionInfo(
                    department=department, module=rel, name=prefix + child.name, lineno=child.lineno,
                    end_lineno=child.end_lineno or child.lineno, args=[a.arg for a in child.args.args if a.arg != "self"],
                    docstring=ast.get_docstring(child) or "", signature=_signature(lines, child),
                    complexity=cyclomatic(child), loc=(child.end_lineno or child.lineno) - child.lineno + 1, calls=calls,
                    source="\n".join(lines[child.lineno - 1: child.end_lineno]),
                ))

    visit(tree)
    return out


@lru_cache(maxsize=None)
def scan_department(department: str) -> tuple[FunctionInfo, ...]:
    dept = DEPARTMENTS[department]
    pkg = dept.root / dept.package
    funcs: list[FunctionInfo] = []
    for path in sorted(pkg.glob("*.py")):
        funcs.extend(scan_module(department, dept.root, path))
    return tuple(funcs)


def test_references(department: str) -> dict[str, list[str]]:
    """Map function short-name → test node ids whose body references it."""
    dept = DEPARTMENTS[department]
    refs: dict[str, list[str]] = {}
    for path in sorted((dept.root / "tests").glob("test_*.py")):
        tree = ast.parse(path.read_text(encoding="utf-8"))
        rel = path.relative_to(dept.root).as_posix()
        for node in tree.body:
            if isinstance(node, ast.FunctionDef) and node.name.startswith("test_"):
                names = {n.id for n in ast.walk(node) if isinstance(n, ast.Name)}
                names |= {n.attr for n in ast.walk(node) if isinstance(n, ast.Attribute)}
                for name in names:
                    refs.setdefault(name, []).append(f"{rel}::{node.name}")
    return refs


def codebase_files(department: str) -> dict[str, str]:
    dept = DEPARTMENTS[department]
    return {p.relative_to(dept.root).as_posix(): p.read_text(encoding="utf-8")
            for p in sorted(dept.root.rglob("*")) if p.is_file() and "__pycache__" not in p.parts}

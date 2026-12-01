"""Source-editing helpers used by blueprints. Every edit is anchored on code that must exist EXACTLY as expected in the
analysed repository; if an anchor is missing or ambiguous the blueprint reports itself as not applicable instead of
producing a broken patch."""
from __future__ import annotations

import ast


class AnchorError(ValueError):
    pass


def replace_once(text: str, old: str, new: str, where: str = "") -> str:
    n = text.count(old)
    if n != 1:
        raise AnchorError(f"anchor found {n}× (expected 1){' in ' + where if where else ''}: {old[:70]!r}")
    return text.replace(old, new, 1)


def replace_in_region(text: str, start: str, end: str, old: str, new: str, expected: int, where: str = "") -> str:
    """Replace every `old` between the first `start` marker and the following `end` marker; the count must match."""
    i = text.find(start)
    j = text.find(end, i + 1) if i >= 0 else -1
    if i < 0 or j < 0:
        raise AnchorError(f"region {start[:30]!r}…{end[:30]!r} not found{' in ' + where if where else ''}")
    region = text[i:j]
    n = region.count(old)
    if n != expected:
        raise AnchorError(f"{old[:50]!r} found {n}× in region (expected {expected}){' in ' + where if where else ''}")
    return text[:i] + region.replace(old, new) + text[j:]


def insert_before(text: str, anchor: str, code: str, where: str = "") -> str:
    return replace_once(text, anchor, code + anchor, where)


def insert_after(text: str, anchor: str, code: str, where: str = "") -> str:
    return replace_once(text, anchor, anchor + code, where)


def method_line(text: str, class_name: str, method_name: str) -> int:
    """1-based line of `def method_name` inside `class class_name` (decorators included)."""
    for node in ast.walk(ast.parse(text)):
        if isinstance(node, ast.ClassDef) and node.name == class_name:
            for item in node.body:
                if isinstance(item, (ast.FunctionDef, ast.AsyncFunctionDef)) and item.name == method_name:
                    return min([item.lineno] + [d.lineno for d in item.decorator_list])
    raise AnchorError(f"{class_name}.{method_name} not found")


def insert_method_before(text: str, class_name: str, before_method: str, code: str) -> str:
    """Insert a method (already indented 4 spaces) into a class, right before an existing method."""
    ln = method_line(text, class_name, before_method)
    lines = text.splitlines(keepends=True)
    return "".join(lines[: ln - 1]) + code.rstrip("\n") + "\n\n" + "".join(lines[ln - 1:])


def class_exists(text: str, name: str) -> bool:
    return any(isinstance(n, ast.ClassDef) and n.name == name for n in ast.walk(ast.parse(text)))

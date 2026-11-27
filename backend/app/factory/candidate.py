"""Candidate task model shared by all factory lines."""
from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class Candidate:
    department: str
    line: str                      # excavation | mutation | blueprint
    kind: str                      # operator / blueprint name
    title: str
    target_files: list[str]
    target_symbol: str
    starter_files: dict[str, str | None]
    solution_files: dict[str, str | None]
    skills: list[str]
    context: dict = field(default_factory=dict)   # line-specific data used for requirements
    params: dict = field(default_factory=dict)

    @property
    def key(self) -> str:
        return f"{self.department}:{self.line}:{self.kind}:{self.target_symbol}:{sorted(self.params.items())}"

"""docs/19 G13: registering an imported repo must not change what seeded tasks retrieve (and so the batch hash)."""
from dataclasses import dataclass
from pathlib import Path

from app.config import BUILTIN_DEPARTMENTS, DEPARTMENTS, Department
from app.factory import rag
from app.factory.scanner import scan_department


@dataclass(frozen=True)
class TmpDept(Department):
    base: Path = Path(".")

    @property
    def root(self) -> Path:
        return self.base


def test_imported_repo_does_not_change_builtin_retrieval(tmp_path):
    q = "apply discount price total loyalty"
    rag._index.cache_clear()
    before = [rag.retrieve(q, k=3, department=d) for d in ("sales", "finance")] + [rag.retrieve(q, k=5)]
    (tmp_path / "pkg").mkdir()
    (tmp_path / "pkg" / "__init__.py").write_text("", encoding="utf-8", newline="\n")
    (tmp_path / "pkg" / "shop.py").write_text('def apply_discount_price(total, loyalty):\n    """Apply a loyalty discount to the price total."""\n    return total * 0.9\n', encoding="utf-8", newline="\n")
    DEPARTMENTS["zz-imported"] = TmpDept("zz-imported", "ZZ", 299, "pkg", "pkg", "#fff", "code", "test", base=tmp_path)
    try:
        scan_department.cache_clear(); rag._index.cache_clear()
        after = [rag.retrieve(q, k=3, department=d) for d in ("sales", "finance")] + [rag.retrieve(q, k=5)]
        assert after == before
        own = rag.retrieve(q, k=1, department="zz-imported")
        assert own and own[0]["department"] == "zz-imported" and own[0]["name"].endswith("apply_discount_price")
        assert "zz-imported" not in BUILTIN_DEPARTMENTS
    finally:
        DEPARTMENTS.pop("zz-imported", None)
        scan_department.cache_clear(); rag._index.cache_clear()

"""Judge Mode file access (docs/16 §6) — read-only, additive router.

GET /api/track1/files?dir=tasks/click-option-conflicts  → the files under a directory of submission/
GET /api/track1/file?path=EVIDENCE.md                   → one text file from submission/

Only files inside the repository's submission/ folder are served: the path is resolved (symlinks included) and must
stay inside it, so `..`, absolute paths and links out are refused. Text only (no video/binaries), capped in size.
"""
from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.responses import PlainTextResponse

from app.config import BACKEND_DIR

router = APIRouter(prefix="/api", tags=["track1"])
SUBMISSION = (BACKEND_DIR.parent / "submission").resolve()
TEXT = {".md", ".json", ".toml", ".patch", ".diff", ".py", ".sh", ".txt", ".log", ".yaml", ".yml", ".cfg", ".ini"}
TEXT_NAMES = {"Dockerfile", "LICENSE"}
MAX_BYTES = 512 * 1024


def _resolve(rel: str) -> Path:
    if not rel or "\x00" in rel:
        raise HTTPException(400, "path is required")
    p = (SUBMISSION / rel.lstrip("/")).resolve()
    if p != SUBMISSION and SUBMISSION not in p.parents:
        raise HTTPException(403, "only files inside submission/ can be read")
    return p


def _is_text(p: Path) -> bool:
    return p.suffix.lower() in TEXT or p.name in TEXT_NAMES


@router.get("/track1/file", response_class=PlainTextResponse)
def track1_file(path: str):
    p = _resolve(path)
    if not p.is_file():
        raise HTTPException(404, f"no file submission/{path}")
    if not _is_text(p):
        raise HTTPException(415, "only text files are served (no video or binaries)")
    if p.stat().st_size > MAX_BYTES:
        raise HTTPException(413, f"file is larger than {MAX_BYTES // 1024} KB")
    return PlainTextResponse(p.read_text(errors="replace", encoding="utf-8"))


@router.get("/track1/files")
def track1_files(dir: str = "."):
    d = _resolve(dir)
    if not d.is_dir():
        raise HTTPException(404, f"no directory submission/{dir}")
    out = []
    for f in sorted(d.rglob("*")):
        if f.is_file() and SUBMISSION in f.resolve().parents:
            out.append({"path": f.relative_to(SUBMISSION).as_posix(), "bytes": f.stat().st_size, "text": _is_text(f)})
        if len(out) >= 400:
            break
    return {"dir": d.relative_to(SUBMISSION).as_posix() if d != SUBMISSION else ".", "files": out}

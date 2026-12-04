"""Voice API: where a narration line's audio is (static file, cache, or a fresh render) and the cached MP3s themselves."""
from __future__ import annotations

import re

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel

from app.voice import tts

router = APIRouter(prefix="/api/voice", tags=["voice"])


@router.get("/line")
def voice_line(text: str, voice: str = "narrator"):
    """Audio URL, duration and word timings for one line. 503 when it cannot be rendered (sealed Vault, offline, no edge-tts)."""
    if voice not in tts.VOICES:
        raise HTTPException(422, f"unknown voice {voice}")
    if not tts.norm(text) or len(text) > 1200:
        raise HTTPException(422, "text must be 1–1200 characters")
    try:
        return tts.line(text, voice)
    except Exception as e:  # noqa: BLE001
        raise HTTPException(503, f"voice unavailable: {str(e)[:160]}") from e


class Prefetch(BaseModel):
    texts: list[str]
    voice: str = "narrator"


@router.post("/prefetch")
def voice_prefetch(req: Prefetch):
    """Render lines the client will need soon (the next podcast segments) in the background."""
    if req.voice not in tts.VOICES:
        raise HTTPException(422, f"unknown voice {req.voice}")
    tts.prewarm([t for t in req.texts[:12] if len(t) <= 1200], req.voice)
    return {"queued": min(12, len(req.texts))}


@router.get("/cache/{key}.mp3")
def voice_cached(key: str):
    if not re.fullmatch(r"[0-9a-f]{8}", key):
        raise HTTPException(404, "no such line")
    p = tts.CACHE / f"{key}.mp3"
    if not p.exists():
        raise HTTPException(404, "no such line")
    return FileResponse(p, media_type="audio/mpeg", headers={"Cache-Control": "public, max-age=31536000, immutable"})


@router.get("/status")
def voice_status():
    try:
        import edge_tts  # noqa: F401
        engine = True
    except ImportError:
        engine = False
    return {"voices": tts.VOICES, "static_lines": len(tts.static_manifest()), "renderer": engine}

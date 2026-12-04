"""Narration voice: Microsoft neural en-IN voices rendered once to MP3, with word timings for karaoke captions.

Static lines (story scripts, Director captions, live-feature lines) are rendered at build time by `python -m app.voice.build`
into frontend/public/voice/<key>.mp3 + manifest.json and committed, so narration plays offline and under the Vault.
Dynamic lines (podcast episodes, story values that differ from the recording, JARVIS replies) are rendered on demand and
cached in data/voice-cache. While the Vault is sealed the render is refused by the egress guard and the client falls back
to the browser's own voice.

The key is FNV-1a 32 over "voice|normalised text"; the frontend computes the same key (src/voice/narrator.ts).
"""
from __future__ import annotations

import asyncio
import json
import re
import threading
from pathlib import Path

from app.config import DATA_DIR

VOICES = {"narrator": "en-IN-PrabhatNeural", "host": "en-IN-NeerjaNeural"}
RATES = {"narrator": "-3%", "host": "+0%"}
ROOT = Path(__file__).resolve().parents[3]
STATIC = ROOT / "frontend" / "public" / "voice"
CACHE = DATA_DIR / "voice-cache"
_lock = threading.Lock()
_pending: dict[str, threading.Event] = {}
_KEEP_CAPS = {"API", "CPU", "DNS", "TCP", "PR", "PRS", "CI", "MCP", "IRT", "ROI", "KPI", "KPIS", "AI", "SDK", "CSV", "PDF", "RBAC", "HTTP", "JSON", "OS", "UI", "DAG", "SLA", "LLM", "GST", "PAN"}


def norm(text: str) -> str:
    return re.sub(r"\s+", " ", text or "").strip()


def key(text: str, voice: str = "narrator") -> str:
    h = 0x811C9DC5
    for b in f"{voice}|{norm(text)}".encode("utf-8"):
        h ^= b
        h = (h * 0x01000193) & 0xFFFFFFFF
    return f"{h:08x}"


def spoken(text: str) -> str:
    """What the voice actually reads: the caption, smoothed for the ear (symbols, shouty words, hashes)."""
    t = norm(text)
    t = re.sub(r"^((?:[A-Z0-9&][\w&'+-]*\s){0,4}[A-Z0-9][\w&'+-]*): ", r"\1. ", t)   # "Trust Court: …" → "Trust Court. …" (app titles only)
    t = re.sub(r"₹\s?([\d,.]+)", r"\1 rupees", t).replace("₹", "rupee")
    t = re.sub(r"\b(\d)\.0\b", r"\1 point zero", t)
    t = re.sub(r"\b[0-9a-f]{12,}\b", "", t)                                    # hashes are for the screen
    t = t.replace("Ed25519", "Ed 25519").replace("nager.date", "Nager dot date").replace("⌘K", "Command K").replace("a11y", "accessibility").replace(" = ", " is ")
    t = t.replace("before/after", "before and after").replace("pallets/click", "pallets click")
    for a, b in (("→", " to "), ("·", ", "), (" — ", ", "), ("—", ", "), ("×", " times "), ("≥", " at least "), ("≤", " at most "),
                 ("/hour", " per hour"), ("/month", " per month"), ("/mo", " per month"), (" & ", " and "), ("…", "."), ("“", ""), ("”", ""), ("‘", "'"), ("’", "'")):
        t = t.replace(a, b)
    t = re.sub(r"\b([A-Z]{4,})\b", lambda m: m.group(1) if m.group(1) in _KEEP_CAPS else m.group(1).capitalize(), t)
    t = re.sub(r"\(\s*\)", "", t)
    return re.sub(r"\s+([,.;:!?])", r"\1", re.sub(r"\s+", " ", t)).strip()


async def _render(text: str, voice: str) -> tuple[bytes, list[list[float]]]:
    import edge_tts   # build/runtime extra: pip install edge-tts
    say = spoken(text)
    comm = edge_tts.Communicate(say, VOICES.get(voice, VOICES["narrator"]), rate=RATES.get(voice, "+0%"), boundary="WordBoundary")
    audio = bytearray(); words: list[list[float]] = []; pos = 0; n = max(1, len(say))
    async for ch in comm.stream():
        if ch["type"] == "audio":
            audio += ch["data"]
        elif ch["type"] == "WordBoundary":
            w = ch["text"]; i = say.find(w, pos)
            if i >= 0:
                pos = i + len(w)
            t0 = ch["offset"] / 1e7; t1 = t0 + ch["duration"] / 1e7
            words.append([round(t0, 3), round(t1, 3), round(pos / n, 4)])
    if not audio:
        raise RuntimeError("the voice service returned no audio")
    return bytes(audio), words


def render(text: str, voice: str = "narrator") -> tuple[bytes, list[list[float]]]:
    return asyncio.run(_render(text, voice))


def _entry(words: list[list[float]]) -> dict:
    return {"d": round(words[-1][1] + 0.25, 3) if words else 0, "w": words}


def static_manifest() -> dict:
    try:
        return json.loads((STATIC / "manifest.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def line(text: str, voice: str = "narrator") -> dict:
    """Return where the audio for this line lives, rendering it into the cache if no one has yet."""
    k = key(text, voice)
    man = static_manifest()
    if k in man:
        return {"key": k, "url": f"/voice/{k}.mp3", **man[k], "source": "static"}
    meta = CACHE / f"{k}.json"
    if meta.exists():
        return {"key": k, "url": f"/api/voice/cache/{k}.mp3", **json.loads(meta.read_text(encoding="utf-8")), "source": "cache"}
    with _lock:                                   # one render per key even when the conductor and a client ask together
        ev = _pending.get(k); mine = ev is None
        if mine:
            ev = _pending[k] = threading.Event()
    if not mine:
        ev.wait(30)
        if meta.exists():
            return {"key": k, "url": f"/api/voice/cache/{k}.mp3", **json.loads(meta.read_text(encoding="utf-8")), "source": "cache"}
        raise RuntimeError("render failed")
    try:
        audio, words = render(text, voice)
        CACHE.mkdir(parents=True, exist_ok=True)
        (CACHE / f"{k}.mp3").write_bytes(audio)
        e = _entry(words); meta.write_text(json.dumps(e), encoding="utf-8")
        return {"key": k, "url": f"/api/voice/cache/{k}.mp3", **e, "source": "rendered"}
    finally:
        with _lock:
            _pending.pop(k, None)
        ev.set()


def prewarm(texts: list[str], voice: str = "narrator") -> None:
    """Render upcoming lines in the background so they are cached before anyone asks. Failures are silent (Vault, offline)."""
    todo = [t for t in dict.fromkeys(norm(x) for x in texts) if t and key(t, voice) not in static_manifest() and not (CACHE / f"{key(t, voice)}.json").exists()]
    if not todo:
        return

    def work():
        for t in todo:
            try:
                line(t, voice)
            except Exception:  # noqa: BLE001
                return
    threading.Thread(target=work, daemon=True).start()

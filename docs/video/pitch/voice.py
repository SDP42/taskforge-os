"""Render the narration for every scene with edge-tts (free en-IN neural voice) and keep word timings for captions.

Run with the backend venv (it has edge-tts):  backend/.venv/bin/python docs/video/pitch/voice.py [ids,...]
Writes .work/pitch-video/audio/<id>.mp3 and <id>.json: {"dur", "words": [[start, end, text, charpos]], "cues": [sentence starts]}.
"""
import asyncio
import json
import os
import re
import subprocess
import sys
from pathlib import Path

import edge_tts

HERE = Path(__file__).parent
SET = os.environ.get("VIDEO", "pitch")  # "pitch3" (the 5:40 submission pitch), "pitch" (the first cut) or "demo" (full prototype demo); scenes in docs/video/<SET>/
OUT = HERE.parents[2] / ".work" / f"{SET}-video" / "audio"
VOICE, RATE = "en-IN-NeerjaNeural", {"demo": "+5%", "pitch2": "+0%"}.get(SET, "+0%")


async def render(text: str, mp3: Path) -> dict:
    comm = edge_tts.Communicate(text, VOICE, rate=RATE, boundary="WordBoundary")
    audio, words, pos = bytearray(), [], 0
    async for ch in comm.stream():
        if ch["type"] == "audio":
            audio += ch["data"]
        elif ch["type"] == "WordBoundary":
            w = ch["text"]
            i = text.find(w, pos)
            if i < 0:
                i = pos
            pos = i + len(w)
            words.append([ch["offset"] / 1e7, (ch["offset"] + ch["duration"]) / 1e7, w, i])
    mp3.write_bytes(bytes(audio))
    dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(mp3)],
                               capture_output=True, text=True).stdout)
    starts = [0] + [m.end() for m in re.finditer(r"[.!?](\s+|$)", text)][:-1]
    cues = []
    for s in starts:
        w = next((w for w in words if w[3] >= s), None)
        cues.append(round(w[0], 2) if w else 0.0)
    return {"dur": round(dur, 2), "words": words, "cues": cues}


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    only = sys.argv[1].split(",") if len(sys.argv) > 1 else None
    total = 0.0
    for sc in json.loads((HERE.parent / SET / "scenes.json").read_text()):
        if only and not any(sc["id"].startswith(o) for o in only):
            continue
        r = await render(sc["say"], OUT / f"{sc['id']}.mp3")
        (OUT / f"{sc['id']}.json").write_text(json.dumps(r))
        total += r["dur"]
        print(f"{sc['id']:16} {r['dur']:5.1f}s  cues {r['cues']}")
    print(f"narration total {total:.1f}s")


asyncio.run(main())

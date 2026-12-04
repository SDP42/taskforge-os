"""Render every fixed narration line to frontend/public/voice (committed): `python -m app.voice.build [--force] [--dry]`.

Collects: each story's intro, step lines, decision lines and endings (values filled from the story's recording, which is
what replays and seeded live runs say), plus the live-feature lines in frontend/src/voice/lines.json. Lines already
rendered are kept; files no longer referenced are removed. Needs network access to the voice service and an open Vault.
"""
from __future__ import annotations

import asyncio
import json
import re
import sys

from app.story import conductor
from app.voice import tts

LINES = tts.ROOT / "frontend" / "src" / "voice" / "lines.json"
PH = re.compile(r"\{([a-zA-Z_]\w*)\}")


def story_lines() -> list[str]:
    out: list[str] = []
    for p in sorted(conductor.STORIES.glob("*.yaml")):
        s = conductor.load_story(p)
        try:
            rec = json.loads((conductor.RECORDINGS / f"{s.id}.json").read_text(encoding="utf-8")).get("steps", {})
        except (OSError, ValueError):
            rec = {}
        env: dict = {"seed": s.seed, **s.vars}

        def add(t: str):
            if all(v in env for v in PH.findall(t)):
                out.append(conductor.fill(t, env))
        add(s.intro or f"{s.title}. {s.logline}")
        for ch in s.chapters:
            for si, st in enumerate(ch.steps):
                add(st.say or st.caption)
                if st.decision:
                    add(st.decision.say or st.decision.prompt)
                r = rec.get(f"{ch.id}.{si}")
                if isinstance(r, dict):
                    env.update(r.get("vars", {})); env["summary"] = r.get("summary", "")
        for e in s.endings:
            add(e.say or e.summary)
    return out


def all_lines() -> list[str]:
    feature = list(json.loads(LINES.read_text(encoding="utf-8")).values())
    return list(dict.fromkeys(tts.norm(t) for t in story_lines() + feature if tts.norm(t)))


async def main(force: bool = False, dry: bool = False) -> None:
    tts.STATIC.mkdir(parents=True, exist_ok=True)
    man = {} if force else tts.static_manifest()
    lines = all_lines(); keys = {tts.key(t): t for t in lines}
    todo = [(k, t) for k, t in keys.items() if k not in man or not (tts.STATIC / f"{k}.mp3").exists()]
    print(f"{len(lines)} lines · {len(todo)} to render")
    if dry:
        for k, t in todo:
            print(k, "|", tts.spoken(t))
        return
    sem = asyncio.Semaphore(4); failed = 0

    async def one(k: str, t: str):
        nonlocal failed
        async with sem:
            for attempt in range(3):
                try:
                    audio, words = await tts._render(t, "narrator")
                    (tts.STATIC / f"{k}.mp3").write_bytes(audio); man[k] = tts._entry(words)
                    print("✓", k, tts.spoken(t)[:70]); return
                except Exception as e:  # noqa: BLE001
                    if attempt == 2:
                        failed += 1; print("✗", k, e)
                    await asyncio.sleep(1.5 * (attempt + 1))
    await asyncio.gather(*(one(k, t) for k, t in todo))
    man = {k: v for k, v in man.items() if k in keys}
    for f in tts.STATIC.glob("*.mp3"):
        if f.stem not in man:
            f.unlink()
    (tts.STATIC / "manifest.json").write_text(json.dumps(man, separators=(",", ":"), sort_keys=True), encoding="utf-8", newline="\n")
    size = sum(f.stat().st_size for f in tts.STATIC.glob("*.mp3"))
    print(f"manifest: {len(man)} lines · {size / 1e6:.1f} MB · {failed} failed")


if __name__ == "__main__":
    asyncio.run(main(force="--force" in sys.argv, dry="--dry" in sys.argv))

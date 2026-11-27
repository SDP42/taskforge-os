# Demo video — how it is made

The demo video (`docs/TaskForge-OS-Demo.mp4`) is generated from the **live prototype**, not edited by hand:

1. `scenes.mjs` — 37 scenes: problem → solution → live demo of every feature → evidence → close.
   Each scene has narration text and the clicks/scrolls performed while it is spoken.
2. `record.mjs` — Playwright drives a GPU-accelerated headless Chrome at 1600×900, records each scene,
   overlays a visible cursor, chapter label and sentence captions, and narrates with the macOS
   neural voice **Tara (English, India)** via `say`.
3. `build.py` — trims each clip to its narration window, loudness-normalises the voice (EBU R128), and
   concatenates everything into one H.264/AAC MP4.

```bash
# servers must be running: backend on :8077, frontend on :5173
cd docs/video && npm i playwright-core@1.55.0
node record.mjs            # or: node record.mjs 10,11   (only some scenes)
python3 build.py
```

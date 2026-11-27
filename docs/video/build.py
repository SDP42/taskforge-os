"""Cut each recorded clip to its narration window, mux Tara's narration, and concatenate the final MP4."""
import json
import subprocess
from pathlib import Path

here = Path(__file__).parent
meta = json.loads((here / "meta.json").read_text())
seg = here / "seg"
seg.mkdir(exist_ok=True)
order = sorted(meta)
lines = []
for sid in order:
    m = meta[sid]
    out = seg / f"{sid}.mp4"
    subprocess.run([
        "ffmpeg", "-y", "-v", "error", "-ss", f"{m['start']:.2f}", "-i", str(here / "clips" / f"{sid}.webm"),
        "-i", str(here / "audio" / f"{sid}.aiff"), "-t", f"{m['D'] + 0.9:.2f}", "-map", "0:v", "-map", "1:a",
        "-vf", "fps=30,scale=1600:900:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-preset", "medium", "-crf", "20",
        "-af", "apad,loudnorm=I=-16:TP=-1.5:LRA=11", "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-shortest", str(out)], check=True)
    lines.append(f"file '{out}'")
    print("segment", sid)
(here / "list.txt").write_text("\n".join(lines) + "\n")
final = here.parent.parent / "docs" / "TaskForge-OS-Demo.mp4"
subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(here / "list.txt"), "-c", "copy", str(final)], check=True)
d = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(final)], capture_output=True, text=True).stdout
print("BUILD_DONE", final, d.strip())

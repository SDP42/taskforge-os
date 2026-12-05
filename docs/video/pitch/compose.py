"""Compose and assemble the pitch video.

  backend/.venv/bin/python docs/video/pitch/compose.py [ids]      (needs Pillow and ffmpeg)

1. For every scene, render 30 fps frames: take the captured frame for each instant, apply the logged camera move as a
   smooth crop-zoom (live scenes are captured at 1.5x, so zooms up to 1.5x stay sharp), and composite the caption, chip,
   tag and label PNGs on top (they never zoom).
2. Encode each scene with its narration (delayed by the lead-in).
3. Join the scenes (dip to black between acts), lay a soft synthesized music bed under the voice with ducking, add a few
   sound effects, normalise loudness, and write docs/TaskForge-Pitch.mp4. All audio is generated here or by edge-tts, so
   there is no licensing question.
"""
import bisect
import json
import math
import os
import subprocess
import sys
from io import BytesIO
from pathlib import Path

from PIL import Image

HERE = Path(__file__).parent
ROOT = HERE.parents[2]
SET = os.environ.get("VIDEO", "pitch")  # "pitch" or "demo"; scenes in docs/video/<SET>/
WORK = ROOT / ".work" / f"{SET}-video"
OUT = ROOT / "docs" / f"TaskForge-{SET.title()}.mp4"
FPS, W, H = 30, 1920, 1080
SCENES = json.loads((HERE.parent / SET / "scenes.json").read_text())
META = json.loads((WORK / "meta.json").read_text())
ACT_ENDS = {"02-brand", "05-brief", "07-gates", "13-judge", "20-relay-live", "22-story", "23-arch", "24-wall"} if SET == "pitch" else {s["id"] for s in SCENES if s.get("act_end")}


def ease(x):  # cubic-bezier(.45,0,.2,1)-ish ease-in-out
    x = min(1.0, max(0.0, x))
    return 4 * x ** 3 if x < .5 else 1 - (-2 * x + 2) ** 3 / 2


def camera_at(cam, t):
    cx, cy, s = W / 2, H / 2, 1.0
    for k in cam:
        if t <= k["t"]:
            break
        p = ease((t - k["t"]) / max(k["dur"], 1e-3))
        cx, cy, s = cx + (k["cx"] - cx) * p, cy + (k["cy"] - cy) * p, s + (k["s"] - s) * p
    return cx, cy, s


def crop_box(cx, cy, s, dsf):
    w, h = W / s, H / s
    x = min(max(cx - w / 2, 0), W - w)
    y = min(max(cy - h / 2, 0), H - h)
    return (x * dsf, y * dsf, (x + w) * dsf, (y + h) * dsf)


def render_scene(sid):
    m = META[sid]
    src = WORK / "frames" / sid
    fj = json.loads((src / "frames.json").read_text())
    out = WORK / "comp" / sid
    out.mkdir(parents=True, exist_ok=True)
    for f in out.glob("*.jpg"):
        f.unlink()
    ovl = json.loads((WORK / "ovl" / f"{sid}.json").read_text()) if (WORK / "ovl" / f"{sid}.json").exists() else []
    pngs = {o["png"]: Image.open(o["png"]).convert("RGBA") for o in ovl}
    n = round(m["length"] * FPS)
    ts = fj.get("ts")
    cache_key, cache_bytes, img_cache = None, None, {}
    for k in range(n):
        t = k / FPS
        if ts is not None:
            idx = max(0, bisect.bisect_right(ts, t) - 1) if ts else 0
        else:
            idx = min(k, fj["n"] - 1)
        cx, cy, s = camera_at(m.get("cam", []), t) if m["kind"] == "live" else (W / 2, H / 2, 1.0)
        active = []
        for o in ovl:
            if o["from"] <= t < o["to"]:
                a = 1.0
                if o.get("fade"):
                    a = min(1.0, (t - o["from"]) / o["fade"], (o["to"] - t) / o["fade"])
                active.append((o["png"], round(a, 2)))
        key = (idx, round(cx, 1), round(cy, 1), round(s, 4), tuple(active))
        if key != cache_key:
            if idx not in img_cache:
                img_cache.clear()
                img_cache[idx] = Image.open(src / f"{idx:05d}.jpg").convert("RGB")
            im = img_cache[idx]
            if m["kind"] == "live":
                k_ = im.width / W
                x0, y0, x1, y1 = crop_box(cx, cy, s, k_)
                im = im.resize((W, H), Image.LANCZOS, box=(x0, y0, min(x1, im.width), min(y1, im.height)))
            elif im.size != (W, H):
                im = im.resize((W, H), Image.LANCZOS)
            if active:
                im = im.convert("RGBA")
                for p, a in active:
                    layer = pngs[p]
                    if a < 1:
                        layer = layer.copy()
                        layer.putalpha(layer.getchannel("A").point(lambda v, a=a: int(v * a)))
                    im.alpha_composite(layer)
                im = im.convert("RGB")
            buf = BytesIO()
            im.save(buf, "JPEG", quality=97, subsampling=0)
            cache_key, cache_bytes = key, buf.getvalue()
        (out / f"{k:05d}.jpg").write_bytes(cache_bytes)
    return n


def sh(args):
    subprocess.run(args, check=True)


def encode_scene(sid, first, last_of_act, first_of_act):
    m = META[sid]
    seg = WORK / "seg"
    seg.mkdir(exist_ok=True)
    vf = ["format=yuv420p"]
    if first_of_act:
        vf.insert(0, "fade=t=in:st=0:d=0.25")
    if last_of_act:
        vf.insert(0, f"fade=t=out:st={m['length'] - 0.3:.3f}:d=0.3")
    lead_ms = int(m["lead"] * 1000)
    sh(["ffmpeg", "-v", "error", "-y", "-framerate", str(FPS), "-i", str(WORK / "comp" / sid / "%05d.jpg"),
        "-i", str(WORK / "audio" / f"{sid}.mp3"), "-filter_complex",
        f"[1:a]adelay={lead_ms}|{lead_ms},apad,atrim=0:{m['length']:.3f},aresample=48000,aformat=channel_layouts=stereo[a]",
        "-map", "0:v", "-map", "[a]", "-vf", ",".join(vf), "-c:v", "libx264", "-preset", "slow", "-crf", "12", "-tune", "film",
        "-r", str(FPS), "-c:a", "pcm_s16le", "-t", f"{m['length']:.3f}", str(seg / f"{sid}.mov")])


def synth(name, expr, dur):
    p = WORK / "sfx" / f"{name}.wav"
    p.parent.mkdir(exist_ok=True)
    sh(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"aevalsrc='{expr}':s=48000:d={dur}", "-ac", "2", str(p)])
    return p


def assemble():
    ids = [s["id"] for s in SCENES]
    starts, t = {}, 0.0
    for sid in ids:
        starts[sid] = t
        t += META[sid]["length"]
    total = t
    lst = WORK / "seg" / "list.txt"
    lst.write_text("".join(f"file '{WORK / 'seg' / (sid + '.mov')}'\n" for sid in ids))
    joined = WORK / "joined.mov"
    sh(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(lst), "-c", "copy", str(joined)])
    # music bed: soft A-minor add9 pad with slow swell, synthesized (no licence needed)
    pad = synth("pad", "0.06*(sin(2*PI*110*t)+0.7*sin(2*PI*164.81*t)+0.6*sin(2*PI*220*t)+0.45*sin(2*PI*246.94*t)+0.35*sin(2*PI*329.63*t))"
                       "*(0.75+0.25*sin(2*PI*t/8))", f"{total + 1:.2f}")
    impact = synth("impact", "0.9*sin(2*PI*(48+40*exp(-12*t))*t)*exp(-5*t)", "0.9")
    whoosh = synth("whoosh", "0.35*(random(0)*2-1)*sin(PI*t/0.55)", "0.55")
    tick = synth("tick", "0.5*sin(2*PI*1800*t)*exp(-90*t)", "0.08")
    sfx = []
    if SET == "pitch":
        sfx = pitch_sfx(starts, impact, whoosh, tick)
    else:  # demo and pitch2: a soft whoosh into each new chapter, and an impact when the hook's library breaks
        sfx = [(whoosh, starts[ids[i + 1]] - 0.2, 0.16) for i, sid in enumerate(ids[:-1]) if sid in ACT_ENDS]
        if "01-hook" in starts:
            h = json.loads((WORK / "audio" / "01-hook.json").read_text())
            sfx.append((impact, starts["01-hook"] + META["01-hook"]["lead"] + h["cues"][2] + 0.3, 0.5))
    return mix(ids, starts, total, joined, pad, sfx)


def pitch_sfx(starts, impact, whoosh, tick):
    h = json.loads((WORK / "audio" / "01-hook.json").read_text())
    hook_red = starts["01-hook"] + META["01-hook"]["lead"] + h["cues"][2] + 0.3
    sfx = [(impact, hook_red, 0.55), (impact, starts["02-brand"] - 0.05, 0.35), (whoosh, starts["02-brand"] + 0.25 + 3.0, 0.25)]
    for sid in ("16-cb-live", "18-radar-live", "20-relay-live"):
        sfx.append((whoosh, starts[sid] - 0.2, 0.22))
    w = json.loads((WORK / "audio" / "24-wall.json").read_text())
    for i in range(6):
        sfx.append((tick, starts["24-wall"] + 0.25 + 0.2 + i * 0.55 * (0.88 ** i), 0.35))
    sfx.append((impact, starts["25-finale"] + META["25-finale"]["lead"] + json.loads((WORK / "audio" / "25-finale.json").read_text())["cues"][1] - 0.2, 0.4))
    return sfx


def mix(ids, starts, total, joined, pad, sfx):
    inputs = ["-i", str(joined), "-i", str(pad)]
    for f, _, _ in sfx:
        inputs += ["-i", str(f)]
    parts = [f"[1:a]volume=0.55,lowpass=f=1400,afade=t=in:d=2,afade=t=out:st={total - 3:.2f}:d=3[pad]",
             "[0:a]asplit=2[voice][key]", "[pad][key]sidechaincompress=threshold=0.02:ratio=6:attack=20:release=400[duck]"]
    mix = ["[voice]", "[duck]"]
    for i, (_, at, vol) in enumerate(sfx):
        ms = max(0, int(at * 1000))
        parts.append(f"[{i + 2}:a]volume={vol},adelay={ms}|{ms}[s{i}]")
        mix.append(f"[s{i}]")
    parts.append(f"{''.join(mix)}amix=inputs={len(mix)}:normalize=0:duration=first,loudnorm=I=-16:TP=-1.5:LRA=11[aout]")
    sh(["ffmpeg", "-v", "error", "-y", *inputs, "-filter_complex", ";".join(parts), "-map", "0:v", "-map", "[aout]",
        "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-tune", "film", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        "-c:a", "aac", "-b:a", "192k", "-ar", "48000", str(OUT)])
    d = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(OUT)], capture_output=True, text=True).stdout.strip()
    # chapters file for the upload description
    chap = [f"{int(starts[s['id']] // 60)}:{int(starts[s['id']] % 60):02d} {s.get('chapter') or 'TaskForge'}" for s in SCENES]
    seen, lines = set(), []
    for c in chap:
        k = c.split(" ", 1)[1]
        if k not in seen:
            seen.add(k)
            lines.append(c)
    (HERE.parent / SET / "chapters.txt").write_text("\n".join(lines) + "\n")
    print(f"BUILD_DONE {OUT} {float(d):.1f}s")


def main():
    only = sys.argv[1].split(",") if len(sys.argv) > 1 and sys.argv[1] != "assemble" else None
    ids = [s["id"] for s in SCENES]
    acts_first = {ids[0]} | {ids[i + 1] for i, s in enumerate(ids[:-1]) if s in ACT_ENDS}
    if not (len(sys.argv) > 1 and sys.argv[1] == "assemble"):
        for i, sid in enumerate(ids):
            if only and not any(sid.startswith(o) for o in only):
                continue
            n = render_scene(sid)
            encode_scene(sid, i == 0, sid in ACT_ENDS or i == len(ids) - 1, sid in acts_first)
            if os.environ.get("LEAN"):  # low disk: drop this scene's frames once its segment is encoded
                for d in (WORK / "comp" / sid, WORK / "frames" / sid):
                    for f in d.glob("*.jpg"):
                        f.unlink()
            print(f"composed {sid} {n} frames", flush=True)
    if not only:
        assemble()


main()

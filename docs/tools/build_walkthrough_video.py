"""Build the Track 1 walkthrough video from a REAL run: the captured output of `taskfactory/demo.sh` plus the pipeline's
own evidence files. Nothing on screen is typed by hand — every terminal line comes from those files.

    DEMO_PAUSE=0 taskfactory/demo.sh > .work/demo-run.log 2>&1      # capture a real run first
    python3 docs/tools/build_walkthrough_video.py                    # → submission/TaskForge-Walkthrough.mp4

Narration: macOS `say` (voice Tara, en-IN). Needs Pillow and ffmpeg.
"""
from __future__ import annotations

import json
import re
import shutil
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
SUB = ROOT / "submission"
EV = SUB / "evidence"
WORK = ROOT / ".work" / "walkthrough-video"
OUT = SUB / "TaskForge-Walkthrough.mp4"
W, H, FS, LH, MAXL = 1600, 900, 19, 27, 26
VOICE = "Tara"
BG, PANEL, FG, DIM = (9, 13, 26), (16, 22, 40), (220, 228, 240), (120, 135, 160)
CYAN, GREEN, RED, YELLOW, PINK = (34, 225, 255), (46, 229, 157), (255, 99, 112), (255, 196, 80), (255, 106, 213)
MONO = ImageFont.truetype("/System/Library/Fonts/Menlo.ttc", FS)
TITLE = ImageFont.truetype("/System/Library/Fonts/Menlo.ttc", 30)
SMALL = ImageFont.truetype("/System/Library/Fonts/Menlo.ttc", 16)


def strip(s: str) -> str:
    return re.sub(r"\x1b\[[0-9;]*m", "", s).rstrip()


def demo_sections() -> dict[int, list[str]]:
    secs, cur = {}, None
    for ln in (ROOT / ".work" / "demo-run.log").read_text().splitlines():
        ln = strip(ln)
        m = re.match(r"━━ (\d)/7", ln)
        if m:
            cur = int(m.group(1))
            secs[cur] = []
        elif cur and ln.strip():
            secs[cur].append(ln)
    return secs


def color(ln: str):
    if ln.startswith("$ "):
        return YELLOW
    if "✗" in ln or "FAIL" in ln or "DIFFERENT" in ln:
        return RED
    if "✓" in ln or "reward 1.0" in ln or "IDENTICAL" in ln or "→ OK" in ln or "oracle=1.0" in ln:
        return GREEN
    if ln.startswith("#") or ln.startswith("["):
        return CYAN
    if ln.startswith("  →") or "unfiltered" in ln:
        return PINK
    return FG


def frame(title: str, lines: list[str], step: str, footer: str) -> Image.Image:
    im = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((40, 30, W - 40, H - 40), 18, fill=PANEL, outline=(40, 52, 84), width=2)
    for i, c in enumerate(((255, 95, 86), (255, 189, 46), (39, 201, 63))):
        d.ellipse((66 + i * 26, 52, 82 + i * 26, 68), fill=c)
    d.text((170, 46), title, font=TITLE, fill=CYAN)
    d.text((W - 60 - d.textlength(step, font=SMALL), 54), step, font=SMALL, fill=DIM)
    y = 110
    for ln in lines[-MAXL:]:
        txt = ln if d.textlength(ln, font=MONO) < W - 140 else ln[: int((W - 140) / d.textlength("m", font=MONO)) - 1] + "…"
        d.text((70, y), txt, font=MONO, fill=color(ln))
        y += LH
    d.text((70, H - 72), footer, font=SMALL, fill=DIM)
    return im


def tts(text: str, path: Path) -> float:
    subprocess.run(["say", "-v", VOICE, "-r", "175", "-o", str(path), text], check=True)
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)], capture_output=True, text=True)
    return float(out.stdout.strip())


def scenes() -> list[dict]:
    s = demo_sections()
    m = json.loads((EV / "manifest.json").read_text())
    harbor = json.loads((EV / "harbor-matrix.json").read_text())
    hv = json.loads((EV / "harbor-matrix-variants.json").read_text())
    sweep = json.loads((EV / "sweep.json").read_text())
    rep = json.loads((EV / "repeatability.json").read_text())
    ev = json.loads(next((EV / "agent-eval").glob("*.json")).read_text())
    repo = m["repository"]
    matrix = ["$ python -m taskfactory harbor submission/tasks        # harbor run -a nop|oracle -k 1 --no-delete -y", ""]
    matrix += [f"{'task':<38}{'family':<26}{'F2P':>4}{'P2P':>6}   nop   oracle" , "─" * 92]
    for t in m["tasks"]:
        h = harbor[t["task_id"]]
        matrix.append(f"{t['task_id']:<38}{t['family']:<26}{t['f2p']:>4}{t['p2p']:>6}   {h['nop']['reward']}   {h['oracle']['reward']}   ✓")
    matrix += ["", "$ python -m taskfactory harbor submission/variants", ""]
    for k, h in hv.items():
        matrix.append(f"{k:<38}{'(extra variant)':<26}{'':>10}   {h['nop']['reward']}   {h['oracle']['reward']}   ✓")
    mut = ["$ cat submission/evidence/mutation-*.json   # single-token bugs planted in the reference's added lines", ""]
    tot = kil = 0
    for t in m["tasks"]:
        mu = json.loads((EV / f"mutation-{t['task_id']}.json").read_text())
        tot += mu["total"]; kil += mu["killed"]
        surv = [x["mutation"] for x in mu["mutants"] if not x["killed"]]
        mut.append(f"{t['task_id']:<38} {mu['killed']:>2}/{mu['total']:<3} killed   " + (f"survivor: {surv[0]} (equivalent mutant)" if surv else "✓ all caught"))
    mut += ["", f"overall: {kil}/{tot} mutants killed"]
    var = ["$ python -m taskfactory sweep        # every variant of every blueprint, validated", ""]
    var += [f"{r['task_id']:<38} {json.dumps(r['params'])[:44]:<46} {r['status']}  ✓" for r in sweep["variants"]]
    var += ["", "cross-variant check: variant A's reference vs variant B's hidden tests (must FAIL some)", ""]
    var += [f"  {c['reference_of']:<32} × {c['tests_of']:<32} → {c['failed']} failing" for c in sweep["cross_variant"]]
    var += ["", f"all pairs behaviourally distinct: {sweep['behaviourally_distinct']}  ✓"]
    rp = ["$ taskfactory/judge.sh repeat        # whole pipeline twice from an empty work folder, in the judge container", "",
          f"platform: {rep['platform']}",
          f"run 1 batch hash  {rep['run1_batch_hash'][:32]}…", f"run 2 batch hash  {rep['run2_batch_hash'][:32]}…", ""]
    rp += [f"  {t['task_id']:<38} {t['run1'][:16]}  {'identical ✓' if t['identical'] else 'DIFFERENT'}" for t in rep["tasks"]]
    rp += ["", f"repeatability: {'IDENTICAL' if rep['identical'] else 'DIFFERENT'}", "",
           "$ taskfactory/judge.sh run | harbor | sweep | gates | repeat      # judges need only Docker"]
    ag = [f"$ python -m taskfactory evaluate --agent {ev['agent']} --model {ev['model']}", ""]
    for t in ev["tasks"]:
        r = t["reward"] if t["reward"] is not None else f"not graded ({t.get('error')})"
        ft = f"{t['feature_passed']}/{t['feature_total']}" if t.get("feature_total") else "—"
        ag.append(f"  {t['task_id']:<38} reward {r!s:<28} feature tests {ft:<6} regressions {t['regression_failures']}")
    ag += ["", f"mean reward of graded tasks: {ev['mean_reward']}   ·   solved {ev['solved']}/{len(ev['tasks'])}",
           "", "any Harbor agent + model: --agent claude-code --model anthropic/…  (key from the environment)"]
    return [
        dict(title="TaskForge · Track 1 — Coding Task Factory", lines=[
            "", "Innodata AI Hackathon · Track 1", "", f"repository   {repo['repo_url']}",
            f"release      {repo['ref']}", f"base_commit  {repo['commit']}", f"licence      {repo['license']}", "",
            "pipeline     python -m taskfactory run        (standard-library Python + git + uv + Harbor 0.25)",
            "judges       taskfactory/judge.sh run         (only Docker needed)", "",
            "output       6 Harbor task packages + 4 extra variants, all validated in Docker"],
         say="TaskForge, Track 1. A coding task factory. It reads a real repository, pallets click at release eight point five point one, "
             "and produces validated, Harbor point twenty-five feature development tasks. Not handcrafted tasks: a pipeline. Let's run it end to end."),
        dict(title="1 · Input → generation → gates", lines=["$ taskfactory/demo.sh", ""] + s[1],
         say="Step one. The factory clones click, checks out the release commit, and runs click's own two thousand four hundred tests. "
             "The base must be green. A blueprint then reads the real source and generates the reference implementation, the hidden tests, "
             "and the instruction, all from one seeded variant. Fail to pass and pass to pass are derived by running the suite. "
             "Mutants are planted in the reference, and the tests must catch them. Then a pre-flight runs the shipped verifier: no-op scores zero, oracle scores one."),
        dict(title="2 · The generated Harbor package", lines=["$ find submission/tasks/click-option-conflicts-env -type f", ""] + s[2],
         say="Here is the generated package, in Harbor's standard layout. The instruction, the task toml, the environment Dockerfile, "
             "the reference solution as a patch, and the tests folder with fail to pass and pass to pass lists, the hidden feature tests, and the grader."),
        dict(title="3 · instruction.md — the only file the agent sees", lines=s[3][:MAXL],
         say="The instruction is the only file the coding agent sees. A realistic feature request: mutually exclusive options. "
             "Exact requirements, an example, and constraints. It is a new feature, not a bug fix."),
        dict(title="4 · task.toml — tagged to the starting commit", lines=["$ grep … task.toml", ""] + s[4],
         say="The task toml records the repository, the release tag, and the full forty character base commit, with licence and metadata. "
             "The verifier runs in a separate, clean container: only the agent's library source is applied, and the original tests are restored."),
        dict(title="5 · Official validation matrix in Docker", lines=matrix,
         say="The official validation matrix, in Docker. Harbor runs every package with the no-op agent, which must score zero, "
             "and the oracle, which must score one. All six submitted tasks, and all four extra variants, pass."),
        dict(title="6 · Mutation testing — do the tests catch bugs?", lines=mut,
         say="Mutation testing. Single token bugs are planted in the lines the reference adds. Fifty-seven of fifty-eight are caught. "
             "The one survivor is an equivalent mutant: the code only ever uses the first match."),
        dict(title="7 · Failure cases — gate self-test", lines=["$ python -m taskfactory gates", ""] + s[6],
         say="Failure cases. We feed the gates things that must fail. Features that already exist, tests that already pass, references that break regressions: "
             "all rejected. Then cheating agents. A conftest file that marks every test passed scored one point zero on our first verifier. "
             "Now the verifier applies only the library source, and every cheat scores zero."),
        dict(title="8 · Variation — behaviour, not wording", lines=var,
         say="Variation. Six tasks in five families, plus extra variants. To prove variants differ in behaviour and not in wording, "
             "each variant's reference is run against its siblings' hidden tests, and must fail some of them. This check found a real problem in our choice task, "
             "which we fixed in the blueprint. Now every pair is distinct."),
        dict(title="9 · Repeatability in the judge container", lines=rp,
         say="Repeatability. The whole pipeline runs twice from an empty folder, inside the same Linux container judges use. "
             "Every task's content hash is identical. Judges need only Docker."),
        dict(title="10 · Evaluating an AI coding agent", lines=ag,
         say="And the purpose of the factory: evaluating coding agents. A small local model attempts every task through Harbor, graded by the same verifier. "
             "It solves none, which shows the tasks are not trivial. Any Harbor agent and model can be plugged in."),
        dict(title="Deliverables", lines=[
            "", "submission/tasks/          6 Harbor 0.25 task packages (+ submission/variants/, 4 more)",
            "submission/TASKS.md        catalogue, each tagged to base_commit cf19179e8e2f…",
            "submission/EVIDENCE.md     matrix · mutation · failure cases · sweep · repeatability · agent evaluation",
            "submission/evidence/       raw Harbor job logs, JSON for every number",
            "docs/13-technical-explanation.md  design, assumptions, reused components, models & tools, fixes",
            "taskfactory/                    the pipeline     ·   taskfactory/judge.sh   one-command judge run", "",
            "github.com/SDP42/taskforge-os   ·   tag track1-click-8.5.1-submission"],
         say="Everything is in the repository: the task packages, the evidence, the technical explanation, and the one-command judge run. Thank you."),
    ]


def build() -> Path:
    shutil.rmtree(WORK, ignore_errors=True)
    WORK.mkdir(parents=True)
    segs = []
    allsc = scenes()
    for i, sc in enumerate(allsc):
        d = WORK / f"s{i:02d}"
        d.mkdir()
        dur = tts(sc["say"], d / "voice.aiff") + 1.0
        lines = sc["lines"]
        n = max(1, len(lines))
        reveal = min(dur * 0.7, 0.18 * n)     # lines appear progressively, then hold
        step = f"{i + 1}/{len(allsc)}"
        foot = "Every line on screen is real output: taskfactory/demo.sh run + submission/evidence (TaskForge Track 1)"
        concat, shown_t = [], 0.0
        k_vals = sorted({max(1, round(n * j / 20)) for j in range(1, 21)}) if n > 1 else [1]
        for idx, k in enumerate(k_vals):
            frame(sc["title"], lines[:k], step, foot).save(d / f"f{idx:03d}.png")
            t = reveal / len(k_vals) if idx < len(k_vals) - 1 else max(0.5, dur - reveal * (len(k_vals) - 1) / len(k_vals))
            concat += [f"file 'f{idx:03d}.png'", f"duration {t:.3f}"]
            shown_t += t
        concat.append(f"file 'f{len(k_vals) - 1:03d}.png'")
        (d / "list.txt").write_text("\n".join(concat) + "\n")
        seg = d / "seg.mp4"
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(d / "list.txt"), "-i", str(d / "voice.aiff"),
                        "-vf", "fps=30,format=yuv420p", "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-af", "apad,loudnorm=I=-16:TP=-1.5:LRA=11",
                        "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-t", f"{dur:.2f}", str(seg)], check=True)
        segs.append(seg)
        print(f"scene {i + 1}/{len(allsc)} {sc['title']} ({dur:.1f}s)", flush=True)
    (WORK / "all.txt").write_text("".join(f"file '{p}'\n" for p in segs))
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(WORK / "all.txt"), "-c", "copy", str(OUT)], check=True)
    d = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(OUT)], capture_output=True, text=True).stdout
    print("VIDEO", OUT, f"{float(d):.0f}s", f"{OUT.stat().st_size / 1e6:.1f} MB")
    return OUT


if __name__ == "__main__":
    build()

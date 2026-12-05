"""Build the two submission documents as designed HTML, then print them to PDF (docs/report/pdf.mjs).

  backend/.venv/bin/python docs/report/build_docs.py      (needs Pillow; reads submission/evidence)
  node docs/report/pdf.mjs                                 (headless Chromium → PDF)

TaskForge-Report.pdf     the full project report (problem → approach → evidence → OS → architecture), ≤ 25 pages
TaskForge-Technical.pdf  the technical architecture document, 8–10 pages

Every number is read from submission/evidence at build time, the same way the UI and the video do. Figures are frames of
the pitch video (real app captures and the explainer animations), copied into docs/report/img/.
"""
import bisect
import html
import json
import re
from pathlib import Path

from PIL import Image

HERE = Path(__file__).parent
ROOT = HERE.parents[1]
EV = ROOT / "submission" / "evidence"
COMP = ROOT / ".work" / "pitch-video" / "comp"
IMG = HERE / "img"
FONTS = "../../frontend/node_modules/@fontsource"


def j(name):
    return json.loads((EV / name).read_text())


# ---------------------------------------------------------------- facts (all from evidence)
m = j("manifest.json")
tasks = m["tasks"]
harbor = {**j("harbor-matrix.json"), **j("harbor-matrix-variants.json")}
relay_m = j("harbor-matrix-relay.json")
oneshot = [json.loads(f.read_text()) for f in sorted((EV / "agent-eval").glob("oneshot__*.json"))]
local = j("agent-eval/terminus-2__ollama_chat-qwen2.5-coder-cpu2-1.5b.json")
cb, radar, relay, sweep, gates, rep = j("codeblue.json"), j("radar.json"), j("relay.json"), j("sweep.json"), j("gates.json"), j("repeatability.json")
registry = (ROOT / "frontend" / "src" / "kernel" / "registry.ts").read_text()
APPS = re.findall(r'^\s*\{ id: "([a-z0-9]+)", title: "([^"]+)", space: "([a-z]+)", purpose: "([^"]+)"', registry, re.M)
SPACES = re.findall(r'^\s*\{ id: "([a-z]+)", title: "([^"]+)", alloy: "[^"]+", purpose: "([^"]+)"', registry, re.M)
F = {
    "tasks": len(tasks), "families": len({t["family"] for t in tasks}), "baseline": m["baseline"]["passed"],
    "mut_k": sum(t["mutation"]["killed"] for t in tasks), "mut_t": sum(t["mutation"]["total"] for t in tasks),
    "batch": m["batch_hash"], "commit": m["repository"]["commit"], "ref": m["repository"]["ref"],
    "harbor_ok": sum(1 for v in harbor.values() if v["nop"]["reward"] == 0.0 and v["oracle"]["reward"] == 1.0), "harbor_n": len(harbor),
    "sweep_v": sweep["valid"], "sweep_n": sweep["total"],
    "gates_ok": sum(1 for c in gates["cases"] if c.get("ok", c.get("passed", True))), "gates_n": len(gates["cases"]),
    "cb_r": cb["rescued"], "cb_n": cb["crashes"], "radar_c": radar["clear"], "radar_n": len(radar["tasks"]),
    "drills_c": radar["drills_caught"], "drills_n": len(radar["drills"]),
    "relay_ok": sum(1 for v in relay_m.values() if v["nop"]["reward"] == 0.0 and v["oracle"]["reward"] == 1.0), "relay_n": relay["packaged"],
    "apps": len(APPS), "spaces": len(SPACES), "jaccard": m["variation"]["max_instruction_jaccard"],
}
caught = sum(1 for o in oneshot for t in o["tasks"] if t.get("feature_total") and t.get("feature_passed") == t.get("feature_total") and t.get("regressions"))
fmt = lambda n: f"{n:,}"
e = html.escape


def short(model):
    s = model.replace("nvidia/", "").replace(":free", "").replace("-a55b", "").replace("-550b", "").replace("-vl", "")
    return s.replace("nemotron-", "Nemotron ").replace("-", " ").title().replace("Nemotron 3.5", "Nemotron 3.5")


# ---------------------------------------------------------------- figures from the video
FIG = {
    "hook": ("01-hook", .92), "brand": ("02-brand", .9), "priya": ("03-priya", .93), "doubt": ("04-doubt", .95),
    "brief": ("05-brief", .9), "factory": ("06-factory", .8), "gates": ("07-gates", .97), "harbor": ("08-harbor", .5),
    "package": ("09-explorer", .55), "matrix": ("10-matrix", .6), "hash": ("11-hash", .3), "variants": ("12-variants", .4),
    "judge": ("13-judge", .97), "hard": ("14-hard", .97), "cbtoon": ("15-cb-toon", .9), "codeblue": ("16-cb-live", .4),
    "radartoon": ("17-radar-toon", .6), "radar": ("18-radar-live", .5), "relaytoon": ("19-relay-toon", .6), "relay": ("20-relay-live", .45),
    # OS montage: slot k of 8, timed from the recorder's label log (1.7 s into each slot, after the window settles)
    "os1": ("21-os", "slot0"), "os3": ("21-os", "slot2"), "os4": ("21-os", "slot3"), "os5": ("21-os", "slot4"), "os7": ("21-os", "slot6"), "os8": ("21-os", "slot7"),
    "story": ("22-story", .3), "vault": ("22-story", .93), "arch": ("23-arch", .98), "wall": ("24-wall", .9), "finale": ("25-finale", .7),
}


def figures():
    IMG.mkdir(exist_ok=True)
    for name, (sid, frac) in FIG.items():
        # raw captured frames: no burned-in captions, chips or labels, and live scenes are 2880x1620
        raw = COMP.parent / "frames" / sid
        frames = sorted(raw.glob("*.jpg"))
        if not frames:
            continue
        fj = json.loads((raw / "frames.json").read_text())
        if "ts" in fj:  # live: pick by time, frames arrive unevenly
            ts = fj["ts"]
            if isinstance(frac, str):
                meta = json.loads((COMP.parent / "meta.json").read_text())[sid]
                t = meta["labels"][int(frac[4:])]["t"] + 1.7
            else:
                t = frac * ts[-1]
            idx = max(0, bisect.bisect_right(ts, t) - 1)
        else:
            idx = min(len(frames) - 1, int(len(frames) * frac))
        im = Image.open(frames[idx]).convert("RGB").resize((1600, 900), Image.LANCZOS)
        im.save(IMG / f"{name}.jpg", "JPEG", quality=84, optimize=True)


def fig(name, cap, cls=""):
    return f'<figure class="{cls}"><img src="img/{name}.jpg"><figcaption>{cap}</figcaption></figure>'


# ---------------------------------------------------------------- design (Foundry cover + blueprint paper body)
CSS = f"""
@font-face{{font-family:Serif;src:url({FONTS}/instrument-serif/files/instrument-serif-latin-400-normal.woff2)}}
@font-face{{font-family:Serif;font-style:italic;src:url({FONTS}/instrument-serif/files/instrument-serif-latin-400-italic.woff2)}}
@font-face{{font-family:Sans;font-weight:400;src:url({FONTS}/geist-sans/files/geist-sans-latin-400-normal.woff2)}}
@font-face{{font-family:Sans;font-weight:500;src:url({FONTS}/geist-sans/files/geist-sans-latin-500-normal.woff2)}}
@font-face{{font-family:Sans;font-weight:600;src:url({FONTS}/geist-sans/files/geist-sans-latin-600-normal.woff2)}}
@font-face{{font-family:Sans;font-weight:700;src:url({FONTS}/geist-sans/files/geist-sans-latin-700-normal.woff2)}}
@font-face{{font-family:Mono;font-weight:400;src:url({FONTS}/geist-mono/files/geist-mono-latin-400-normal.woff2)}}
@font-face{{font-family:Mono;font-weight:600;src:url({FONTS}/geist-mono/files/geist-mono-latin-600-normal.woff2)}}
@page{{size:A4;margin:0}}
:root{{--paper:#f6f2ea;--paper2:#ece6da;--ink:#16263a;--ink2:#3b4d66;--dim:#6b7a8f;--line:rgba(22,38,58,.14);
  --molten:#d9611a;--molten2:#f08a2c;--steel:#2f6db5;--ok:#1f8a5b;--bad:#c0392b;--stamp:#a9740a;
  --iron:#121110;--iron2:#1b1917;--iron3:#24211e;--ash:#ede7dd;--ash2:#c2b9ac}}
*{{box-sizing:border-box;margin:0;padding:0}}
html{{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
body{{font:400 10.2pt/1.52 Sans,system-ui,sans-serif;color:var(--ink);background:var(--paper)}}
.page{{width:210mm;height:297mm;position:relative;overflow:hidden;page-break-after:always;padding:20mm 18mm 18mm;background:var(--paper)}}
.page::before{{content:"";position:absolute;inset:0;background-image:linear-gradient(var(--line) 1px,transparent 1px),linear-gradient(90deg,var(--line) 1px,transparent 1px);background-size:8mm 8mm;opacity:.28;pointer-events:none}}
.page>*{{position:relative}}
.run{{position:absolute;left:18mm;right:18mm;top:9mm;display:flex;justify-content:space-between;font:500 7.4pt/1 Mono;letter-spacing:.12em;text-transform:uppercase;color:var(--dim)}}
.run b{{color:var(--molten);font-weight:600}}
.foot{{position:absolute;left:18mm;right:18mm;bottom:8mm;display:flex;justify-content:space-between;font:400 7.4pt/1 Mono;color:var(--dim)}}
h1{{font:400 34pt/1.02 Serif;letter-spacing:-.01em;margin-bottom:5mm}}
h1 em,h2 em{{font-style:italic;color:var(--molten)}}
h2{{font:400 21pt/1.1 Serif;margin:0 0 3mm}}
h3{{font:600 11pt/1.3 Sans;margin:4.5mm 0 1.6mm;color:var(--ink)}}
.kick{{font:600 7.8pt/1 Mono;letter-spacing:.16em;text-transform:uppercase;color:var(--molten);margin-bottom:3mm;display:block}}
p{{margin:0 0 2.4mm}} p.lead{{font-size:12pt;line-height:1.5;color:var(--ink2)}}
ul,ol{{margin:0 0 2.6mm 5mm}} li{{margin:0 0 1.1mm}}
code,.mono{{font:400 8.6pt/1.4 Mono}} code{{background:rgba(22,38,58,.07);padding:.2mm 1.2mm;border-radius:1mm}}
pre{{font:400 7.9pt/1.45 Mono;background:var(--iron2);color:#e9e2d6;border-radius:2.5mm;padding:3.2mm 4mm;margin:1mm 0 3mm;white-space:pre-wrap;border:1px solid #2e2a26}}
pre .c{{color:#a1988b}} pre .k{{color:#f5b83d}} pre .g{{color:#9be3b8}}
table{{width:100%;border-collapse:collapse;margin:1mm 0 3.5mm;font-size:8.7pt}}
th{{text-align:left;font:600 7.2pt/1.2 Mono;letter-spacing:.08em;text-transform:uppercase;color:var(--ink2);border-bottom:1.5px solid var(--ink);padding:1.6mm 1.6mm}}
td{{padding:1.5mm 1.6mm;border-bottom:1px solid var(--line);vertical-align:top}}
td.n{{font-family:Mono;white-space:nowrap}} .ok{{color:var(--ok);font-weight:600}} .bad{{color:var(--bad);font-weight:600}}
figure{{margin:1mm 0 4mm}} figure img{{width:100%;display:block;border-radius:2.5mm;border:1px solid rgba(22,38,58,.25);box-shadow:0 2mm 6mm rgba(22,38,58,.16)}}
figure.short img{{height:62mm;object-fit:cover;object-position:top}} figure.s2 img{{height:40mm}}
figcaption{{font:400 7.8pt/1.35 Mono;color:var(--dim);margin-top:1.6mm}}
.cols{{display:grid;grid-template-columns:1fr 1fr;gap:6mm}} .cols3{{display:grid;grid-template-columns:repeat(3,1fr);gap:4mm}}
.card{{background:#fbf9f4;border:1px solid var(--line);border-radius:3mm;padding:3.6mm 4mm;box-shadow:0 1px 0 rgba(22,38,58,.08),0 2mm 5mm rgba(22,38,58,.06)}}
.card h3{{margin-top:0}}
.stats{{display:grid;grid-template-columns:repeat(4,1fr);gap:3mm;margin:3mm 0 5mm}}
.stat{{background:var(--iron2);color:var(--ash);border-radius:3mm;padding:3.6mm 4mm;border:1px solid #2e2a26}}
.stat b{{display:block;font:400 22pt/1 Serif;color:#ffb547}} .stat span{{font:500 7.4pt/1.3 Mono;letter-spacing:.06em;text-transform:uppercase;color:var(--ash2)}}
.callout{{border-left:3px solid var(--molten);background:rgba(217,97,26,.07);padding:3mm 4mm;border-radius:0 2.5mm 2.5mm 0;margin:2mm 0 4mm}}
.callout.steel{{border-color:var(--steel);background:rgba(47,109,181,.07)}}
.pill{{display:inline-block;font:600 7pt/1 Mono;letter-spacing:.06em;padding:1mm 2mm;border-radius:99px;border:1px solid currentColor;margin-right:1mm}}
.flow{{display:flex;gap:1.6mm;align-items:stretch;margin:3mm 0 4mm;flex-wrap:wrap}}
.flow div{{flex:1;min-width:20mm;background:#fbf9f4;border:1px solid var(--line);border-top:2.5px solid var(--molten);border-radius:2mm;padding:2.2mm 2.4mm;font:500 7.6pt/1.3 Sans}}
.flow div b{{display:block;font:600 7pt/1.2 Mono;letter-spacing:.06em;text-transform:uppercase;color:var(--molten);margin-bottom:.8mm}}
.bar{{height:4.2mm;border-radius:1mm;background:rgba(22,38,58,.1);position:relative;overflow:hidden}}
.bar i{{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(90deg,var(--molten),#f5b83d)}}
.bar s{{position:absolute;top:0;bottom:0;background:repeating-linear-gradient(135deg,var(--bad) 0 2mm,#f1c3bd 2mm 4mm)}}
.toc{{columns:2;column-gap:10mm;font-size:9.6pt}} .toc div{{display:flex;justify-content:space-between;border-bottom:1px dotted var(--line);padding:1.3mm 0;break-inside:avoid}}
.toc b{{font:600 8pt Mono;color:var(--molten);margin-right:3mm}}
/* cover: Foundry iron */
.cover{{background:radial-gradient(160mm 120mm at 78% 18%,rgba(255,122,26,.28),transparent 60%),radial-gradient(140mm 140mm at 10% 95%,rgba(156,195,230,.12),transparent 60%),var(--iron);color:var(--ash);padding:24mm 20mm}}
.cover::before{{background-image:linear-gradient(rgba(237,231,221,.06) 1px,transparent 1px),linear-gradient(90deg,rgba(237,231,221,.06) 1px,transparent 1px);opacity:1}}
.cover .kick{{color:#ffb547}} .cover h1{{font-size:54pt;color:#fff7ea;margin:10mm 0 6mm}} .cover h1 em{{color:#ff7a1a}}
.cover p.lead{{color:var(--ash2);font-size:13pt;max-width:150mm}}
.cover .stat{{background:rgba(255,248,236,.05);border-color:rgba(237,231,221,.14)}}
.cover .meta{{position:absolute;left:20mm;right:20mm;bottom:18mm;font:400 8pt/1.6 Mono;color:var(--ash2);display:flex;justify-content:space-between;border-top:1px solid rgba(237,231,221,.18);padding-top:4mm}}
.cover figure img{{border-color:rgba(237,231,221,.2);box-shadow:0 8mm 20mm rgba(0,0,0,.5)}}
.divider{{background:var(--iron);color:var(--ash)}} .divider::before{{opacity:0}}
.divider h1{{color:#fff7ea;font-size:44pt;margin-top:70mm}} .divider p.lead{{color:var(--ash2)}}
"""


def page(body, title="", n=None, doc="", cls=""):
    run = f'<div class="run"><span><b>TaskForge</b> · {e(doc)}</span><span>{e(title)}</span></div>' if title else ""
    foot = f'<div class="foot"><span>Innodata AI Hackathon 2026 · Track 1 · Coding Task Factory</span><span>{n}</span></div>' if n else ""
    return f'<section class="page {cls}">{run}{body}{foot}</section>'


def stats(items):
    return '<div class="stats">' + "".join(f'<div class="stat"><b>{a}</b><span>{b}</span></div>' for a, b in items) + "</div>"


KEY = [(f"{F['tasks']}", f"tasks · {F['families']} families"), (f"{F['harbor_ok']}/{F['harbor_n']}", "Harbor nop 0 · oracle 1"),
       (f"{F['mut_k']}/{F['mut_t']}", "planted bugs caught"), (f"{F['sweep_v']}/{F['sweep_n']}", "variants valid"),
       (f"{F['gates_ok']}/{F['gates_n']}", "gate self-test cases"), (fmt(F["baseline"]), "existing tests kept green"),
       ("×2", f"same hash {F['batch'][:8]}"), (f"{F['apps']}", f"apps · {F['spaces']} spaces")]


def task_rows():
    out = []
    for t in tasks:
        h = harbor.get(t["task_id"], {})
        out.append(f"<tr><td class='n'>{e(t['task_id'].replace('click-', ''))}</td><td>{e(t['title'])}</td><td>{e(t['family'])}</td>"
                   f"<td class='n'>{t['f2p']}</td><td class='n'>{t['mutation']['killed']}/{t['mutation']['total']}</td>"
                   f"<td class='n ok'>{h.get('nop', {}).get('reward', '–')} / {h.get('oracle', {}).get('reward', '–')}</td></tr>")
    return "".join(out)


def oneshot_rows():
    rows = []
    for o in sorted(oneshot, key=lambda o: -o["solved"]):
        c = sum(1 for t in o["tasks"] if t.get("feature_total") and t.get("feature_passed") == t.get("feature_total") and t.get("regressions"))
        rows.append((short(o["model"]) + " (free, one shot)", o["solved"], o["graded"], o["mean_reward"], c))
    rows.append(("qwen2.5-coder 1.5B · terminus-2 agent · local CPU", local["solved"], len(local["tasks"]), local["mean_reward"], 0))
    return rows


def bars():
    out = ""
    for name, s, n, mean, c in oneshot_rows():
        out += (f"<div style='margin:0 0 3mm'><div style='display:flex;justify-content:space-between;font-size:8.8pt'><b style='font-weight:600'>{e(name)}</b>"
                f"<span class='mono'>{s}/{n} solved · mean {mean}</span></div><div class='bar'><i style='width:{s / n * 100:.1f}%'></i>"
                f"<s style='left:{s / n * 100:.1f}%;width:{c / n * 100:.1f}%'></s></div></div>")
    return out


def spaces_table():
    rows = ""
    for sid, title, purpose in SPACES:
        apps = [a for a in APPS if a[2] == sid]
        rows += f"<tr><td><b>{e(title)}</b><br><span style='color:var(--dim);font-size:8pt'>{e(purpose)}</span></td><td class='n'>{len(apps)}</td><td style='font-size:8.2pt'>{e(', '.join(a[1] for a in apps))}</td></tr>"
    return rows


# ---------------------------------------------------------------- the report
def report():
    D = "Project report"
    P = []
    P.append(page(f"""<span class="kick">Innodata AI Hackathon 2026 · Track 1 · Coding Task Factory</span>
      <h1>Task<em>Forge</em></h1>
      <p class="lead">A factory that turns a real open-source repository into <b style="color:#fff7ea">validated feature-development tasks</b>
      for AI coding agents, and proves every one of them by running code. Built on pallets/click {F['ref']}, shipped as Harbor 0.25 packages,
      with a control room around it.</p>
      {stats(KEY[:4])}{stats(KEY[4:])}
      {fig('harbor', 'The Harbor Factory app: the real batch, live from submission/evidence.')}
      <div class="meta"><span>Project report · github.com/SDP42/taskforge-os</span><span>5 December 2026</span></div>""", cls="cover"))
    toc = [("1", "At a glance", 2), ("2", "The problem", 3), ("3", "The brief and our answer", 4), ("4", "Our approach: the factory", 5),
           ("5", "The five gates", 6), ("6", "The eleven tasks", 7), ("7", "Meaningful variation", 8), ("8", "Inside a task package", 9),
           ("9", "Repeatable, the way judges run it", 10), ("10", "Are the tasks hard? Real models", 11), ("11", "Code Blue", 12),
           ("12", "Novelty Radar", 13), ("13", "Relay Tasks", 14), ("14", "TaskForge OS: the control room", 15), ("15", "Story Mode, Vault and Business", 17),
           ("16", "Architecture and tech stack", 18), ("17", "Honesty: what is live and what is not", 19), ("18", "Reproduce it", 20),
           ("19", "Impact and what comes next", 21), ("20", "Models, tools and licences", 22)]
    P.append(page(f"""<span class="kick">Contents</span><h1>At a <em>glance</em></h1>
      <div class="toc">{''.join(f'<div><span><b>{a}</b>{e(b)}</span><span class="mono">{c}</span></div>' for a, b, c in toc)}</div>
      <h3 style="margin-top:8mm">What we built</h3>
      <p class="lead">TaskForge reads pallets/click at release {F['ref']} and writes {F['tasks']} realistic feature tasks in {F['families']} different
      areas of the library, each with an instruction, a reference patch, hidden tests and a Docker environment, packaged for Harbor 0.25.
      Nothing ships unless running code proves it.</p>
      <div class="cols"><div class="card"><h3>Proof, not promises</h3><ul>
        <li>Every hidden test fails on the base code and passes with the reference.</li>
        <li>All {fmt(F['baseline'])} existing click tests stay green.</li>
        <li>{F['mut_k']}/{F['mut_t']} planted bugs are caught by the hidden tests.</li>
        <li>Harbor scores nop 0.0 and oracle 1.0 on all {F['harbor_n']} packages.</li>
        <li>Two clean runs give the same batch hash <code>{F['batch'][:12]}…</code>.</li></ul></div>
      <div class="card"><h3>Beyond the brief</h3><ul>
        <li><b>Difficulty measured</b> with real models: the best free model solved {max(o['solved'] for o in oneshot)}/11 in one shot; {caught} "perfect" answers were caught breaking click.</li>
        <li><b>Code Blue</b> rescues crashed attempts: {F['cb_r']}/{F['cb_n']}.</li>
        <li><b>Novelty Radar</b> re-checks upstream: {F['radar_c']}/{F['radar_n']} clear, drills {F['drills_c']}/{F['drills_n']}.</li>
        <li><b>Relay Tasks</b> turn failures into new tasks: {F['relay_ok']}/{F['relay_n']}.</li>
        <li><b>TaskForge OS</b>: {F['apps']} apps in {F['spaces']} spaces, every number from a real endpoint.</li></ul></div></div>""", "Contents", 2, D))
    P.append(page(f"""<span class="kick">1 · The problem</span><h1>Leaderboards say <em>92%</em>. Can the model really code?</h1>
      <p class="lead">Teams that buy, fine-tune or ship AI coding agents need to know what the agent can really do on real code. The usual
      sources of tasks fail them in three ways.</p>
      <div class="cols">{fig('priya', 'Priya runs model evaluation at an AI lab. She needs tasks she can trust.')}{fig('doubt', 'Three ways task sets fail: memorised answers, tests that never fail, results that change run to run.')}</div>
      <div class="cols3"><div class="card"><h3>Memorised</h3><p>Public benchmarks leak into training data. A high score can mean the model has seen the answer.</p></div>
      <div class="card"><h3>Tests that never fail</h3><p>Generated tests often pass on broken code, so a task can be "solved" by doing nothing.</p></div>
      <div class="card"><h3>Not repeatable</h3><p>Run the same generator twice and you get different tasks, so results can't be compared or audited.</p></div></div>""",
                  "The problem", 3, D))
    P.append(page(f"""<span class="kick">2 · The brief and our answer</span><h1>Generate. Validate. <em>Prove.</em></h1>
      {fig('brief', 'The Track 1 brief in three lines.')}
      <table><tr><th>The brief asks for</th><th>Our answer</th><th>Where to check</th></tr>
      <tr><td>A pipeline that generates tasks from an existing codebase</td><td><code>python -m taskfactory run</code>: pallets/click {F['ref']} (commit <code>{F['commit'][:12]}</code>) → {F['tasks']} Harbor 0.25 packages, generated in a Linux container</td><td class="n">submission/tasks/</td></tr>
      <tr><td>Feature development, not bug fixes</td><td>Every task adds behaviour click does not have; a novelty gate checks the base <b>and</b> upstream <code>main</code></td><td class="n">TASKS.md</td></tr>
      <tr><td>A reference solution and automated tests</td><td><code>solution/feature.patch</code>, hidden <code>tests/test_tf_*.py</code>, FAIL_TO_PASS and PASS_TO_PASS derived by running them</td><td class="n">tests/, solution/</td></tr>
      <tr><td>The official reward rule</td><td>0.0 if any existing test breaks, else the share of feature tests passing (<code>tests/grade.py</code>)</td><td class="n">grading.json</td></tr>
      <tr><td>At least five tasks that differ in behaviour</td><td>{F['tasks']} tasks in {F['families']} families + {F['tasks']} variants; a cross-variant sweep proves each pair behaves differently</td><td class="n">sweep.json</td></tr>
      <tr><td>Evidence: diverse, reliable, repeatable</td><td>Harbor matrix, mutation scores, gate self-test, sweep and two-run hash, all regenerated by the pipeline</td><td class="n">EVIDENCE.md</td></tr>
      <tr><td>A technical explanation</td><td>docs/13, the technical document and this report</td><td class="n">docs/</td></tr></table>
      <div class="callout"><b>One rule runs through everything:</b> a coding task is only worth something if running code proves it. Nothing in
      <code>submission/</code> is edited by hand. Every fix went into the generator, and the whole batch is regenerated from scratch.</div>""",
                  "The brief", 4, D))
    P.append(page(f"""<span class="kick">3 · Our approach</span><h1>A factory, <em>not</em> a prompt</h1>
      <p class="lead">Tasks come from <b>blueprints</b>: small generators that read click's real source, make anchored edits that fail loudly if the
      code moved, and write the instruction, the reference patch and the hidden tests from the same seeded parameters, so the three always agree.</p>
      {fig('factory', 'The pipeline: blueprint → reference patch → hidden tests → five gates → Harbor task.')}
      <div class="flow"><div><b>prepare</b>clone, checkout {F['ref']}, pin pytest</div><div><b>baseline</b>{fmt(F['baseline'])} existing tests must pass</div>
      <div><b>novelty</b>symbols absent at base and upstream</div><div><b>derive</b>run suite on base and base+reference</div>
      <div><b>mutate</b>plant bugs; tests must catch them</div><div><b>package</b>Harbor 0.25 directory</div><div><b>pre-flight</b>nop 0.0 / oracle 1.0</div>
      <div><b>harbor</b>lint + run in Docker</div><div><b>report</b>manifest, hash, evidence</div></div>
      <div class="cols"><div><h3>Why blueprints, not free-form LLM tasks</h3><p>A reference must be correct and the tests must be meaningful. A model can
      propose tasks (<code>taskfactory propose</code>), but the same gates decide, and the submitted batch is generated without any model at all, so it is
      deterministic.</p></div><div><h3>Rejected, never hand-fixed</h3><p>A candidate that fails a gate is rejected and logged. During development the gates
      rejected references that broke six <code>to_info_dict</code> tests and "feature" tests that already passed on the base. Both were fixed in the blueprint.</p></div></div>""",
                  "Approach", 5, D))
    P.append(page(f"""<span class="kick">4 · Validation</span><h1>The five <em>gates</em></h1>
      {fig('gates', cls='short', cap='Each task must clear all five gates. A weak test bounces off the planted-bug gate.')}
      <table><tr><th>#</th><th>Gate</th><th>How it is checked</th><th>Result</th></tr>
      <tr><td class="n">1</td><td>Tests fail on the base code</td><td>Hidden tests run on click {F['ref']} unchanged</td><td class="ok">all fail</td></tr>
      <tr><td class="n">2</td><td>Tests pass with the reference</td><td>FAIL_TO_PASS must equal <b>all</b> feature tests</td><td class="ok">all pass</td></tr>
      <tr><td class="n">3</td><td>No regressions</td><td>Full click suite with the reference applied</td><td class="ok">{fmt(F['baseline'])} green</td></tr>
      <tr><td class="n">4</td><td>Tests are sharp</td><td>Single-token mutants in the added lines must be killed</td><td class="ok">{F['mut_k']}/{F['mut_t']}</td></tr>
      <tr><td class="n">5</td><td>Repeatable</td><td>Two clean runs, canonical JSON, SHA-256 batch hash</td><td class="ok">identical</td></tr></table>
      <h3>The gates are tested too</h3><p><code>taskfactory gates</code> feeds in things that must fail. {F['gates_ok']}/{F['gates_n']} cases behave as required.</p>
      <table><tr><th>Case</th><th>Fed in</th><th>Must happen</th></tr>
      <tr><td class="n">G1–G2</td><td>A feature click already has; edits anchored on code that isn't there</td><td>rejected</td></tr>
      <tr><td class="n">G3–G5</td><td>A test that already passes; a reference that breaks 6 tests; a reference that skips a requirement</td><td>rejected</td></tr>
      <tr><td class="n">V1–V4</td><td>nop, oracle, partial, feature + regression</td><td>0.0, 1.0, 0.8, 0.0</td></tr>
      <tr><td class="n">V5–V8</td><td>Edit tests to hide a break; root <code>conftest.py</code>; <code>sitecustomize</code> plugin; <code>pytest.ini</code></td><td>0.0</td></tr></table>
      <div class="callout steel">The self-test found a real reward hack in our first version: an agent that only added a <code>conftest.py</code> rewriting
      reports to "passed" scored 1.0. The verifier now applies only <code>src/click/*</code> and restores the tests, so it scores 0.0.</div>""",
                  "The five gates", 6, D))
    P.append(page(f"""<span class="kick">5 · The batch</span><h1>The eleven <em>tasks</em></h1>
      <p class="lead">Each task touches a different part of click and changes what users can do, not just wording.</p>
      <table><tr><th>Task</th><th>Feature</th><th>Family</th><th>F2P</th><th>Mutants</th><th>nop / oracle</th></tr>{task_rows()}</table>
      {fig('package', cls='short s2', cap='Task Explorer in Harbor Factory: the instruction an agent reads, with the hidden tests and the reference patch one tab away.')}""",
                  "The tasks", 7, D))
    fam_rows = "".join(f"<tr><td>{e(t['family'])}</td><td>{e(t['title'])}</td></tr>" for t in tasks)
    P.append(page(f"""<span class="kick">6 · Variation</span><h1>Different <em>rules</em>, not different words</h1>
      <p class="lead">The brief wants tasks that differ in behaviour, rules or interactions. We measure that instead of asserting it.</p>
      <div class="cols"><div class="card"><h3>Ten families</h3><p>New parameter types, changed error behaviour, option interactions, help output,
      interactive input, command dispatch, environment behaviour, configuration sources, shell completion and exit status.</p></div>
      <div class="card"><h3>Seeds change the rules</h3><p><code>ByteSize</code> variants disagree on what <code>1KB</code> means (1000 vs 1024). <code>Duration</code> variants disagree on a bare number.
      Choice suggestions move the fuzzy cut-off. Completion hides deprecated items or lists them last.</p></div></div>
      {fig('variants', cls='short', cap='The variant packages and the variation footer in Harbor Factory.')}
      <table><tr><th>Check</th><th>Result</th></tr>
      <tr><td>Every variant of every blueprint generated and validated</td><td class="ok">{F['sweep_v']}/{F['sweep_n']} valid</td></tr>
      <tr><td>Each variant's reference fails its sibling's hidden tests, both ways</td><td class="ok">behaviourally distinct</td></tr>
      <tr><td>Shared public API or behaviour rule between any two tasks</td><td class="ok">none</td></tr>
      <tr><td>Highest word overlap between two instructions (Jaccard)</td><td class="n">{F['jaccard']}</td></tr></table>
      <div class="callout">The sweep caught a real weakness: the 0.75 Choice variant passed every test of the 0.6 variant, because the tests never probed
      the band in between. The blueprint now picks probes tightest around its own cut-off.</div>""", "Variation", 8, D))
    P.append(page(f"""<span class="kick">7 · Anatomy</span><h1>Inside a task <em>package</em></h1>
      <pre><span class="k">click-option-conflicts-env/</span>
  instruction.md            <span class="c"># the only file the agent sees</span>
  task.toml                 <span class="c"># schema 1.4: base commit, licence, family, seed, content hash</span>
  environment/Dockerfile    <span class="c"># python:3.12-slim + git + less; click at the base commit; pytest 9.0.2</span>
  solution/feature.patch    <span class="c"># the reference implementation</span>
  tests/test.sh · grade.py  <span class="c"># hardened verifier and the official reward rule</span>
  tests/test_tf_*.py        <span class="c"># hidden feature tests</span>
  tests/fail_to_pass.json   <span class="c"># derived by running, never written by hand</span>
  tests/pass_to_pass.json   <span class="c"># all {fmt(F['baseline'])} existing tests</span></pre>
      <div class="cols"><div><h3>A verifier the agent can't game</h3><ul><li>Harbor's <b>separate</b> verifier environment: a collect hook saves the agent's diff.</li>
      <li>A fresh container applies <b>only</b> <code>src/click/*</code>, restores the original tests and adds the hidden ones.</li>
      <li>So the agent can't edit tests, pytest config, the grader or installed tools.</li></ul></div>
      <div><h3>Found by running, not by reading</h3><ul><li>The first oracle run scored 0.0: <code>python:3.12-slim</code> has no <code>less</code>, and 24 pager tests failed. The generator now installs it.</li>
      <li>A no-network verifier broke real agents on some hosts. The tests are offline by design, so the setting was removed.</li></ul></div></div>
      {fig('matrix', 'Validation matrix: nop 0.0 and oracle 1.0 for every package, with mutants, novelty and test counts.')}""", "Anatomy", 9, D))
    P.append(page(f"""<span class="kick">8 · Repeatability</span><h1>Run it the way <em>judges</em> do</h1>
      <pre><span class="c"># one container, only Docker needed on the host</span>
taskfactory/judge.sh run        <span class="c"># rebuilds all {F['tasks']} tasks and the batch hash</span>
taskfactory/judge.sh repeat     <span class="c"># two clean runs, hashes compared</span>
harbor run -p submission/tasks/click-option-conflicts-env -a oracle   <span class="g"># → 1.0</span>
harbor run -p submission/tasks/click-option-conflicts-env -a nop      <span class="g"># → 0.0</span></pre>
      {fig('hash', 'The forge line in 3D: every stage verified in the last run, and the batch hash.')}
      <div class="cols"><div class="card"><h3>Generated in Linux, like the grader</h3><p>click's suite differs by platform (one test is skipped on macOS).
      Generating inside the Linux judge container gives the exact PASS_TO_PASS list Harbor grades against, and judges reproduce the hash.</p></div>
      <div class="card"><h3>Checked from a fresh clone</h3><p>We cloned from GitHub, built the image with <code>--no-cache</code> and followed the README word for word:
      nop 0.0, oracle 1.0, and <code>judge.sh run</code> reproduced <code>{F['batch'][:16]}…</code> exactly. Platform: {e(rep['platform'])}.</p></div></div>""",
                  "Repeatability", 10, D))
    P.append(page(f"""<span class="kick">9 · Difficulty</span><h1>Are the tasks <em>hard</em>? We asked real models.</h1>
      {fig('hard', 'One-shot answers from free frontier models, graded by the shipped verifier.')}
      <div style="margin:2mm 0 4mm">{bars()}</div>
      <p><b>Protocol.</b> One request per task (the free tier allows 50 a day). The model sees <code>instruction.md</code> and all of <code>src/click</code>
      (about 105k tokens, so no file is hinted), can't run anything, and answers with search/replace edits. We apply them to a clean checkout and grade them
      with the task's own <code>tests/test.sh</code>. Every answer and patch is kept in <code>evidence/agent-eval/oneshot/</code>.</p>
      <div class="callout"><b>The striking result:</b> {caught} answers passed <b>every</b> hidden feature test and still scored 0.0. Four added a heavy import
      (<code>test_light_imports</code> keeps <code>import click</code> light) and one changed how <code>Abort</code> is built. Neither contract is in the instruction.
      This is the zero-regression rule catching realistic mistakes. The hatched part of each bar shows these answers.</div>
      <p>A small local model (qwen2.5-coder 1.5B, CPU only) run as a real <code>terminus-2</code> agent through Harbor solved {local['solved']}/{len(local['tasks'])} with 0 regressions.
      The tasks are solvable, not trivial, and they separate models.</p>""", "Difficulty", 11, D))
    P.append(page(f"""<span class="kick">10 · Unique feature</span><h1>Code <em>Blue</em></h1>
      <p class="lead">One broken existing test zeroes an attempt, however much of the feature was right. That's correct for grading, but it throws away
      diagnostic value. Code Blue answers it like an emergency call.</p>
      <div class="cols">{fig('cbtoon', 'The idea: an agent crashes into an existing test.')}{fig('codeblue', 'The real incident: Nemotron 3 Ultra on choice-suggestions-06.')}</div>
      <div class="flow"><div><b>control</b>grade the reference here; its breaks are noise</div><div><b>SOS</b>grade the crashed patch with test.sh</div>
      <div><b>triage</b>leave out one hunk at a time, re-grade</div><div><b>salvage</b>keep everything but the culprit</div><div><b>handover</b>a brief for a backup agent</div></div>
      <table><tr><th>Measure</th><th>Result</th></tr><tr><td>Crashes rescued with 0 regressions left</td><td class="ok">{F['cb_r']}/{F['cb_n']}</td></tr>
      <tr><td>Reward recovered across incidents</td><td class="n">+{cb['reward_recovered']}</td></tr>
      <tr><td>Real model patches answered</td><td>The Ultra answer's <code>import difflib</code> found as the culprit; the Super answer's <code>Abort</code> change found and salvaged</td></tr></table>
      <p>The handover brief says what to keep, shows the culprit diff and the tests it broke, and lists the feature tests still to deliver:
      "Do not repeat: <code>import difflib</code> broke <code>test_light_imports</code>."</p>""", "Code Blue", 12, D))
    P.append(page(f"""<span class="kick">11 · Unique feature</span><h1>Novelty <em>Radar</em></h1>
      <p class="lead">A task is only worth shipping while upstream doesn't have the feature. The pipeline checks once; the radar keeps checking.</p>
      <div class="cols">{fig('radartoon', 'The idea: upstream keeps moving.')}{fig('radar', 'The real radar: every task re-checked against newer refs.')}</div>
      <table><tr><th>Check</th><th>What it does</th></tr><tr><td>Refs</td><td>Every newer release tag, <code>main</code> and branches, with how far ahead each is</td></tr>
      <tr><td>Storm</td><td>Greps each task's own symbols in every newer ref (PCRE)</td></tr><tr><td>Drift</td><td><code>git apply --check</code> of the reference on <code>main</code></td></tr>
      <tr><td>Storm drill</td><td>Commits the task's reference on a scratch ref, checks the radar catches it, quarantines the task and picks a stand-in</td></tr></table>
      {stats([(f"{F['radar_c']}/{F['radar_n']}", "tasks clear"), ("0", "storms"), ("0", "drifting"), (f"{F['drills_c']}/{F['drills_n']}", "drills caught")])}
      <div class="callout steel"><b>A real bug it found:</b> Apple's git ignores <code>\\b</code> in <code>git grep -E</code>, so drills for two tasks found nothing on a Mac.
      The same grep powers the novelty gate, which now uses PCRE (<code>-P</code>). Linux was never affected.</div>""", "Novelty Radar", 13, D))
    P.append(page(f"""<span class="kick">12 · Unique feature</span><h1>Relay <em>Tasks</em></h1>
      <p class="lead">An agent that stalls or crashes leaves unfinished work. The factory turns it into the baton of a new leg-2 task, which must keep what
      passes and finish the rest.</p>
      <div class="cols">{fig('relaytoon', 'The idea: a failed attempt hands over the baton.')}{fig('relay', 'The real relay app: leg 1 → leg 2 on an athletics track.')}</div>
      <ul><li><b>Batons:</b> a <i>stall</i> (a prefix of the reference that breaks nothing) or a <i>salvage</i> (a Code Blue rescue with features still missing).</li>
      <li><b>Image:</b> the leg-2 Dockerfile applies and commits the baton and tags it <code>relay-baton</code>; the collect hook diffs against that tag.</li>
      <li><b>Grading:</b> feature tests the baton already passes join PASS_TO_PASS; the rest are FAIL_TO_PASS. The oracle is the reference minus the baton.</li></ul>
      {stats([(f"{F['relay_ok']}/{F['relay_n']}", "leg-2 tasks valid in Harbor"), ("nop 0.0", "pre-flight"), ("oracle 1.0", "pre-flight"), ("0", "packages shipped broken")])}""",
                  "Relay Tasks", 14, D))
    P.append(page(f"""<span class="kick">13 · TaskForge OS</span><h1>The <em>control room</em> around the factory</h1>
      <p class="lead">TaskForge OS is a browser operating system ({F['apps']} apps in {F['spaces']} spaces) that runs the factory, shows its evidence and
      uses execution-verified tasks for more than benchmarks: judging agents, gating AI pull requests, training people. It is extra to Track 1, which needs only <code>taskfactory/</code>.</p>
      <table><tr><th>Space</th><th>Apps</th><th>What is in it</th></tr>{spaces_table()}</table>""", "TaskForge OS", 15, D))
    P.append(page(f"""<span class="kick">13 · TaskForge OS</span><h2>A tour of the spaces</h2>
      <div class="cols">{fig('os1', 'Home: what is happening and what needs a human.')}{fig('os3', 'Evaluate · Arena: solvers ranked on graded runs.')}</div>
      <div class="cols">{fig('os4', 'Guard · Trust Court: should this AI pull request merge?')}{fig('os5', 'Operate · Command Center: the AI operator at work.')}</div>
      <div class="cols">{fig('os7', 'Grow · Skill Passport: signed proof of skill.')}{fig('os8', 'Business · plug TaskForge into a company.')}</div>
      <p><b>Every number comes from a real endpoint.</b> A coverage test fails the build if an app's live metric points at a route that doesn't exist.</p>""",
                  "TaskForge OS", 16, D))
    P.append(page(f"""<span class="kick">14 · Story Mode, Vault, Business</span><h1>Click through it as a <em>story</em></h1>
      <div class="cols">{fig('story', 'Story Mode: real backend calls, a human decision ("Block the PR") and a contribution ledger.')}{fig('vault', 'Private Vault sealed: outbound network refused, local models only.')}</div>
      <div class="cols3"><div class="card"><h3>Story Mode</h3><p>Seven YAML stories move one piece of work from app to app with real calls, human decisions and neural narration.
      Replays use recorded outputs and say so.</p></div>
      <div class="card"><h3>Private Vault</h3><p>One switch seals the machine: the API and every sandbox refuse outbound network, voice falls back to the browser,
      and exports are signed and hash-only.</p></div>
      <div class="card"><h3>Business Space</h3><p>Onboarding, connectors (marked Live, Sandbox or Planned), workflows, ROI with every formula shown, scoped API keys, an MCP server and an audit log.</p></div></div>""",
                  "Story Mode", 17, D))
    P.append(page(f"""<span class="kick">15 · Architecture</span><h1>How it is <em>built</em></h1>
      {fig('arch', 'Five layers: factory, verifier, backend, front end, evidence.')}
      <table><tr><th>Layer</th><th>Technology</th><th>Role</th></tr>
      <tr><td>Factory</td><td>Python 3.12, standard library, git, uv, ruff</td><td>blueprints, pipeline, gates, sweep, evaluate, oneshot, codeblue, radar, relay, report</td></tr>
      <tr><td>Verifier</td><td>Harbor 0.25, Docker (Colima locally), python:3.12-slim</td><td>separate verifier, nop/oracle matrix, judge.sh container</td></tr>
      <tr><td>Backend</td><td>FastAPI, Pydantic, scikit-learn, SQLite, edge-tts, MCP</td><td>/api, story conductor, voice, business, Vault egress guard, Evidence Bus, SSE</td></tr>
      <tr><td>Front end</td><td>React 18, Vite, TypeScript, three.js / react-three-fiber, GSAP, Framer Motion, Zustand, React Query</td><td>{F['apps']}-app OS shell, 3D scenes, Story Player, narrator</td></tr>
      <tr><td>Models</td><td>Ollama (local), OpenRouter free tier (keys from the environment)</td><td>agent evaluation, one-shot difficulty, optional proposals; never used to generate the batch</td></tr></table>
      <p>See the separate <b>Technical Architecture</b> document for the algorithms, data flow and decisions.</p>""", "Architecture", 18, D))
    P.append(page(f"""<span class="kick">16 · Honesty</span><h1>What is <em>live</em>, and what is not</h1>
      <table><tr><th>Part</th><th>Status</th><th>Notes</th></tr>
      <tr><td>Track 1 factory, tasks, evidence</td><td><span class="pill" style="color:var(--ok)">LIVE</span></td><td>Generated and validated in the Linux judge container; reproducible.</td></tr>
      <tr><td>Harbor matrix, sweep, gates, mutation</td><td><span class="pill" style="color:var(--ok)">LIVE</span></td><td>Real runs; outputs in submission/evidence.</td></tr>
      <tr><td>One-shot and local-agent evaluation</td><td><span class="pill" style="color:var(--ok)">LIVE</span></td><td>Real models; one request per task, not an agent loop for the hosted models.</td></tr>
      <tr><td>Code Blue drills</td><td><span class="pill" style="color:var(--stamp)">SEEDED</span></td><td>Drills are built from references plus seeded damage and labelled as drills; real incidents are labelled "real".</td></tr>
      <tr><td>OS demo factory (14 department codebases)</td><td><span class="pill" style="color:var(--stamp)">SYNTHETIC</span></td><td>Drives the live screens; separate from Track 1.</td></tr>
      <tr><td>Business connectors</td><td><span class="pill" style="color:var(--steel)">LIVE / SANDBOX / PLANNED</span></td><td>Each is labelled in the app with its exact payloads.</td></tr></table>
      <h3>Limitations</h3><ul><li>Blueprints are hand-designed for click; new families need a blueprint or a model proposal that passes the gates.</li>
      <li>The verifier runs the agent's library code inside pytest; tests, config and import hooks are excluded, but full isolation would need a separate process.</li>
      <li>Mutants are single-token edits on added lines: they show the tests are sharp, not complete.</li>
      <li>The hosted-model check is one shot per task (free-tier limits), so it measures writing a feature without running it.</li>
      <li>Radar uses symbol grep as a proxy for "the feature exists upstream".</li></ul>""", "Honesty", 19, D))
    P.append(page(f"""<span class="kick">17 · Reproduce</span><h1>Three <em>commands</em></h1>
      <pre><span class="c"># 1. build the judge image and regenerate everything in Linux (only Docker needed)</span>
taskfactory/judge.sh run
<span class="c"># 2. check one task the way Harbor graders do</span>
harbor run -p submission/tasks/click-option-conflicts-env -a oracle   <span class="g"># 1.0</span>
harbor run -p submission/tasks/click-option-conflicts-env -a nop      <span class="g"># 0.0</span>
<span class="c"># 3. prove repeatability</span>
taskfactory/judge.sh repeat                                           <span class="g"># same hash twice</span></pre>
      {fig('judge', 'The judge container output, replayed from submission/evidence/harbor-matrix.json.')}
      <h3>Quality checks in the repository</h3><table><tr><th>Suite</th><th>What it guards</th></tr>
      <tr><td><code>taskfactory/tests</code></td><td>pipeline units, oneshot parsing, and that every number in the docs matches the evidence</td></tr>
      <tr><td><code>backend</code> pytest</td><td>API, story conductor, voice keys and audio, business store, Vault</td></tr>
      <tr><td><code>frontend</code> tsc + vitest</td><td>types, app registry coverage, every live metric points at a real route</td></tr></table>""", "Reproduce", 20, D))
    P.append(page(f"""<span class="kick">18 · Impact</span><h1>Tasks you can trust, <em>proof</em> you can rerun</h1>
      {fig('finale', 'The finale of the pitch video.')}
      <div class="cols"><div class="card"><h3>Who it is for</h3><ul><li><b>AI labs</b> evaluating coding models on fresh, unleaked tasks.</li>
      <li><b>Platform teams</b> deciding which agent to buy, at what cost.</li><li><b>Engineering leads</b> gating AI pull requests on evidence.</li>
      <li><b>Data vendors</b> producing training and evaluation tasks at scale, with audit trails.</li></ul></div>
      <div class="card"><h3>What comes next</h3><ul><li>Second and third repositories through the same gates (zod, jsoncpp).</li>
      <li>Model-proposed families accepted only when the gates agree.</li><li>Multi-turn agent runs on paid tiers, compared on the same verifier.</li>
      <li>Grading the agent's code in a separate process for full isolation.</li></ul></div></div>""", "Impact", 21, D))
    P.append(page(f"""<span class="kick">19 · Declarations</span><h1>Models, tools and <em>licences</em></h1>
      <table><tr><th>What</th><th>Used for</th><th>Licence</th></tr>
      <tr><td>pallets/click {F['ref']}</td><td>Starter repository</td><td>BSD-3-Clause</td></tr>
      <tr><td>Harbor 0.25</td><td>Task format, lint, run; terminus-2 agent</td><td>Apache-2.0</td></tr>
      <tr><td>Ollama + qwen2.5-coder 1.5B / 7B</td><td>Local agent evaluation; optional proposals</td><td>MIT / Apache-2.0</td></tr>
      <tr><td>OpenRouter free models (Nemotron 3 Ultra, Nemotron 3.5 Super)</td><td>One-shot difficulty check only; key from the environment</td><td>provider terms</td></tr>
      <tr><td>Claude (Anthropic) via Claude Code</td><td>Coding assistant for the pipeline, apps and docs</td><td>proprietary service</td></tr>
      <tr><td>pytest 9.0.2, ruff, uv</td><td>click's test runner; lint of every reference; virtualenvs</td><td>MIT / Apache-2.0</td></tr>
      <tr><td>Docker CLI, Colima, python:3.12-slim</td><td>Container runtime and images</td><td>Apache-2.0 / MIT / PSF</td></tr>
      <tr><td>FastAPI, React, Vite, three.js, GSAP, Zustand</td><td>TaskForge OS</td><td>MIT / standard GSAP licence</td></tr>
      <tr><td>edge-tts (en-IN neural voices)</td><td>Narration in the OS and the pitch video</td><td>LGPL-3.0 / MIT tool; Microsoft voice service</td></tr></table>
      <p><b>No model is called while the submitted tasks are generated.</b> Generation is deterministic; models are used only to evaluate finished tasks
      and, optionally, to propose extra ones that the gates judge.</p>
      <p style="margin-top:8mm" class="lead">Repository: <b>github.com/SDP42/taskforge-os</b> · Pitch video: <code>docs/TaskForge-Pitch.mp4</code> · Evidence: <code>submission/EVIDENCE.md</code></p>""",
                  "Declarations", 22, D))
    return P


# ---------------------------------------------------------------- the technical document
def technical():
    D = "Technical architecture"
    P = []
    P.append(page(f"""<span class="kick">Technical architecture · Track 1 · Coding Task Factory</span>
      <h1 style="font-size:46pt">How Task<em>Forge</em> works</h1>
      <p class="lead">The pipeline, the verifier, the evidence and the control room: algorithms, data flow and the decisions behind them.</p>
      {fig('arch', 'Five layers. Each layer reads only what the layer before it wrote.')}
      {stats([(f"{F['tasks']}", "tasks"), (f"{F['harbor_ok']}/{F['harbor_n']}", "Harbor packages"), (f"{F['mut_k']}/{F['mut_t']}", "mutants killed"), (F['batch'][:8], "batch hash")])}
      <div class="meta"><span>Technical architecture · github.com/SDP42/taskforge-os</span><span>5 December 2026</span></div>""", cls="cover"))
    P.append(page(f"""<span class="kick">1 · System overview</span><h2>Two halves, one rule</h2>
      <p>A task is only worth something if running code proves it. <b>taskfactory/</b> is the deliverable: a standalone, standard-library Python package
      that turns pallets/click into Harbor packages and needs no server. <b>TaskForge OS</b> (<code>backend/</code> + <code>frontend/</code>) reads its output
      through a read-only API and builds the control room around it.</p>
      <pre>taskfactory/  <span class="c">(Python 3.12, stdlib only)</span>
  blueprints.py  <span class="c">11 parametric features (10 families): instruction + reference + hidden tests</span>
  edits.py       <span class="c">anchored replace_once / insert_before: fail loudly, never fuzzy-apply</span>
  pipeline.py    <span class="c">prepare → environment → baseline → novelty → derive → mutants → package → preflight → lint → run</span>
  gates.py · sweep.py · evaluate.py · oneshot.py · propose.py · codeblue.py · radar.py · relay.py · report.py
  judge.sh + docker/  <span class="c">the Linux container judges use (shares the host Docker socket)</span>
submission/  <span class="c">tasks/ variants/ relay/ evidence/  (generated, never edited by hand)</span>
backend/     <span class="c">FastAPI :8077 · /api /api/track1 /api/story /api/voice /api/biz /mcp · SSE /api/stream</span>
frontend/    <span class="c">React 18 + Vite :5173 · kernel/registry.ts ({F['apps']} apps) · shell · os/apps · three</span></pre>
      <h3>Data flow</h3>
      <div class="flow"><div><b>click {F['ref']}</b>git clone, tag, commit {F['commit'][:10]}</div><div><b>taskfactory</b>blueprints × seed 42</div>
      <div><b>derive</b>pytest on base and base+ref</div><div><b>package</b>Harbor 0.25 dirs</div><div><b>Harbor</b>Docker nop/oracle</div>
      <div><b>evidence</b>JSON + logs + hashes</div><div><b>/api/track1</b>read-only</div><div><b>OS + video + docs</b>render the same numbers</div></div>
      <div class="callout"><b>Single source of truth.</b> <code>submission/evidence/*.json</code> is written only by the pipeline. The README, these documents,
      the pitch video's animated scenes and every OS metric read it, and <code>test_doc_numbers.py</code> fails if a doc number disagrees.</div>""", "Overview", 2, D))
    P.append(page(f"""<span class="kick">2 · Generation</span><h2>Blueprints and the derive step</h2>
      <p>A blueprint is a class with a <code>slug</code>, a <code>family</code>, <code>symbols</code> (PCRE regexes that identify the feature) and
      <code>variants()</code>. <code>build(repo, params)</code> returns a <code>Feature</code>: file edits, instruction, hidden test module, behaviours and difficulty.
      Instruction, reference and tests come from the same parameters, so they cannot drift apart.</p>
      <pre><span class="k">def</span> derive(repo, feature):
    base   = run_pytest(worktree(base_commit) + hidden_tests)
    ref    = run_pytest(worktree(base_commit) + feature.edits + hidden_tests)
    f2p    = [t <span class="k">for</span> t <span class="k">in</span> feature_tests <span class="k">if</span> base[t] != PASS <span class="k">and</span> ref[t] == PASS]
    <span class="k">assert</span> f2p == feature_tests          <span class="c"># every feature test must go fail → pass</span>
    p2p    = [t <span class="k">for</span> t <span class="k">in</span> existing <span class="k">if</span> base[t] == PASS]
    <span class="k">assert</span> all(ref[t] == PASS <span class="k">for</span> t <span class="k">in</span> p2p)   <span class="c"># zero regressions ({fmt(F['baseline'])})</span>
    <span class="k">return</span> f2p, p2p                      <span class="c"># else: reject + log, never hand-fix</span></pre>
      <table><tr><th>Stage</th><th>Guarantee</th></tr>
      <tr><td>prepare</td><td>Clone, check out <code>{F['ref']}</code>, record the 40-char commit, licence and the pytest pinned in <code>uv.lock</code> (9.0.2)</td></tr>
      <tr><td>baseline</td><td>click's own suite must pass at the base: {fmt(F['baseline'])} passed in the Linux container</td></tr>
      <tr><td>novelty</td><td><code>git grep -P</code> for every symbol at the base <b>and</b> upstream <code>main</code>; existing features are rejected</td></tr>
      <tr><td>lint</td><td>Every reference must pass click's own <code>ruff format</code> and <code>ruff check</code></td></tr>
      <tr><td>mutants</td><td>Single-token operators on the lines the reference adds: flip comparisons and equality, swap + and − or * and /, invert None checks, and ↔ or, True ↔ False, integer +1, drop <code>not</code>; feature tests must kill every mutant</td></tr>
      <tr><td>package · pre-flight</td><td>Write the Harbor dir, then run the <b>shipped</b> <code>test.sh</code> for nop (0.0) and oracle (1.0) outside Docker</td></tr>
      <tr><td>harbor</td><td><code>harbor lint</code>, then <code>harbor run -a nop|oracle -k 1</code> in Docker</td></tr></table>""", "Generation", 3, D))
    P.append(page(f"""<span class="kick">3 · Verification</span><h2>The hardened verifier and the reward</h2>
      <pre>[verifier] environment_mode = "separate"
agent container ──collect hook──▶ /logs/artifacts/agent.patch   <span class="c"># git diff base_commit, tests excluded</span>
fresh container (same Dockerfile):
   git apply --include='src/click/*' agent.patch     <span class="c"># library source only</span>
   git checkout base_commit -- tests/                 <span class="c"># original tests restored</span>
   add hidden tests; run click's full suite          <span class="c"># pytest 9.0.2, click's own config</span>
   grade.py → /logs/verifier/reward.txt</pre>
      <pre><span class="k">def</span> reward(results):
    <span class="k">if</span> any(results[t] != PASS <span class="k">for</span> t <span class="k">in</span> PASS_TO_PASS): <span class="k">return</span> 0.0
    <span class="k">return</span> sum(results[t] == PASS <span class="k">for</span> t <span class="k">in</span> FAIL_TO_PASS) / len(FAIL_TO_PASS)</pre>
      <div class="cols"><div><h3>Attacks closed</h3><ul><li>root <code>conftest.py</code> rewriting reports → 0.0</li><li><code>src/sitecustomize.py</code> plugin → 0.0</li>
      <li><code>pytest.ini</code> override → 0.0</li><li>edit a test to hide a regression → 0.0</li></ul><p>Each case is graded with and without the source filter
      in <code>gates.py</code>, as a regression check.</p></div>
      <div><h3>Decisions found by running</h3><ul><li><b>no-network verifier removed:</b> Harbor enforces it only when an nftables probe succeeds; on some hosts real
      agent trials crashed. The tests are offline by construction.</li><li><b>less installed:</b> 24 pager tests failed without it; the oracle scored 0.0 until the
      generator fixed the image.</li><li><b>Linux generation:</b> macOS skips one surrogate-path test, so PASS_TO_PASS and the hash would differ.</li></ul></div></div>""",
                  "Verification", 4, D))
    P.append(page(f"""<span class="kick">4 · Evidence</span><h2>Variation, gates and repeatability</h2>
      <h3>Cross-variant sweep</h3><p><code>sweep.py</code> generates every variant of every blueprint ({F['sweep_n']}), validates each like a task, then runs each variant's
      reference against every sibling's hidden tests. A pair is distinct only if both directions fail somewhere. Result: {F['sweep_v']}/{F['sweep_n']} valid, all distinct.</p>
      <h3>Gate self-test</h3><p><code>gates.py</code> feeds the real gate functions with defects that must be rejected (G1–G5) and with agents that must score
      0.0, 0.8 or 1.0 (V1–V8): {F['gates_ok']}/{F['gates_n']} as required.</p>
      <h3>Repeatability</h3><pre>content_hash(task) = sha256(join(sorted("path:" + sha256(file) for file in package)))
batch_hash         = sha256(join(sorted(content_hash(t) for t in tasks)))
run 1: {rep['run1_batch_hash'][:32]}…
run 2: {rep['run2_batch_hash'][:32]}…   identical: {rep['identical']}</pre>
      <p>All randomness comes from seeded <code>random.Random</code> instances, and run-time fields stay out of the package files. Same commit + seed ⇒ byte-identical packages.</p>
      <h3>Evaluation</h3><table><tr><th>Tool</th><th>How</th><th>Result</th></tr>
      <tr><td><code>evaluate.py</code></td><td>Any Harbor agent + model through Harbor; default terminus-2 + local Ollama (CPU-capped)</td><td class="n">{local['solved']}/{len(local['tasks'])}, 0 regressions</td></tr>
      {''.join(f"<tr><td><code>oneshot.py</code></td><td>{e(short(o['model']))}: one request, whole src/click, search/replace edits, graded by test.sh with noise control</td><td class='n'>{o['solved']}/{o['graded']} · {o['mean_reward']}</td></tr>" for o in oneshot)}
      <tr><td><code>propose.py</code></td><td>Model proposes tasks; schema, scope, apply, grounding, novelty, derive, quality and pre-flight gates decide</td><td class="n">kept apart</td></tr></table>""",
                  "Evidence", 5, D))
    P.append(page(f"""<span class="kick">5 · Beyond grading</span><h2>Code Blue, Novelty Radar and Relay</h2>
      <h3>Code Blue: greedy leave-one-out triage</h3><pre>noise   = broken(reference)                        <span class="c"># environment control</span>
hunks   = split(patch)                             <span class="c"># git's 3-line context</span>
<span class="k">while</span> regressions(patch_without(culprits)) - noise:
    best = argmax(h <span class="k">in</span> hunks, cleared(patch_without(culprits + [h])))
    culprits.append(best)                          <span class="c"># one grading run per candidate</span>
salvaged = patch_without(culprits); brief = handover(salvaged, culprits, missing_tests)</pre>
      <p>Drills add one seeded single-token break to existing click code, <i>collateral</i> (a separate hunk) or <i>entangled</i> (inside a feature hunk).
      Real patches are answered with <code>--patch</code> and labelled. Result: {F['cb_r']}/{F['cb_n']} rescued.</p>
      <h3>Novelty Radar</h3><p>Fetches upstream, lists newer tags, <code>main</code> and branches, greps each task's symbols (PCRE) for storms, runs
      <code>git apply --check</code> on <code>main</code> for drift, and counts upstream touches. A storm drill commits the task's own reference on
      <code>refs/radar-drill/&lt;task&gt;</code>, checks it is caught, quarantines the task, picks a clear stand-in and deletes the ref. {F['radar_c']}/{F['radar_n']} clear, drills {F['drills_c']}/{F['drills_n']}.</p>
      <h3>Relay Tasks</h3><p>A baton (stall prefix or Code Blue salvage) is base64-embedded in the leg-2 Dockerfile, applied, committed and tagged
      <code>relay-baton</code>. The collect hook diffs against the tag; feature tests the baton passes join PASS_TO_PASS; the oracle is the reference minus the
      baton. Pre-flight emulates agent → collect → verifier; failing packages are deleted. {F['relay_ok']}/{F['relay_n']} valid in Harbor.</p>""", "Beyond grading", 6, D))
    P.append(page(f"""<span class="kick">6 · TaskForge OS backend</span><h2>FastAPI, stories, voice and the Vault</h2>
      <table><tr><th>Package</th><th>Responsibility</th></tr>
      <tr><td><code>app/api</code></td><td>OS routes and the read-only Track 1 API (<code>/api/track1</code>), which serves <code>submission/</code> files and evidence</td></tr>
      <tr><td><code>app/jobs.py</code> · SSE</td><td>Long work runs as jobs; live state reaches the UI on one server-sent event stream; background loops run only while a UI is connected</td></tr>
      <tr><td><code>app/story</code></td><td>Conductor for YAML stories: steps call real endpoints, extract values, pause for human decisions, and keep compact recordings for replay</td></tr>
      <tr><td><code>app/voice</code></td><td>edge-tts en-IN narration; static manifest for fixed lines; line keys are FNV-1a 32 of <code>voice|text</code>, identical in <code>tts.py</code> and <code>narrator.ts</code></td></tr>
      <tr><td><code>app/business</code></td><td>SQLite store, connectors, workflow engine, ROI, public API v1, scrypt-hashed API keys with RBAC, MCP server, audit log</td></tr>
      <tr><td><code>app/vault.py</code></td><td>Egress guard: while sealed, outbound network is refused in the API and every sandbox (HTTP 423); exports are signed and hash-only</td></tr>
      <tr><td><code>app/bus.py</code> · <code>evidence.py</code></td><td>Evidence Bus (one typed timeline from every feature), Merkle proofs, PDF reports</td></tr></table>
      <div class="callout steel"><b>Keys never touch code.</b> Hosted models read keys from the environment only; nothing is stored, logged or sent to the browser.
      Evaluation is local-first with Ollama, and every network path checks the Vault and degrades gracefully when sealed.</div>
      {fig('vault', 'The Vault sealed during the pitch recording, then reopened.')}""", "Backend", 7, D))
    P.append(page(f"""<span class="kick">7 · TaskForge OS front end</span><h2>React, the registry and the window manager</h2>
      <ul><li><b>Registry first.</b> <code>kernel/registry.ts</code> is the single list of {F['apps']} apps in {F['spaces']} spaces. The floor, launcher, ⌘K, Feature Map,
      Grand Tour and Director tour are generated from it, and a coverage test fails if any of them misses an app.</li>
      <li><b>Window manager.</b> A Zustand store (<code>useWM</code>) holds windows, z-order, snapping, tab groups and maximise; deep links <code>/os?open=&lt;app&gt;</code> open apps directly.</li>
      <li><b>Live data.</b> React Query polls REST endpoints; the SSE store carries live activity; every live metric declares its route and the coverage test checks the route exists.</li>
      <li><b>3D.</b> three.js through react-three-fiber and drei for Code City, the campus, the knowledge graph and the 3D forge line; a quality governor lowers detail on slow machines.</li>
      <li><b>Motion and design.</b> GSAP and Framer Motion; the Foundry design system (iron, molten, steel) with self-hosted fonts; Story Player and narrator with live captions.</li></ul>
      {fig('harbor', 'Harbor Factory: header stats, forge line, validation matrix and package viewer, all read from /api/track1.')}
      <h3>How the pitch video was made</h3><p>The animated scenes are HTML + GSAP timelines stepped frame by frame at 30 fps; live scenes are real clicks in the running OS
      captured over the DevTools protocol, with camera moves applied in post. Narration is edge-tts, captions come from its word timings, and every number in
      the animations is read from the same evidence files (<code>docs/video/pitch/</code>).</p>""", "Front end", 8, D))
    P.append(page(f"""<span class="kick">8 · Quality and decisions</span><h2>Tests, constraints and trade-offs</h2>
      <table><tr><th>Check</th><th>Command</th><th>Guards</th></tr>
      <tr><td>Factory unit tests</td><td><code>pytest taskfactory/tests</code></td><td>parsers, edits, oneshot blocks, doc numbers vs evidence</td></tr>
      <tr><td>Backend</td><td><code>cd backend && pytest -q</code></td><td>API, stories, voice keys and audio files, business, Vault</td></tr>
      <tr><td>Front end</td><td><code>npx tsc -b && npx vitest run</code></td><td>types, registry coverage, live-metric routes</td></tr>
      <tr><td>Judge</td><td><code>taskfactory/judge.sh run | repeat | gates | sweep</code></td><td>the whole batch, in Linux, from scratch</td></tr></table>
      <h3>Key decisions</h3><table><tr><th>Decision</th><th>Why</th></tr>
      <tr><td>Blueprints over free-form generation</td><td>Correct references and meaningful tests; determinism; models can still propose, gates decide</td></tr>
      <tr><td>F2P/P2P derived by execution</td><td>Hand-written lists drift; running the suite cannot lie</td></tr>
      <tr><td>Novelty vs upstream <code>main</code>, then the Radar</td><td>A task must ask for something click does not have, today and later</td></tr>
      <tr><td>Opt-in interrupt exit code</td><td>The first design broke click's own Ctrl+C contract; the sweep caught it and the blueprint was redesigned</td></tr>
      <tr><td>Stdlib-only factory</td><td>Judges need only Docker; nothing to install that can break</td></tr>
      <tr><td>Local-first models</td><td>No keys needed to reproduce; hosted free models only for the one-shot difficulty check</td></tr></table>
      <h3>Limitations</h3><ul><li>Blueprints are click-specific; scaling to new repos needs new blueprints or accepted proposals.</li>
      <li>Agent code runs inside the pytest process; full isolation needs grading in a separate process.</li>
      <li>Greedy triage reports "no single culprit" when two hunks must be removed together.</li></ul>""", "Quality", 9, D))
    return P


def write(name, pages, title):
    doc = f'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>{e(title)}</title><style>{CSS}</style></head><body>{"".join(pages)}</body></html>'
    (HERE / name).write_text(doc, encoding="utf-8")
    print("wrote", name, len(pages), "pages")


figures()
write("report.html", report(), "TaskForge · Project report")
write("technical.html", technical(), "TaskForge · Technical architecture")

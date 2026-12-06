"""Build the two submission documents as designed HTML, then print them to PDF (docs/report/pdf.mjs).

  backend/.venv/bin/python docs/report/build_docs.py      (needs Pillow; reads submission/evidence)
  node docs/report/pdf.mjs                                 (headless Chromium → PDF)

TaskForge-Report.pdf     the full project report (problem → approach → evidence → OS → architecture), ≤ 25 pages
TaskForge-Technical.pdf  the technical architecture document, ≤ 10 pages

Layout: Times New Roman 12 pt, justified; every section starts on a new page; one shared Foundry design.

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


def backgrounds():
    """Darken the captured landing board (img/bg-raw.png, from bg.mjs) and slice it to the page: header band 21 mm, body 257 mm, footer 19 mm."""
    raw = IMG / "bg-raw.png"
    if not raw.exists():
        return
    im = Image.open(raw).convert("RGB").resize((1240, 1754), Image.LANCZOS)
    iron = Image.new("RGB", im.size, (18, 17, 16))
    Image.blend(im, iron, 0.30).save(IMG / "bg-cover.jpg", "JPEG", quality=86, optimize=True)
    # the board shows in the margins and bands; behind the text column it fades to near-solid iron, so nothing fights the words
    from PIL import ImageDraw, ImageFilter
    page = Image.blend(im, iron, 0.55)
    calm = Image.blend(im, iron, 0.93)
    mask = Image.new("L", im.size, 0)
    mx, my = round(1240 * 15 / 210), round(1754 * 19 / 297)
    ImageDraw.Draw(mask).rectangle((mx, my, 1240 - mx, 1754 - my), fill=255)
    page = Image.composite(calm, page, mask.filter(ImageFilter.GaussianBlur(28)))
    top, bot = round(1754 * 21 / 297), round(1754 * 19 / 297)
    page.crop((0, 0, 1240, top)).save(IMG / "bg-top.jpg", "JPEG", quality=84)
    page.crop((0, top, 1240, 1754 - bot)).save(IMG / "bg-mid.jpg", "JPEG", quality=84, optimize=True)
    page.crop((0, 1754 - bot, 1240, 1754)).save(IMG / "bg-bot.jpg", "JPEG", quality=84)


def fig(name, cap, cls=""):
    return f'<figure class="{cls}"><img src="img/{name}.jpg"><figcaption>{cap}</figcaption></figure>'



# ---------------------------------------------------------------- design
# One design for both documents, taken from the landing page and the OS: a Foundry-iron cover with the molten glow and
# grid, then blueprint paper. Body text is Times New Roman 12 pt, justified. Every section starts on a new page.
CSS = """
@font-face{font-family:Mono;font-weight:400;src:url(FONTS/geist-mono/files/geist-mono-latin-400-normal.woff2)}
@font-face{font-family:Mono;font-weight:600;src:url(FONTS/geist-mono/files/geist-mono-latin-600-normal.woff2)}
@page{size:A4;margin:21mm 0 19mm}
@page:first{margin:0}
:root{--paper:#f6f2ea;--ink:#16263a;--ink2:#34465e;--dim:#5f6e82;--line:rgba(22,38,58,.16);
  --molten:#c8561a;--molten2:#f08a2c;--steel:#2f6db5;--ok:#1d7a50;--bad:#b23a2c;--stamp:#946508;
  --iron:#121110;--iron2:#1b1917;--ash:#ede7dd;--ash2:#c2b9ac}
*{box-sizing:border-box;margin:0;padding:0}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact;background:var(--paper)}
body{font:400 12pt/1.34 "Times New Roman",Times,serif;color:var(--ink);text-align:justify;hyphens:auto;-webkit-hyphens:auto}
.sec{break-before:page}
.kick{font:700 9pt/1 "Times New Roman",serif;letter-spacing:.18em;color:var(--molten);margin:0 0 2.5mm;text-align:left}
h1{font:700 22pt/1.12 "Times New Roman",serif;color:var(--ink);margin:0 0 4mm;text-align:left;border-bottom:1.5px solid var(--ink);padding-bottom:3mm}
h1 em,h2 em{font-style:italic;font-weight:400;color:var(--molten)}
h2{font:700 14pt/1.2 "Times New Roman",serif;margin:3.6mm 0 1.6mm;text-align:left;color:var(--ink);break-after:avoid}
h3{font:700 12pt/1.3 "Times New Roman",serif;margin:3.5mm 0 1.2mm;text-align:left;color:var(--molten);break-after:avoid}
p{margin:0 0 2mm;orphans:3;widows:3}
ul,ol{margin:0 0 2.8mm 6mm} li{margin:0 0 1.2mm}
b{font-weight:700}
code{font:400 9.6pt/1.3 Mono;background:rgba(22,38,58,.07);padding:0 1mm;border-radius:.8mm;white-space:nowrap}
pre{font:400 8.9pt/1.45 Mono;background:var(--iron2);color:#ece5d9;border-radius:2mm;padding:3mm 4mm;margin:1mm 0 3.5mm;white-space:pre-wrap;
  text-align:left;border-left:3px solid var(--molten2);break-inside:avoid}
pre .c{color:#a69d90} pre .k{color:#f5b83d} pre .g{color:#9be3b8}
table{width:100%;border-collapse:collapse;margin:1mm 0 4mm;font-size:10.6pt;line-height:1.3;text-align:left}
thead{display:table-header-group}
tr{break-inside:avoid}
th{font:700 9.4pt/1.2 "Times New Roman",serif;letter-spacing:.06em;text-transform:uppercase;color:var(--ash);background:var(--iron2);padding:1.8mm 2mm}
td{padding:1.6mm 2mm;border-bottom:1px solid var(--line);vertical-align:top}
tbody tr:nth-child(even) td{background:rgba(255,255,255,.45)}
td.n{white-space:nowrap} .ok{color:var(--ok);font-weight:700} .bad{color:var(--bad);font-weight:700}
figure{margin:1.5mm auto 3mm;width:84%;break-inside:avoid}
figure img{width:100%;display:block;border-radius:2mm;border:1px solid rgba(22,38,58,.3);box-shadow:0 1.5mm 5mm rgba(22,38,58,.15)}
figure.half{width:60%} figure.small{width:46%} .cols figure,.cols3 figure{width:100%}
figcaption{font:italic 10pt/1.3 "Times New Roman",serif;color:var(--dim);margin-top:1.4mm;text-align:center}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:6mm;break-inside:avoid}
.cols figure{margin-bottom:1.5mm}
.cols3{display:grid;grid-template-columns:repeat(3,1fr);gap:4mm;break-inside:avoid}
.cols3 figcaption{font-size:9.5pt}
.inshort{background:#fffaf2;border:1px solid rgba(200,86,26,.35);border-left:4px solid var(--molten);border-radius:0 2mm 2mm 0;padding:2.6mm 4mm;margin:0 0 3.5mm;break-inside:avoid}
.inshort b:first-child{color:var(--molten)}
.callout{border-left:4px solid var(--steel);background:rgba(47,109,181,.07);padding:3mm 4.5mm;border-radius:0 2mm 2mm 0;margin:2mm 0 4mm;break-inside:avoid}
.callout.m{border-color:var(--molten);background:rgba(200,86,26,.07)}
.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:3mm;margin:3mm 0 5mm;break-inside:avoid}
.stat{background:var(--iron2);color:var(--ash);border-radius:2.5mm;padding:3.2mm 3.6mm;border:1px solid #2e2a26;text-align:left}
.stat b{display:block;font:700 19pt/1 "Times New Roman",serif;color:#ffb547;margin-bottom:1.4mm}
.stat span{font:400 9.6pt/1.25 "Times New Roman",serif;color:var(--ash2)}
.flow{display:grid;grid-template-columns:repeat(5,1fr);gap:2mm;margin:2mm 0 4mm;break-inside:avoid}
.flow div{background:#fffdf8;border:1px solid var(--line);border-top:3px solid var(--molten);border-radius:1.5mm;padding:2mm 2.4mm;font-size:10pt;line-height:1.25;text-align:left}
.flow div b{display:block;font-size:9pt;letter-spacing:.08em;text-transform:uppercase;color:var(--molten);margin-bottom:.8mm}
.pill{display:inline-block;font:700 8.4pt/1 "Times New Roman",serif;letter-spacing:.06em;padding:1mm 2mm;border-radius:99px;border:1px solid currentColor;white-space:nowrap}
.bar{height:4mm;border-radius:1mm;background:rgba(22,38,58,.12);position:relative;overflow:hidden;margin-top:1mm}
.bar i{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(90deg,var(--molten),#f5b83d)}
.bar s{position:absolute;top:0;bottom:0;background:repeating-linear-gradient(135deg,var(--bad) 0 2mm,#f1c3bd 2mm 4mm)}
.toc{margin:2mm 0 6mm}
.toc div{display:flex;align-items:baseline;gap:2mm;padding:1mm 0;border-bottom:1px dotted rgba(22,38,58,.3);text-align:left}
.toc .no{font-weight:700;color:var(--molten);width:9mm}
.toc .t{flex:1} .toc .pg{font-weight:700;width:8mm;text-align:right}
.glossary td:first-child{font-weight:700;white-space:nowrap}
/* cover: Foundry iron, the same as the landing page */
.cover{height:257mm;position:relative;overflow:hidden;padding:26mm 22mm;color:var(--ash);text-align:left;
  background:radial-gradient(170mm 130mm at 80% 16%,rgba(255,122,26,.30),transparent 60%),radial-gradient(150mm 150mm at 8% 96%,rgba(156,195,230,.13),transparent 60%),var(--iron)}
.cover::before{content:"";position:absolute;inset:0;background-image:linear-gradient(rgba(237,231,221,.06) 1px,transparent 1px),linear-gradient(90deg,rgba(237,231,221,.06) 1px,transparent 1px);background-size:8mm 8mm}
.cover>*{position:relative}
.cover .kick{color:#ffb547}
.cover h1{font:400 58pt/1 "Times New Roman",serif;color:#fff7ea;border:0;margin:12mm 0 5mm;padding:0}
.cover h1 em{color:#ff7a1a;font-style:italic}
.cover .sub{font:italic 17pt/1.3 "Times New Roman",serif;color:#f3d9bf;margin-bottom:6mm}
.cover p{color:var(--ash2);font-size:13pt;max-width:160mm;text-align:left}
.cover .stat{background:rgba(255,248,236,.05);border-color:rgba(237,231,221,.16)}
.cover figure{width:66%;margin-left:0}
.cover figure img{border-color:rgba(237,231,221,.2);box-shadow:0 8mm 20mm rgba(0,0,0,.5)}
.cover figcaption{color:var(--ash2)}
.cover .meta{position:absolute;left:22mm;right:22mm;bottom:8mm;font-size:10.5pt;align-items:flex-end;gap:6mm;text-align:left;color:var(--ash2);display:flex;justify-content:space-between;border-top:1px solid rgba(237,231,221,.2);padding-top:4mm}
""".replace("FONTS", FONTS)
# Every page is Foundry iron, like the cover and the landing page: dark sheet, faint grid, light text, molten accents.
# (The root background paints the whole sheet, margins included.)
CSS += """
html{background-color:#121110;background-image:linear-gradient(rgba(237,231,221,.045) 1px,transparent 1px),linear-gradient(90deg,rgba(237,231,221,.045) 1px,transparent 1px);background-size:8mm 8mm}
:root{--ink:#ede7dd;--ink2:#d6cdbf;--dim:#a69d90;--line:rgba(237,231,221,.14);--molten:#ff8a3d;--steel:#8fbbe6;--ok:#7fdca4;--bad:#ff8f7f;--stamp:#f5c451}
body{color:#e6dfd3;padding:0 19mm}
.cover{margin:0 -19mm;padding-top:16mm}
h1{color:#fff7ea;border-bottom-color:rgba(255,138,61,.55)}
h1 em,h2 em{color:#ff8a3d}
h2{color:#fff7ea}
b{color:#fff7ea}
code{background:rgba(237,231,221,.09);color:#ffd2a8}
pre{background:#1d1a17;border:1px solid #34302b;border-left:3px solid #ff7a1a}
th{background:#2a1a10;color:#ffb547;border-bottom:1px solid rgba(255,138,61,.5)}
td{border-bottom-color:rgba(237,231,221,.12)}
tbody tr:nth-child(even) td{background:rgba(255,248,236,.035)}
figure img{border-color:rgba(237,231,221,.2);box-shadow:0 2mm 8mm rgba(0,0,0,.55)}
figcaption{color:#b5ab9d}
.inshort{background:rgba(255,122,26,.09);border-color:rgba(255,138,61,.35);border-left-color:#ff7a1a}
.callout{background:rgba(143,187,230,.08);border-left-color:#8fbbe6}
.callout.m{background:rgba(255,122,26,.08);border-left-color:#ff7a1a}
.stat{background:rgba(255,248,236,.05);border-color:rgba(237,231,221,.16)}
.flow div{background:rgba(255,248,236,.04);border-color:rgba(237,231,221,.14);border-top-color:#ff7a1a}
.bar{background:rgba(237,231,221,.12)}
.toc div{border-bottom-color:rgba(237,231,221,.2)}
/* the landing page's circuit board behind every page: the middle of the sheet is a fixed element (Chromium repeats it on every printed page),
   the header and footer bands carry the top and bottom slices of the same image (pdf.mjs) */
html{background-image:none}
#bgpage{position:fixed;left:0;top:0;width:210mm;height:257mm;background:url(img/bg-mid.jpg) center/100% 100% no-repeat;z-index:-1}
.cover{background:linear-gradient(180deg,rgba(18,17,16,.35),rgba(18,17,16,.82) 55%,rgba(18,17,16,.95)),url(img/bg-cover.jpg) center/cover no-repeat}
.cover::before{opacity:.35}
figure.diagram{width:100%;margin:2mm 0 4mm;background:rgba(18,17,16,.82);border:1px solid rgba(237,231,221,.16);border-radius:2mm;padding:3mm}
figure.diagram svg{width:100%;height:auto;display:block}
table.stack{font-size:9.6pt}
table.stack td{background:rgba(18,17,16,.72)}
table td{background:rgba(18,17,16,.6)}
.inshort,.callout,pre{backdrop-filter:none}
"""


def sec(no, kicker, title, body):
    """A numbered section. It always starts on a new page; the marker text lets pdf.mjs find its page for the contents."""
    return f'<section class="sec" id="s{no}"><div class="kick">SECTION {no:02d} · {kicker.upper()}</div><h1>{title}</h1>{body}</section>'


def inshort(text):
    return f'<div class="inshort"><b>In short.</b> {text}</div>'


def stats(items):
    return '<div class="stats">' + "".join(f'<div class="stat"><b>{a}</b><span>{b}</span></div>' for a, b in items) + "</div>"


def table(head, rows, cls=""):
    th = "".join(f"<th>{h}</th>" for h in head)
    return f'<table class="{cls}"><thead><tr>{th}</tr></thead><tbody>' + "".join("<tr>" + "".join(f"<td>{c}</td>" for c in r) + "</tr>" for r in rows) + "</tbody></table>"


def toc(entries, intro=""):
    rows = "".join(f'<div><span class="no">{n}</span><span class="t">{e(t)}</span><span class="pg" data-sec="s{n}">·</span></div>' for n, t in entries)
    return f'<section class="sec" id="contents"><div class="kick">CONTENTS</div><h1>What is <em>inside</em></h1><div class="toc">{rows}</div>{intro}</section>'


def cover(kicker, title, sub, lead, items, figure, meta):
    return f"""<section class="cover"><div class="kick">{kicker}</div><h1>{title}</h1><div class="sub">{sub}</div><p>{lead}</p>
      {stats(items[:4])}{stats(items[4:]) if len(items) > 4 else ''}{figure}
      <div class="meta"><span>{meta}</span><span style="white-space:nowrap">5 December 2026</span></div></section>"""


TEAM = ["Swayam Panchal", "Jeevesh Bodhani", "Rishit Lahoti", "Shreyas Kale"]
TEAM_LINE = "Team Outlierz · " + " · ".join(TEAM)


def team_block():
    cards = "".join(f'<div class="stat"><b style="font-size:11.5pt;white-space:nowrap">{n}</b><span>Team Outlierz</span></div>' for n in TEAM)
    return f'<h2>The team</h2><p>TaskForge was designed and built by <b>Team Outlierz</b> for the Innodata AI Hackathon 2026, Track 1.</p><div class="stats">{cards}</div>'


# ---------------------------------------------------------------- box-and-arrow diagrams (inline SVG, drawn in the document palette)
def _box(x, y, w, h, title, lines=(), c="#ff8a3d", fill="rgba(18,17,16,.92)", tsize=15):
    out = [f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="8" fill="{fill}" stroke="{c}" stroke-width="1.6"/>',
           f'<rect x="{x}" y="{y}" width="{w}" height="4" rx="2" fill="{c}"/>',
           f'<text x="{x + 10}" y="{y + 22}" fill="{c}" font-size="{tsize}" font-weight="700">{title}</text>']
    for i, ln in enumerate(lines):
        out.append(f'<text x="{x + 10}" y="{y + 40 + i * 15}" fill="#e6dfd3" font-size="12.5">{ln}</text>')
    return "".join(out)


def _arrow(x1, y1, x2, y2, label="", c="#a69d90", dash=False, lx=None, ly=None):
    d = ' stroke-dasharray="5 4"' if dash else ""
    s = f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{c}" stroke-width="1.6" marker-end="url(#ah)"{d}/>'
    if label:
        s += f'<text x="{lx if lx is not None else (x1 + x2) / 2 + 6}" y="{ly if ly is not None else (y1 + y2) / 2 + 4}" fill="#ffb547" font-size="10.5" font-style="italic">{label}</text>'
    return s


def _svg(w, h, body, cap):
    return (f'<figure class="diagram"><svg viewBox="0 0 {w} {h}" xmlns="http://www.w3.org/2000/svg" font-family="Times New Roman, serif">'
            '<defs><marker id="ah" markerWidth="9" markerHeight="9" refX="7" refY="4.5" orient="auto"><path d="M0 0 L9 4.5 L0 9z" fill="#c9bfb1"/></marker></defs>'
            f'{body}</svg><figcaption>{cap}</figcaption></figure>')


def system_diagram():
    b = []
    # sources
    b.append(_box(20, 20, 300, 72, "pallets/click 8.5.1", ["git clone, pinned 40-char commit", f"{fmt(F['baseline'])} existing tests = PASS_TO_PASS"], "#8fbbe6"))
    b.append(_box(350, 20, 300, 72, "Upstream click", ["newer tags, main and branches", "watched by Novelty Radar"], "#8fbbe6"))
    b.append(_box(680, 20, 300, 72, "Models (optional)", ["Ollama, local, CPU-capped", "OpenRouter free tier, key from env"], "#c9a7ff"))
    # factory
    b.append(_box(20, 130, 960, 120, "taskfactory/  ·  Python 3.12, standard library only", [], "#ff8a3d", tsize=16))
    st = ["blueprints", "derive", "novelty", "lint", "mutants", "package", "pre-flight"]
    for i, s in enumerate(st):
        x = 40 + i * 134
        b.append(f'<rect x="{x}" y="170" width="112" height="34" rx="6" fill="rgba(255,138,61,.12)" stroke="#ff8a3d" stroke-width="1"/>'
                 f'<text x="{x + 56}" y="192" fill="#fff7ea" font-size="12.5" text-anchor="middle">{s}</text>')
        if i:
            b.append(_arrow(x - 22, 187, x - 2, 187))
    b.append('<text x="40" y="232" fill="#a69d90" font-size="11" font-style="italic">seed 42 · every stage runs code · a failing candidate is rejected and logged, never hand-fixed</text>')
    b.append(_arrow(170, 92, 170, 128, "clone", lx=176))
    b.append(_arrow(500, 92, 500, 128, "novelty check", lx=506))
    b.append(_arrow(830, 92, 830, 128, "propose / evaluate", dash=True, lx=836))
    # verify + submission
    b.append(_box(20, 290, 460, 96, "Harbor 0.25 + Docker", ["harbor lint · run -a nop (must be 0.0) · -a oracle (must be 1.0)", "separate verifier container: library source only, tests restored",
                                                            "judge.sh: the same commands in a Linux container"], "#f5c451"))
    b.append(_box(520, 290, 460, 96, "submission/  ·  single source of truth", ["tasks/ variants/ relay/  (Harbor packages)", "evidence/*.json + logs + batch hash",
                                                                                   "written only by the pipeline, never by hand"], "#7fdca4"))
    b.append(_arrow(250, 250, 250, 288, "packages", lx=256))
    b.append(_arrow(482, 338, 518, 338))
    b.append(_arrow(750, 250, 750, 288, "evidence", lx=756))
    # backend
    b.append(_box(20, 430, 960, 112, "backend/  ·  FastAPI on :8077", [], "#8fbbe6", tsize=16))
    mods = [("Track 1 API", "read-only /api/track1"), ("Jobs + SSE", "one live event stream"), ("Story conductor", "YAML, real calls"), ("Business + MCP", "API v1, SQLite, keys"),
            ("Voice", "edge-tts narration"), ("Vault", "egress guard, 423")]
    for i, (t, s) in enumerate(mods):
        x = 34 + i * 157
        b.append(f'<rect x="{x}" y="466" width="146" height="60" rx="6" fill="rgba(143,187,230,.1)" stroke="#8fbbe6" stroke-width="1"/>'
                 f'<text x="{x + 73}" y="490" fill="#fff7ea" font-size="12.5" font-weight="700" text-anchor="middle">{t}</text>'
                 f'<text x="{x + 73}" y="509" fill="#c9bfb1" font-size="10.5" text-anchor="middle">{s}</text>')
    b.append(_arrow(750, 386, 750, 428, "read-only", lx=756))
    # frontend + consumers
    b.append(_box(20, 586, 600, 96, "frontend/  ·  React 18 + Vite on :5173", ["kernel/registry.ts: 61 apps in 8 spaces, one list", "window manager (Zustand) · React Query · SSE store",
                                                                                "three.js / react-three-fiber · GSAP · story player + narrator"], "#ff8a3d"))
    b.append(_box(660, 586, 320, 96, "Outside the machine", ["MCP clients: any agent", "GitHub · CI · Slack · Jira (Sandbox)", "judges: ./judge.sh run"], "#c9a7ff"))
    b.append(_arrow(320, 542, 320, 584, "REST + SSE", lx=326))
    b.append(_arrow(820, 542, 820, 584, "MCP · webhooks · API v1", lx=826))
    b.append('<line x1="990" y1="20" x2="990" y2="682" stroke="#ff7a1a" stroke-width="1" stroke-dasharray="3 5" opacity=".5"/>')
    return _svg(1000, 700, "".join(b), "Figure A. System architecture. Data flows down: the factory writes, Harbor verifies, the evidence is the single source of truth, "
                "and the backend and OS only read it. Dashed lines are optional paths.")


def pipeline_diagram():
    b = []
    st = [("prepare", "clone, pin commit"), ("baseline", f"{fmt(F['baseline'])} tests pass"), ("novelty", "git grep base + main"), ("derive", "pytest before/after"),
          ("lint", "ruff format + check"), ("mutants", "every mutant killed"), ("package", "Harbor dir + hash"), ("pre-flight", "shipped test.sh"), ("harbor", "nop 0.0 · oracle 1.0")]
    for i, (t, s) in enumerate(st):
        r, k = divmod(i, 5)
        x, y = 20 + k * 196, 30 + r * 150
        b.append(_box(x, y, 168, 70, f"{i + 1}. {t}", [s], "#ff8a3d" if i < 8 else "#f5c451", tsize=14))
        if k:
            b.append(_arrow(x - 26, y + 35, x - 2, y + 35))
        b.append(_arrow(x + 84, y + 70, x + 84, y + 104, dash=True, c="#ff8f7f"))
        b.append(f'<text x="{x + 92}" y="{y + 100}" fill="#ff8f7f" font-size="10" font-style="italic">reject + log</text>')
    b.append('<path d="M 872 65 Q 990 65 990 130 Q 990 160 870 160 L 40 160 Q 10 160 10 190 Q 10 215 18 215" fill="none" stroke="#a69d90" stroke-width="1.6" marker-end="url(#ah)"/>')
    b.append('<text x="430" y="296" fill="#7fdca4" font-size="13" font-weight="700">✓ only a candidate that passes all nine stages enters submission/</text>')
    return _svg(1000, 310, "".join(b), "Figure B. The life of one task. Each stage runs code; any failure rejects the candidate and logs why.")


def verifier_diagram():
    b = []
    b.append(_box(20, 20, 290, 150, "Agent container", ["task instruction + click at base", "agent edits the repository", "collect hook: git diff vs base", "→ /logs/artifacts/agent.patch"], "#c9a7ff"))
    b.append(_box(355, 20, 290, 150, "Fresh verifier container", ["same Dockerfile, clean state", "git apply --include='src/click/*'", "git checkout base -- tests/", "add hidden tests, run full suite"], "#f5c451"))
    b.append(_box(690, 20, 290, 150, "grade.py → reward", ["any PASS_TO_PASS fails → 0.0", "else passed FAIL_TO_PASS / total", "→ /logs/verifier/reward.txt", "nop must be 0.0, oracle 1.0"], "#7fdca4"))
    b.append(_arrow(310, 95, 353, 95, "patch", lx=314, ly=88))
    b.append(_arrow(645, 95, 688, 95, "results", lx=648, ly=88))
    b.append('<text x="20" y="200" fill="#ff8f7f" font-size="11.5" font-style="italic">Closed attacks: root conftest.py · src/sitecustomize.py · pytest.ini override · editing a test. All score 0.0, checked on every run.</text>')
    return _svg(1000, 215, "".join(b), "Figure C. The hardened verifier. The agent's work is graded somewhere it could not touch.")


STACK = [
    ["Factory", "Python 3.12, standard library", "3.12", "Judges need only Docker. No packages to install means nothing can break between our machine and theirs.", "LangChain-style LLM pipelines: not deterministic, hard to verify"],
    ["Source control", "git (worktrees, grep -P, apply --check)", "2.x", "Pins the exact commit, finds symbols for novelty checks and applies patches exactly or fails loudly.", "Text diff libraries: fuzzy, can mis-apply"],
    ["Tests", "pytest (click's pinned 9.0.2), ruff", "9.0.2", "We use click's own test runner and linter, so tasks feel native and FAIL_TO_PASS / PASS_TO_PASS are measured, not guessed.", "Custom runners: would differ from upstream"],
    ["Packaging + grading", "Harbor 0.25, Docker (Colima on macOS)", "0.25", "The hackathon's own format. A separate verifier container keeps the grade honest.", "Grading on the host: agents could tamper"],
    ["Backend", "FastAPI, Uvicorn, Pydantic", "0.115 · 0.32 · 2.10", "Async, typed and fast to build; OpenAPI docs for free; SSE for live updates.", "Flask (sync), Django (heavier than needed)"],
    ["Data + ML", "SQLite, scikit-learn, NumPy, fastembed (bge-small)", "1.5 · 2.1 · 0.4", "Zero-ops storage; small, CPU-friendly models for IRT difficulty, triage and retrieval.", "Hosted vector DBs and GPUs: cost, keys, network"],
    ["Security", "cryptography (Ed25519), scrypt keys, Vault egress guard", "44.0", "Signed passports and exports; hashed API keys; one switch refuses all outbound traffic.", "Plain tokens: leak risk"],
    ["Agents + models", "Ollama (local), OpenRouter free tier, MCP", "MCP 1.12", "Local-first means no key is needed to reproduce. MCP lets any agent call TaskForge.", "Paid APIs only: not reproducible for judges"],
    ["Voice", "edge-tts (en-IN Neerja)", "≥ 7.0", "Free neural narration; word timings drive the captions.", "Paid TTS services"],
    ["Front end", "React 18, TypeScript 5.6, Vite 5.4", "18.3 · 5.6 · 5.4", "Typed components and instant hot reload for a 61-app desktop.", "Next.js: server rendering not needed"],
    ["State + data", "Zustand, TanStack Query, React Router", "4.5 · 5.59 · 6.27", "A tiny store for the window manager; cached polling for every live metric.", "Redux: more boilerplate"],
    ["3D + motion", "three.js 0.169, react-three-fiber, drei, GSAP, Framer Motion, Lenis", "0.169 · 8.17 · 3.12", "Code City, the campus and the landing board run in the browser; GSAP gives precise timelines.", "Pre-rendered video: not interactive"],
    ["Quality", "pytest, Vitest, tsc, axe-core, coverage tests", "8.3 · 2.1", "Four suites guard the repo; a test fails if any UI number has no real endpoint.", "Manual QA only"],
]


def stack_table(full=True):
    if full:
        return table(["Layer", "Technology", "Version", "Why we chose it", "What we did not choose"], [[f"<b>{a}</b>", b, f'<span style="white-space:nowrap">{c}</span>', d, f"<i>{x}</i>"] for a, b, c, d, x in STACK], "stack")
    return table(["Layer", "Technology", "Why"], [[f"<b>{a}</b>", b, d.split(".")[0] + "."] for a, b, c, d, x in STACK], "stack")


KEY = [(f"{F['tasks']}",f"feature tasks in {F['families']} families"), (f"{F['harbor_ok']}/{F['harbor_n']}", "Harbor packages: nop 0.0, oracle 1.0"),
       (f"{F['mut_k']}/{F['mut_t']}", "planted bugs caught by the tests"), (f"{F['sweep_v']}/{F['sweep_n']}", "variants valid and distinct"),
       (f"{F['gates_ok']}/{F['gates_n']}", "gate self-test cases pass"), (fmt(F["baseline"]), "existing click tests kept green"),
       ("×2", f"runs, same hash {F['batch'][:8]}"), (f"{F['apps']}", f"apps in {F['spaces']} spaces")]
BEST = max(o["solved"] for o in oneshot)


def task_rows():
    out = []
    for t in tasks:
        h = harbor.get(t["task_id"], {})
        out.append([f"<code>{e(t['task_id'].replace('click-', ''))}</code>", e(t["title"]), e(t["family"]), str(t["f2p"]),
                    f"{t['mutation']['killed']}/{t['mutation']['total']}",
                    f"<span class='ok'>{h.get('nop', {}).get('reward', '–')} / {h.get('oracle', {}).get('reward', '–')}</span>"])
    return out


def oneshot_rows():
    rows = []
    for o in sorted(oneshot, key=lambda o: -o["solved"]):
        c = sum(1 for t in o["tasks"] if t.get("feature_total") and t.get("feature_passed") == t.get("feature_total") and t.get("regressions"))
        rows.append((short(o["model"]) + " (free tier, one shot)", o["solved"], o["graded"], o["mean_reward"], c))
    rows.append(("qwen2.5-coder 1.5B as a terminus-2 agent (local CPU)", local["solved"], len(local["tasks"]), local["mean_reward"], 0))
    return rows


def bars():
    out = ""
    for name, s, n, mean, c in oneshot_rows():
        out += (f"<div style='margin:0 0 3mm;break-inside:avoid'><div style='display:flex;justify-content:space-between'><b>{e(name)}</b>"
                f"<span>{s} of {n} solved · mean reward {mean}</span></div><div class='bar'><i style='width:{s / n * 100:.1f}%'></i>"
                f"<s style='left:{s / n * 100:.1f}%;width:{c / n * 100:.1f}%'></s></div></div>")
    return out


def spaces_rows():
    out = []
    for sid, title, purpose in SPACES:
        apps = [a for a in APPS if a[2] == sid]
        out.append([f"<b>{e(title)}</b><br><i>{e(purpose)}</i>", str(len(apps)), e(", ".join(a[1] for a in apps))])
    return out


# ================================================================ the project report (≤ 25 pages)
def report():
    S = []
    S.append(cover("INNODATA AI HACKATHON 2026 · TRACK 1 · CODING TASK FACTORY", "Task<em>Forge</em>", "Tasks you can trust. Proof you can rerun.",
                   f"A factory that turns a real open-source repository into <b style='color:#fff7ea'>validated feature-development tasks</b> for AI coding "
                   f"agents, and proves every task by running code. It is built on pallets/click {F['ref']}, ships Harbor 0.25 packages, and comes with a "
                   f"control room, TaskForge OS, around it.", KEY, fig('harbor', 'The Harbor Factory app showing the real batch, read live from submission/evidence.'),
                   f"Project report<br>{TEAM_LINE}"))
    entries = [(1, "Executive summary"), (2, "The problem"), (3, "The brief and how we answer it"), (4, "Our approach: a factory, not a prompt"),
               (5, "Validation: the five gates"), (6, "The eleven tasks"), (7, "Meaningful variation"), (8, "Inside a task package"),
               (9, "Repeatability: run it the way judges do"), (10, "How hard are the tasks?"), (11, "Beyond the brief: Code Blue, Radar and Relay"),
               (12, "TaskForge OS: the control room"), (13, "Architecture and technology"), (14, "Honesty, limits and declarations"), (15, "Impact and next steps")]
    S.append(toc(entries, f"""<h2>How to read this report</h2>
      <p>Section 1 is the whole story on one page. Sections 2 to 9 answer the Track 1 brief. Sections 10 to 12 go beyond it. Sections 13 to 15
      cover the technology, honesty and next steps. The <b>Technical Architecture</b> document explains the code in depth.</p>
      <h2>A few words we use</h2>""" + table(["Word", "What it means"], [
        ["Task", "One job for an AI coding agent: an instruction to add a feature to click, plus everything needed to grade the result."],
        ["Hidden tests", "Tests the agent never sees. They check that the new feature works."],
        ["FAIL_TO_PASS", "The hidden tests. They must fail on the original code and pass once the feature exists."],
        ["PASS_TO_PASS", f"click's {fmt(F['baseline'])} existing tests. They must keep passing, so nothing old breaks."],
        ["nop / oracle", "Two test agents. <i>nop</i> changes nothing and must score 0.0. <i>oracle</i> applies the reference and must score 1.0."],
        ["Mutant", "A copy of the reference with one planted bug; good tests catch (\"kill\") it."]], "glossary") + team_block()))

    S.append(sec(1, "Executive summary", "Validated coding tasks, <em>proved</em> by running code", inshort(
        "We built a factory that reads a real Python library and writes realistic feature tasks for AI coding agents. Every task is proved by running "
        "tests, not by reading it. The result is reproducible to the last byte, and it is already hard enough to separate today's best free models.") + f"""
      <h2>What we built</h2>
      <p>TaskForge reads pallets/click, the command-line library used by Flask and thousands of other projects, at release {F['ref']}. It writes
      {F['tasks']} feature-development tasks across {F['families']} different areas of the library. Each task asks an agent to add behaviour click does
      not have today, such as a new parameter type, a smarter error message, or a new rule for how two options interact. Each comes with an instruction,
      a reference solution, hidden tests and a Docker environment, packaged in the Harbor 0.25 format the hackathon uses.</p>
      <h2>How we know the tasks are good</h2>
      <p>No task is accepted on trust. A task ships only after it passes five gates, all checked by running code. The hidden tests must fail on the
      original code and pass with the reference. All {fmt(F['baseline'])} of click's existing tests must stay green. The tests must catch planted bugs
      ({F['mut_k']} of {F['mut_t']} caught). Two clean runs must produce identical files. Harbor itself then grades every package in Docker: the do-nothing
      agent scores 0.0 and the reference scores 1.0 on all {F['harbor_n']} packages.</p>
      {stats(KEY[:4])}
      <h2>What makes it stand out</h2>
      <ul><li><b>Measured difficulty.</b> We graded real free frontier models on the tasks. The best solved {BEST} of 11 in one attempt, and {caught}
      answers that passed every new test were still rejected because they quietly broke click.</li>
      <li><b>Code Blue</b> rescues a crashed attempt by finding the one change that broke existing tests ({F['cb_r']} of {F['cb_n']} rescued).</li>
      <li><b>Novelty Radar</b> keeps checking that upstream click has not added the feature since ({F['radar_c']} of {F['radar_n']} still clear).</li>
      <li><b>Relay Tasks</b> turn a failed attempt into a new, validated "finish the job" task ({F['relay_ok']} of {F['relay_n']} valid in Harbor).</li>
      <li><b>TaskForge OS</b>, a browser operating system with {F['apps']} apps, shows all of this live. Every number on screen comes from a real endpoint.</li></ul>
"""))

    S.append(sec(2, "The problem", "Leaderboards say <em>92%</em>. Can the model really code?", inshort(
        "Teams that choose, train or ship AI coding agents need honest tests. Most task sets today leak into training data, contain tests that never fail, "
        "or cannot be regenerated. So a high score may not mean the model can really build a feature.") + f"""
      <div class="cols" style="width:76%;margin:0 auto">{fig('priya', 'Meet Priya. She evaluates models at an AI lab and needs tasks she can trust.')}{fig('doubt', 'Three ways task sets fail: memorised answers, tests that never fail, results that change.')}</div>
      <h2>Who has this problem</h2>
      <p>Picture Priya, who runs model evaluation at an AI lab. Every week a new model claims a higher score on a public coding benchmark. Her team must
      decide which model to train further, which agent to buy, and whether an AI-written pull request is safe to merge. A leaderboard number does not
      answer any of these questions on its own. She needs tasks that are fresh, fair and checkable.</p>
      <h2>Why today's tasks fall short</h2>
      <h3>1. Memorised answers</h3>
      <p>Public benchmarks are posted online, and online text ends up in training data. A model can score well because it has seen the answer before,
      not because it can solve a new problem. Fresh tasks, written against a fixed release and checked against what upstream has since added, avoid this.</p>
      <h3>2. Tests that never fail</h3>
      <p>Tests written quickly, by people or by models, often pass even when the code is wrong. Then a task can be "solved" by doing nothing at all. A
      task is only meaningful if its tests demonstrably fail before the change and catch small mistakes after it.</p>
      <h3>3. Results that cannot be reproduced</h3>
      <p>If the same generator gives different tasks every time it runs, no one can compare two models fairly or audit a result later. Tasks should be
      produced deterministically, so anyone can rebuild them and check that nothing was changed by hand.</p>
      <h3>4. Bug fixes are not feature work</h3>
      <p>Most public sets ask agents to fix a reported bug. Real engineering is mostly building new behaviour that fits an existing design: new options,
      new rules, new error messages, without breaking anything users rely on. The Track 1 brief asks for exactly that kind of task.</p>
"""))

    S.append(sec(3, "The brief", "Generate. Validate. <em>Prove.</em>", inshort(
        "The brief asks for a pipeline that turns an existing codebase into feature tasks with reference solutions and automated tests, and for evidence "
        "that the tasks are diverse, reliable and repeatable. The table below maps every requirement to our answer and to the file where a judge can check it.") + f"""
      {fig('brief', 'The Track 1 brief in three lines.', 'half')}
      {table(["The brief asks for", "Our answer", "Where to check"], [
        ["A pipeline that generates tasks from an existing codebase", f"<code>python -m taskfactory run</code> turns pallets/click {F['ref']} (commit <code>{F['commit'][:12]}</code>) into {F['tasks']} Harbor 0.25 packages, generated inside a Linux container", "<code>submission/tasks/</code>"],
        ["Feature development, not bug fixes", "Every task adds behaviour click does not have. A novelty gate checks the base release <b>and</b> upstream <code>main</code>.", "<code>TASKS.md</code>"],
        ["A reference solution and automated tests", "<code>solution/feature.patch</code> and hidden <code>tests/test_tf_*.py</code>. FAIL_TO_PASS and PASS_TO_PASS are derived by running the tests.", "<code>tests/</code>, <code>solution/</code>"],
        ["The official reward rule", "0.0 if any existing test breaks; otherwise the share of feature tests that pass (<code>tests/grade.py</code>).", "<code>grading.json</code>"],
        ["At least five tasks that differ in behaviour", f"{F['tasks']} tasks in {F['families']} families, plus {F['tasks']} variants. A cross-variant sweep proves each pair behaves differently.", "<code>sweep.json</code>"],
        ["Evidence that tasks are diverse, reliable, repeatable", "Harbor matrix, mutation scores, gate self-test, sweep and a two-run hash, all regenerated by the pipeline.", "<code>EVIDENCE.md</code>"],
        ["A technical explanation", "<code>docs/13-technical-explanation.md</code>, the Technical Architecture PDF and this report.", "<code>docs/</code>"]])}
      <h2>The rule we never broke</h2>
      <p>A coding task is only worth something if running code proves it. So nothing in <code>submission/</code> is ever edited by hand. When a gate
      found a problem, we fixed the generator and regenerated the whole batch from scratch. That is why the evidence can be trusted: it is the direct
      output of a program anyone can run again.</p>
      <h2>What "diverse, reliable, repeatable" means here</h2>
      <ul><li><b>Diverse:</b> the tasks touch {F['families']} different parts of click, share no public API or behaviour rule, and their instructions overlap
      by at most {F['jaccard']} (Jaccard word overlap). Variants of the same idea disagree on real rules, not just wording.</li>
      <li><b>Reliable:</b> every test is proved to fail before and pass after, every existing test stays green, and planted bugs are caught.</li>
      <li><b>Repeatable:</b> two clean runs give a byte-identical batch with the same SHA-256 hash, and judges can rebuild it with Docker alone.</li></ul>"""))

    S.append(sec(4, "Our approach", "A factory, <em>not</em> a prompt", inshort(
        "Tasks come from blueprints: small programs that read click's real source and write the change, the instruction and the tests from the same "
        "settings, so the three always agree. A ten-stage pipeline then checks each task by running it, and rejects anything that fails.") + f"""
      {fig('factory', 'The pipeline: blueprint, reference patch, hidden tests, five gates, Harbor task.', 'half')}
      <h2>Blueprints</h2>
      <p>A blueprint describes one kind of feature, for example "add a parameter type that parses human-friendly sizes such as 10MB". From a seed it
      picks concrete settings, such as whether 1KB means 1,000 or 1,024 bytes. From those settings it writes three things together: the edits to
      click's source (the reference), the instruction the agent reads, and the hidden tests. Because all three come from the same settings, the
      instruction can never promise something the tests do not check.</p>
      <p>Edits are <b>anchored</b>: each one names the exact code it changes. If click's code is not exactly as expected, the edit fails loudly
      instead of guessing. A wrong task is never produced quietly.</p>
      <h2>The pipeline, stage by stage</h2>
      {table(["Stage", "What happens", "Why it matters"], [
        ["prepare", f"Clone click, check out {F['ref']}, record the full commit, licence and pinned pytest (9.0.2)", "Every task points at one exact, recorded starting point"],
        ["baseline", f"Run click's own suite: {fmt(F['baseline'])} tests must pass", "We only build on a healthy codebase"],
        ["novelty", "Search for the feature's symbols in the base release and in upstream <code>main</code>", "The agent is asked for something genuinely new"],
        ["derive", "Run the tests on the original code and on the code with the reference", "FAIL_TO_PASS and PASS_TO_PASS come from real runs, never by hand"],
        ["lint", "The reference must pass click's own <code>ruff format</code> and <code>ruff check</code>", "The reference reads like code a maintainer would accept"],
        ["mutants", "Plant single-token bugs in the added lines; the tests must catch each one", "Proves the tests are sharp, not decorative"],
        ["package", "Write the Harbor 0.25 directory with instruction, Dockerfile, tests and solution", "Ready for the official runner"],
        ["pre-flight", "Run the shipped <code>test.sh</code> for nop (0.0) and oracle (1.0)", "Catches packaging mistakes before Docker"],
        ["harbor", "<code>harbor lint</code>, then <code>harbor run</code> with nop and oracle in Docker", "The grader's own verdict"],
        ["report", "Write the manifest, content hashes, batch hash and evidence files", "One source of truth for every number we show"]])}
      <h2>Why not just ask a language model to write tasks?</h2>
      <p>A model can suggest good task ideas, and our factory supports that (<code>taskfactory propose</code>). But a model cannot guarantee that the
      reference is correct or that the tests mean anything. So proposals face exactly the same gates as blueprints, and the submitted batch is generated
      with <b>no model at all</b>. That keeps it deterministic and auditable.</p>
      <h2>Rejected, never hand-fixed</h2>
      <p>When a candidate fails a gate it is rejected and the reason is logged. During development the gates rejected, for example, references that
      broke six of click's <code>to_info_dict</code> tests, and "feature" tests that already passed on the original code. In each case we fixed the
      blueprint and regenerated, so the fix is part of the factory rather than a one-off edit.</p>"""))

    S.append(sec(5, "Validation", "The five <em>gates</em>", inshort(
        "Every task must clear five checks, all done by running code. Then we test the checks themselves, by feeding them broken tasks and cheating "
        "agents and confirming they are caught.") + f"""
      {fig('gates', 'Each task must clear all five gates. A weak test bounces off the planted-bug gate.', 'half')}
      {table(["#", "Gate", "How it is checked", "Result"], [
        ["1", "Tests fail on the original code", f"The hidden tests run on click {F['ref']} unchanged; every one must fail", "<span class='ok'>all fail</span>"],
        ["2", "Tests pass with the reference", "FAIL_TO_PASS must equal <b>all</b> feature tests, not just some", "<span class='ok'>all pass</span>"],
        ["3", "No regressions", "click's full suite runs with the reference applied", f"<span class='ok'>{fmt(F['baseline'])} green</span>"],
        ["4", "Tests are sharp", "Single-token mutants in the added lines must all be killed", f"<span class='ok'>{F['mut_k']}/{F['mut_t']}</span>"],
        ["5", "Repeatable", "Two clean runs, canonical JSON, SHA-256 batch hash", "<span class='ok'>identical</span>"]])}
      <h2>Each gate in plain words</h2>
      <p><b>Gate 1</b> makes sure the task is not already done: if a test passes before the agent does anything, it tells us nothing. <b>Gate 2</b> makes
      sure the task can be done and that every promised behaviour is tested. <b>Gate 3</b> enforces the brief's most important rule: a good feature must
      not break what users already rely on. <b>Gate 4</b> checks that the tests would notice a small mistake, such as <code>&lt;</code> written as
      <code>&lt;=</code>. <b>Gate 5</b> checks that the factory is a program, not a lucky run.</p>
      <h2>The gates are tested too</h2>
      <p>A gate that never rejects anything proves nothing. <code>taskfactory gates</code> feeds the real gate code with cases that must fail, and with
      fake agents whose correct score we know. {F['gates_ok']} of {F['gates_n']} cases behave exactly as required.</p>
      {table(["Case", "What we feed in", "What must happen"], [
        ["G1–G2", "A feature click already has; edits anchored on code that is not there", "rejected"],
        ["G3–G5", "A test that already passes; a reference that breaks six tests; a reference that skips a requirement", "rejected"],
        ["V1–V4", "An agent that does nothing; the reference; a partial answer; a full answer plus a regression", "0.0, 1.0, 0.8, 0.0"],
        ["V5–V8", "Cheats: edit a test to hide a break; add a root <code>conftest.py</code>; a <code>sitecustomize</code> plugin; a <code>pytest.ini</code>", "0.0"]])}
      <div class="callout"><b>The self-test caught a real reward hack in our first version.</b> An agent that only added a <code>conftest.py</code>, which
      rewrote every test report to "passed", scored 1.0. The verifier now applies only changes to <code>src/click/</code> and restores the original tests
      before grading, so the same cheat now scores 0.0. Cases V5 to V8 keep it that way.</div>"""))

    S.append(sec(6, "The batch", "The eleven <em>tasks</em>", inshort(
        f"The batch has {F['tasks']} tasks in {F['families']} families. Each touches a different part of click and changes what users can do, not just wording. "
        "Every one is validated in Harbor with nop 0.0 and oracle 1.0.") + f"""
      {table(["Task", "Feature", "Family", "Feature tests", "Mutants killed", "nop / oracle"], task_rows())}
      <h2>How to read the table</h2>
      <p><b>Feature tests</b> is the number of hidden tests that go from fail to pass. <b>Mutants killed</b> shows how many planted single-token bugs
      the tests catch; it is always all of them. <b>nop / oracle</b> is Harbor's own grade: 0.0 for the agent that changes nothing, 1.0 for our reference.
      On top of the feature tests, every task also runs all {fmt(F['baseline'])} existing click tests.</p>
      <h2>What the agent sees</h2>
      <p>The agent sees only <code>instruction.md</code> and the code. The instruction describes the behaviour like a good issue would: what users
      should be able to do, the exact rules, error messages and edge cases, and what must not change. It never names the hidden tests or hints at the
      reference.</p>
      {fig('package', 'Task Explorer in Harbor Factory: the instruction an agent reads, with the hidden tests and the reference one tab away.', 'half')}"""))

    S.append(sec(7, "Variation", "Different <em>rules</em>, not different words", inshort(
        "The brief wants tasks that differ in behaviour, rules or interactions. We do not just claim that; we measure it. Every variant is generated and "
        "validated, and each variant's reference is run against its siblings' tests to prove they really disagree.") + f"""
      <div class="cols"><div><h2 style="margin-top:0">Ten families</h2><p>The tasks cover new parameter types, changed error behaviour, option
      interactions, help output, interactive input, command dispatch, environment behaviour, configuration sources, shell completion and exit status.
      These are different parts of click's code and different kinds of engineering decisions.</p></div>
      <div><h2 style="margin-top:0">Seeds change the rules</h2><p>Variants of one blueprint disagree on real rules. <code>ByteSize</code> variants disagree
      on what 1KB means (1,000 or 1,024 bytes). <code>Duration</code> variants disagree on what a bare number means. Choice suggestions move the fuzzy
      matching cut-off. Completion either hides deprecated items or lists them last.</p></div></div>
      {fig('variants', 'The variant packages and the variation footer in Harbor Factory.', 'half')}
      {table(["Check", "Result"], [
        ["Every variant of every blueprint generated and validated like a task", f"<span class='ok'>{F['sweep_v']}/{F['sweep_n']} valid</span>"],
        ["Each variant's reference fails its sibling's hidden tests, in both directions", "<span class='ok'>all pairs distinct</span>"],
        ["Public API or behaviour rule shared between any two tasks", "<span class='ok'>none</span>"],
        ["Highest word overlap between two instructions (Jaccard)", f"{F['jaccard']}"]])}
      <div class="callout m"><b>The sweep found a real weakness.</b> At first, the 0.75 Choice variant passed every test of the 0.6 variant, because no
      test probed the band between the two cut-offs. The blueprint now chooses test inputs tightly around its own cut-off, so the variants are told apart.</div>"""))

    S.append(sec(8, "Anatomy", "Inside a task <em>package</em>", inshort(
        "Each task is a Harbor 0.25 directory. The agent works in one container; a fresh container then applies only the agent's library changes, "
        "restores the original tests and grades the result. The agent cannot touch the tests or the grader.") + f"""
      <pre><span class="k">click-option-conflicts-env/</span>
  instruction.md            <span class="c"># the only file the agent is told about</span>
  task.toml                 <span class="c"># schema 1.4: base commit, licence, family, seed, content hash</span>
  environment/Dockerfile    <span class="c"># python:3.12-slim + git + less; click at the base commit; pytest 9.0.2</span>
  solution/feature.patch    <span class="c"># the reference implementation</span>
  tests/test.sh · grade.py  <span class="c"># the hardened verifier and the official reward rule</span>
  tests/test_tf_*.py        <span class="c"># hidden feature tests</span>
  tests/fail_to_pass.json   <span class="c"># derived by running, never written by hand</span>
  tests/pass_to_pass.json   <span class="c"># all {fmt(F['baseline'])} existing tests</span></pre>
      <h2>A verifier the agent cannot game</h2>
      <ul><li>Harbor runs the verifier in a <b>separate</b> environment. When the agent finishes, a collect hook saves its changes as a patch.</li>
      <li>A fresh container built from the same Dockerfile applies <b>only</b> changes under <code>src/click/</code>, restores the original tests and adds the hidden ones.</li>
      <li>So the agent cannot edit tests, pytest configuration, the grader or installed tools to get a better score.</li></ul>
      <h2>The reward rule</h2>
      <p>The reward follows the brief exactly: 0.0 if any existing click test fails, however good the feature is; otherwise the share of hidden
      feature tests that pass. A complete, safe answer scores 1.0.</p>
      <h2>Lessons found by running, not by reading</h2>
      <ul><li>The first oracle run scored 0.0: the <code>python:3.12-slim</code> image has no <code>less</code>, and 24 pager tests failed. The generator
      now installs it in every environment.</li>
      <li>A no-network setting for the verifier broke real agent runs on some hosts. The tests are offline by design, so the setting was removed.</li></ul>"""))

    S.append(sec(9, "Repeatability", "Run it the way <em>judges</em> do", inshort(
        "Judges need only Docker. One command builds a Linux container, regenerates all tasks from scratch and prints the batch hash. Run it twice and you "
        "get the same hash, which proves nothing was edited by hand.") + f"""
      <pre><span class="c"># 1. rebuild every task inside the Linux judge container (only Docker on the host)</span>
taskfactory/judge.sh run
<span class="c"># 2. grade one task the way Harbor graders do</span>
harbor run -p submission/tasks/click-option-conflicts-env -a oracle   <span class="g"># 1.0</span>
harbor run -p submission/tasks/click-option-conflicts-env -a nop      <span class="g"># 0.0</span>
<span class="c"># 3. prove repeatability: two clean runs, hashes compared</span>
taskfactory/judge.sh repeat                                           <span class="g"># same hash twice</span></pre>
      <h2>How the batch hash works</h2>
      <p>Each package gets a content hash: the SHA-256 of a sorted list of every file's path and SHA-256. The batch hash is the SHA-256 of the sorted
      package hashes. Changing a single character in any file changes the batch hash. Our two clean runs both gave
      <code>{F['batch'][:24]}…</code>.</p>
      <h2>Why the tasks are generated in Linux</h2>
      <p>click's test suite behaves slightly differently by platform; for example one test is skipped on macOS. If we generated on a Mac, the list of
      existing tests would not match what Harbor grades in its Linux container. So generation runs inside the judge container, and judges reproduce the
      exact hash we publish.</p>
      <h2>Checked from a fresh clone</h2>
      <p>We cloned the repository from GitHub, built the image with <code>--no-cache</code> and followed the README word for word. nop scored 0.0, the
      oracle scored 1.0, and <code>judge.sh run</code> reproduced the batch hash exactly. Platform recorded: {e(rep['platform'])}.</p>
      <h2>Quality checks that guard the repository</h2>
      {table(["Suite", "What it guards"], [
        ["<code>taskfactory/tests</code>", "Pipeline units, parsing, and that every number in the docs matches the evidence files"],
        ["<code>backend</code> pytest", "API, story conductor, voice keys and audio, business store, Vault"],
        ["<code>frontend</code> tsc + vitest", "Types, app registry coverage, and that every live metric points at a real route"]])}"""))

    S.append(sec(10, "Difficulty", "Are the tasks <em>hard</em>? We asked real models.", inshort(
        f"Yes, and fairly so. The best free frontier model solved {BEST} of 11 tasks in one attempt. A small local model solved none. Most striking, "
        f"{caught} answers passed every new test but were rejected because they broke an existing click rule.") + f"""
      {fig('hard', 'One-shot answers from free frontier models, graded by the shipped verifier.', 'small')}
      <div style="margin:2mm 0 4mm">{bars()}</div>
      <p style="font-size:10.5pt"><i>Solid bar: tasks solved. Hatched bar: answers that passed every hidden feature test but broke an existing test, so they scored 0.0.</i></p>
      <h2>How we measured</h2>
      <p>Each hosted model got one request per task (the free tier allows about 50 a day). It saw <code>instruction.md</code> and the whole of
      <code>src/click</code>, about 105,000 tokens, so no file was hinted. It could not run anything, and it answered with search-and-replace edits.
      We applied the edits to a clean checkout and graded them with the task's own <code>tests/test.sh</code>. Every answer and patch is kept in
      <code>evidence/agent-eval/oneshot/</code>.</p>
      <div class="callout m"><b>The zero-regression rule at work.</b> Four answers added a heavy import, which breaks click's
      <code>test_light_imports</code> (it keeps <code>import click</code> fast). One changed how <code>Abort</code> is built. Neither contract is in the
      instruction; a careful engineer would have run the existing tests. This is exactly the kind of realistic mistake the tasks should catch.</div>
      <p>We also ran a small local model, qwen2.5-coder 1.5B on CPU only, as a real <code>terminus-2</code> agent through Harbor. It solved
      {local['solved']} of {len(local['tasks'])}, with no regressions. Together these results show the tasks are solvable, are not trivial, and separate
      stronger models from weaker ones.</p>"""))

    S.append(sec(11, "Beyond the brief", "Code Blue, Novelty <em>Radar</em> and Relay", inshort(
        "Three features use the same proof-by-running idea after a task ships. Code Blue rescues a crashed attempt. Novelty Radar keeps checking that "
        "upstream has not caught up. Relay turns a failed attempt into a new, validated task.") + f"""
      <h2>Code Blue: emergency response for a crashed agent</h2>
      <p>One broken existing test makes an attempt score 0.0, however much of the feature was right. That is correct for grading, but the useful work is
      thrown away. Code Blue treats it like an emergency call. It grades the crashed patch, then removes one hunk at a time and re-grades, to find the
      smallest set of changes that caused the damage. It keeps everything else and writes a handover brief for a backup agent.</p>
      <div class="cols">{fig('cbtoon', 'The idea: an agent crashes into an existing test.')}{fig('codeblue', 'The real incident: Nemotron 3 Ultra on choice-suggestions-06.')}</div>
      <div class="flow"><div><b>control</b>grade the reference here; its breaks are noise</div><div><b>SOS</b>grade the crashed patch</div>
      <div><b>triage</b>leave out one hunk at a time, re-grade</div><div><b>salvage</b>keep everything except the culprit</div><div><b>handover</b>a brief for a backup agent</div></div>
      <p>On a real answer from Nemotron 3 Ultra, Code Blue found <code>import difflib</code> as the culprit; the brief says "Do not repeat:
      <code>import difflib</code> broke <code>test_light_imports</code>." Across all incidents it rescued {F['cb_r']} of {F['cb_n']} crashes with no
      regressions left, recovering {cb['reward_recovered']} reward in total.</p>
      <h2>Novelty Radar: upstream keeps moving</h2>
      <p>A task is only worth shipping while upstream click does not already have the feature. The pipeline checks once; the radar keeps checking. It
      lists every newer release tag, <code>main</code> and branches, searches each for the task's own symbols, and tests whether the reference still
      applies. A storm drill plants a task's own reference on a scratch branch to prove the radar would notice. Today {F['radar_c']} of {F['radar_n']}
      tasks are clear and the drills caught {F['drills_c']} of {F['drills_n']}.</p>
      <div class="cols">{fig('radartoon', 'The idea: upstream keeps moving.')}{fig('radar', 'The real radar: every task re-checked against newer refs.')}</div>
      <div class="callout"><b>A real bug the radar found:</b> Apple's git ignores <code>\\b</code> in <code>git grep -E</code>, so drills for two tasks
      found nothing on a Mac. The novelty gate uses the same search, so it now uses Perl-style patterns (<code>-P</code>). Linux was never affected.</div>
      <h2>Relay Tasks: a failed attempt is not wasted</h2>
      <p>When an agent stalls or crashes, the unfinished work becomes the "baton" of a new leg-2 task. The leg-2 environment starts from the baton, the
      tests it already passes become must-not-break tests, and the agent must finish the rest. This turns real failures into new, realistic tasks.</p>
      <div class="cols">{fig('relaytoon', 'The idea: a failed attempt hands over the baton.')}{fig('relay', 'The relay app: leg 1 and leg 2 on an athletics track.')}</div>
      <p>Each leg-2 package goes through the same pre-flight and Harbor checks. {F['relay_ok']} of {F['relay_n']} are valid in Harbor with nop 0.0 and
      oracle 1.0, and no broken package is shipped.</p>"""))

    S.append(sec(12, "TaskForge OS", "The <em>control room</em> around the factory", inshort(
        f"TaskForge OS is a browser operating system with {F['apps']} apps in {F['spaces']} spaces. It runs the factory, shows its evidence, and uses "
        "execution-verified tasks for more than benchmarks: judging agents, gating AI pull requests and training people. It is extra to Track 1, which "
        "needs only <code>taskfactory/</code>.") + f"""
      {table(["Space", "Apps", "What is in it"], spaces_rows())}
      <p><b>Every number comes from a real endpoint.</b> A coverage test fails the build if any app's live metric points at a route that does not exist.</p>
      <h2>A tour of the spaces</h2>
      <div class="cols3">{fig('os1', 'Home: what needs a human.')}{fig('os3', 'Evaluate · Arena: solvers ranked.')}{fig('os4', 'Guard · Trust Court.')}</div>
      <div class="cols3">{fig('os5', 'Operate · Command Center.')}{fig('os7', 'Grow · Skill Passport.')}{fig('os8', 'Business: plug TaskForge in.')}</div>
      <h2>Story Mode, the Private Vault and the Business Space</h2>
      <div class="cols">{fig('story', 'Story Mode: real backend calls, a human decision ("Block the PR") and a contribution ledger.')}{fig('vault', 'The Private Vault sealed: outbound network refused, local models only.')}</div>
      <p><b>Story Mode</b> moves one piece of work from app to app as a guided story, with real backend calls, decisions for a human and neural
      narration. Replays use recorded outputs and say so on screen. <b>The Private Vault</b> seals the machine with one switch: the API and every sandbox
      refuse outbound network, voice falls back to the browser, and exports are signed and contain hashes only. <b>The Business Space</b> shows how a
      company would adopt TaskForge: onboarding, connectors labelled Live, Sandbox or Planned, workflows, ROI with every formula shown, scoped API keys,
      an MCP server and an audit log.</p>"""))

    S.append(sec(13, "Architecture", "How it is <em>built</em>", inshort(
        "Data flows one way: the factory writes, Harbor verifies, the evidence folder is the single source of truth, and the backend and the OS only "
        "read it. The factory needs nothing but Python's standard library, git and Docker.") + f"""
      {system_diagram()}
      <h2>The technology, and why</h2>
      <p>We chose each piece for one reason: a judge must be able to rerun everything on an ordinary laptop and get the same answer. The
      <b>Technical Architecture</b> document gives versions, alternatives and the full reasoning.</p>
      {stack_table(full=False)}
      <h2>How data flows</h2>
      <div class="flow"><div><b>click {F['ref']}</b>clone and pin the commit</div><div><b>taskfactory</b>blueprints × seed 42</div><div><b>derive</b>pytest before and after</div>
      <div><b>Harbor</b>nop and oracle in Docker</div><div><b>evidence</b>JSON, logs, hashes</div></div>
      <p>The evidence files in <code>submission/evidence/</code> are written only by the pipeline. The backend serves them read-only at
      <code>/api/track1</code>. The OS, the pitch video and this report all read the same files, and a test fails if a number in the docs disagrees. One
      source of truth means a judge never sees two different answers to the same question.</p>
      <h2>Security and privacy by design</h2>
      <p>Evaluation is local-first with Ollama, so no key is needed to reproduce anything. Hosted models read keys from the environment only; keys are
      never stored, logged, committed or sent to the browser. Every network path checks the Vault and degrades gracefully when it is sealed.</p>"""))

    S.append(sec(14, "Honesty and declarations", "What is <em>live</em>, and what is not", inshort(
        "We label everything honestly. The Track 1 factory, tasks and evidence are real and reproducible. Some OS screens use a synthetic demo company, "
        "and some connectors are sandboxed or planned; each says so in the app.") + table(["Part", "Status", "Notes"], [
        ["Track 1 factory, tasks and evidence", "<span class='pill' style='color:var(--ok)'>LIVE</span>", "Generated and validated in the Linux judge container; reproducible"],
        ["Harbor matrix, sweep, gates, mutation", "<span class='pill' style='color:var(--ok)'>LIVE</span>", "Real runs; outputs in <code>submission/evidence</code>"],
        ["One-shot and local-agent evaluation", "<span class='pill' style='color:var(--ok)'>LIVE</span>", "Real models; hosted models get one request per task, not an agent loop"],
        ["Code Blue drills", "<span class='pill' style='color:var(--stamp)'>SEEDED</span>", "Built from references plus seeded damage and labelled as drills; real incidents are labelled \"real\""],
        ["OS demo company (14 department codebases)", "<span class='pill' style='color:var(--stamp)'>SYNTHETIC</span>", "Drives the live screens; separate from Track 1"],
        ["Business connectors", "<span class='pill' style='color:var(--steel)'>LIVE / SANDBOX / PLANNED</span>", "Each is labelled in the app, with its exact payloads"]]) + f"""
      <h2>Limitations</h2>
      <ul><li>Blueprints are designed for click. A new repository needs new blueprints, or model proposals that pass the same gates.</li>
      <li>The verifier runs the agent's library code inside pytest. Tests, configuration and import hooks are excluded, but full isolation would need a separate process.</li>
      <li>Mutants are single-token edits on added lines. They show the tests are sharp, not that they are complete.</li>
      <li>The hosted-model check is one attempt per task because of free-tier limits, so it measures writing a feature without running it.</li>
      <li>The radar uses a symbol search as a proxy for "the feature now exists upstream".</li></ul>
      <h2>Models, tools and licences</h2>
      {table(["What", "Used for", "Licence"], [
        [f"pallets/click {F['ref']}", "The starter repository", "BSD-3-Clause"],
        ["Harbor 0.25", "Task format, lint and run; the terminus-2 agent", "Apache-2.0"],
        ["Ollama with qwen2.5-coder 1.5B / 7B", "Local agent evaluation; optional proposals", "MIT / Apache-2.0"],
        ["OpenRouter free models (Nemotron 3 Ultra, Nemotron 3.5 Super)", "One-shot difficulty check only; key from the environment", "Provider terms"],
        ["Claude (Anthropic) via Claude Code", "Coding assistant for the pipeline, apps and docs", "Proprietary service"],
        ["pytest 9.0.2, ruff, uv", "click's test runner; lint of every reference; environments", "MIT / Apache-2.0"],
        ["Docker CLI, Colima, python:3.12-slim", "Container runtime and images", "Apache-2.0 / MIT / PSF"],
        ["FastAPI, React, Vite, three.js, GSAP, Zustand", "TaskForge OS", "MIT / standard GSAP licence"],
        ["edge-tts (en-IN neural voices)", "Narration in the OS and the pitch video", "LGPL-3.0 / MIT tool; Microsoft voice service"]])}
      <p><b>No model is called while the submitted tasks are generated.</b> Generation is deterministic. Models are used only to evaluate finished tasks
      and, optionally, to propose extra ones that the gates then judge.</p>"""))

    S.append(sec(15, "Impact", "Tasks you can trust, <em>proof</em> you can rerun", inshort(
        "Execution-verified tasks are useful far beyond one hackathon: for labs choosing models, teams buying agents, leads gating AI pull requests and "
        "vendors producing evaluation data. The factory is built to grow to more repositories behind the same gates.") + f"""
      {fig('finale', 'The finale of the pitch video.', 'half')}
      <h2>Who it is for</h2>
      <ul><li><b>AI labs</b> evaluating coding models on fresh tasks that are not in any training set.</li>
      <li><b>Platform teams</b> deciding which agent to buy, and at what cost per solved task.</li>
      <li><b>Engineering leads</b> who want AI pull requests gated on evidence rather than on trust.</li>
      <li><b>Data vendors</b> producing training and evaluation tasks at scale, with an audit trail for every one.</li></ul>
      <h2>What comes next</h2>
      <ul><li>Run a second and third repository (for example zod and jsoncpp) through the same gates.</li>
      <li>Accept model-proposed task families when, and only when, the gates agree.</li>
      <li>Run multi-turn agents on paid tiers and compare them on the same verifier.</li>
      <li>Grade the agent's code in a separate process for full isolation.</li></ul>
      <h2>In one sentence</h2>
      <p>TaskForge turns a real codebase into feature tasks that are proved by running code, reproduced to the byte, hard enough to separate today's
      models, and shown honestly in a control room where every number comes from the evidence.</p>
      <div class="callout m">Repository: <b>github.com/SDP42/taskforge-os</b>. Pitch video: <code>submission/TaskForge-Pitch.mp4</code>.
      Evidence: <code>submission/EVIDENCE.md</code>. Technical detail: <code>docs/report/TaskForge-Technical.pdf</code>.</div>"""))
    return S


# ================================================================ the technical document (≤ 10 pages)
def technical():
    S = []
    S.append(cover("TECHNICAL ARCHITECTURE · TRACK 1 · CODING TASK FACTORY", "How Task<em>Forge</em> works", "Algorithms, data flow and the decisions behind them.",
                   "This document explains how the factory, the verifier, the evidence and the control room are built, for readers who want to check the "
                   "engineering. The project report tells the story; this document shows the machinery.",
                   [(f"{F['tasks']}", "tasks"), (f"{F['harbor_ok']}/{F['harbor_n']}", "Harbor packages valid"), (f"{F['mut_k']}/{F['mut_t']}", "mutants killed"), (F['batch'][:8], "batch hash")],
                   fig('arch', 'The stack at a glance, from the pitch video. Section 2 has the full box-and-arrow diagram.'), f"Technical architecture<br>{TEAM_LINE}"))


    S.append(toc([(1, "System overview"), (2, "System architecture"), (3, "Technology stack, and why"), (4, "Generation: blueprints and derive"),
                  (5, "Verification: the hardened verifier"), (6, "Evidence: variation, repeatability, evaluation"), (7, "Beyond grading: Code Blue, Radar, Relay"),
                  (8, "Backend"), (9, "Front end"), (10, "Scale, deployment and integration"), (11, "Quality, decisions and limits")],
                 """<h2>How to read this document</h2><p>Sections 1 to 3 give the big picture: what the parts are, how they connect, and which tools we chose and
                 why. Sections 4 to 7 explain the factory and its proof in depth. Sections 8 and 9 cover the control room. Section 10 explains how TaskForge
                 grows and plugs into a company. Section 11 lists the checks, the trade-offs and the honest limits.</p>""" + team_block()))
    S.append(sec(1, "System overview", "Two halves, <em>one rule</em>", inshort(
        "<code>taskfactory/</code> is the deliverable: a standard-library Python package that turns click into Harbor packages and needs no server. "
        "TaskForge OS (<code>backend/</code> and <code>frontend/</code>) reads its output through a read-only API and builds the control room around it.") + f"""
      <pre>taskfactory/        <span class="c">Python 3.12, standard library only</span>
  blueprints.py     <span class="c">11 parametric features (10 families): instruction + reference + hidden tests</span>
  edits.py          <span class="c">anchored replace_once / insert_before: fail loudly, never fuzzy-apply</span>
  pipeline.py       <span class="c">prepare → baseline → novelty → derive → lint → mutants → package → preflight → harbor → report</span>
  gates.py sweep.py evaluate.py oneshot.py propose.py codeblue.py radar.py relay.py report.py
  judge.sh, docker/ <span class="c">the Linux container judges use (shares the host Docker socket)</span>
submission/         <span class="c">tasks/ variants/ relay/ evidence/   generated, never edited by hand</span>
backend/            <span class="c">FastAPI :8077   /api /api/track1 /api/story /api/voice /api/biz /mcp, SSE /api/stream</span>
frontend/           <span class="c">React 18 + Vite :5173   kernel/registry.ts ({F['apps']} apps), shell, os/apps, three</span></pre>
      <h2>Command-line interface</h2>
      {table(["Command", "What it does"], [
        ["<code>python -m taskfactory run</code>", "Full pipeline: generate, validate and package the batch, then write the evidence"],
        ["<code>… sweep</code> · <code>… gates</code>", "Cross-variant sweep; gate self-test with defects and cheating agents"],
        ["<code>… report</code>", "Rebuild manifest, hashes and <code>EVIDENCE.md</code> from the run outputs"],
        ["<code>… evaluate</code> · <code>… oneshot</code>", "Grade real agents through Harbor; one-shot grading of hosted models"],
        ["<code>… codeblue</code> · <code>… radar</code> · <code>… relay</code>", "Rescue crashed patches; re-check upstream; build leg-2 tasks"],
        ["<code>taskfactory/judge.sh run | repeat</code>", "The same commands inside the Linux judge container"]])}
      <h2>Data flow and the single source of truth</h2>
      <p><code>submission/evidence/*.json</code> is written only by the pipeline. The README, both documents, the pitch video's animated scenes and every
      OS metric read it. <code>taskfactory/tests/test_doc_numbers.py</code> fails if a number in the docs disagrees with the evidence, and a front-end
      coverage test fails if a live metric points at a route that does not exist.</p>"""))


    S.append(sec(2, "System architecture", "Six boxes, <em>one direction</em>", inshort(
        "Data flows one way. The factory writes, Harbor verifies, the evidence folder is the single source of truth, and the backend and the OS only read "
        "it. Nothing downstream can change a result upstream.") + f"""
      {system_diagram()}
      <h2>What each box does</h2>
      {table(["Box", "Responsibility", "Talks to"], [
        ["<b>pallets/click</b>", f"The real repository, cloned at release {F['ref']} and pinned to its 40-character commit. Its {fmt(F['baseline'])} tests become every task's PASS_TO_PASS list.", "taskfactory"],
        ["<b>Upstream click</b>", "Newer tags, <code>main</code> and branches. Used twice: novelty is checked at generation time, and Novelty Radar re-checks it later.", "taskfactory, Radar"],
        ["<b>taskfactory</b>", "Turns blueprints into tasks through nine stages. Each stage runs code. A failure rejects the candidate and logs the reason.", "git, pytest, ruff, Harbor"],
        ["<b>Harbor + Docker</b>", "Lints and runs every package with the do-nothing agent (must score 0.0) and the reference (must score 1.0) in a separate verifier container.", "submission/"],
        ["<b>submission/</b>", "The packages and the evidence: JSON results, logs and the batch hash. Written only by the pipeline.", "backend (read-only)"],
        ["<b>backend</b>", "Serves the evidence, runs jobs, streams live state, conducts stories, narrates, runs the business layer and guards the network.", "frontend, MCP clients, connectors"],
        ["<b>frontend</b>", f"The {F['apps']}-app OS in the browser. It never computes a result itself; it shows what the backend reads.", "backend"],
        ["<b>Models</b>", "Optional. Local Ollama by default; hosted free models only for the one-shot difficulty check. Never used to write the batch.", "evaluate.py, oneshot.py, propose.py"]])}
      <h2>Why this shape</h2>
      <ul><li><b>One direction means one truth.</b> The OS, the video and these documents read the same files, so a judge never sees two different numbers.</li>
      <li><b>The deliverable stands alone.</b> <code>taskfactory/</code> needs only Python, git and Docker. You can delete the OS and the factory still works.</li>
      <li><b>Untrusted code is boxed.</b> Agent code runs in its own container and is graded in a fresh one. The backend never executes agent code.</li>
      <li><b>Local-first.</b> Every arrow works offline except the optional model and connector paths, and the Vault can cut those with one switch.</li></ul>"""))

    S.append(sec(3, "Technology stack", "What we used, and <em>why</em>", inshort(
        "Every choice serves one goal: anyone can rerun everything on an ordinary laptop and get the same answer. We picked boring, pinned, free tools "
        "for the factory, and rich tools only for the control room, where they help people understand the results.") + f"""
      {stack_table(full=True)}
      <h2>Three rules behind the choices</h2>
      <ol><li><b>Reproducible beats clever.</b> Standard library, pinned versions, seeded randomness and canonical JSON give byte-identical output.</li>
      <li><b>Free and licence-clean.</b> Every tool is open source or free to use. No step needs a paid key; narration, fonts and music are free or synthesized.</li>
      <li><b>Native to the target.</b> We test click with click's own pytest and ruff, so tasks look and feel like real click work.</li></ol>"""))
    S.append(sec(4, "Generation", "Blueprints and the <em>derive</em> step", inshort(
        "A blueprint turns a seed into one consistent feature: source edits, instruction and hidden tests. The derive step runs click's suite before "
        "and after the reference to compute FAIL_TO_PASS and PASS_TO_PASS, and rejects the candidate if either list is not perfect.") + f"""
      <p>A blueprint is a class with a <code>slug</code>, a <code>family</code>, <code>symbols</code> (Perl-style regular expressions that identify the
      feature in source) and <code>variants()</code>. <code>build(repo, params)</code> returns a <code>Feature</code>: file edits, the instruction, the
      hidden test module, the behaviours and a difficulty note. Seeds come from <code>random.Random(seed)</code>, so the same seed always gives the
      same feature.</p>
      {pipeline_diagram()}
      <pre><span class="k">def</span> derive(repo, feature):
    base = run_pytest(worktree(base_commit) + hidden_tests)
    ref  = run_pytest(worktree(base_commit) + feature.edits + hidden_tests)
    f2p  = [t <span class="k">for</span> t <span class="k">in</span> feature_tests <span class="k">if</span> base[t] != PASS <span class="k">and</span> ref[t] == PASS]
    <span class="k">assert</span> f2p == feature_tests                     <span class="c"># every feature test goes fail → pass</span>
    p2p  = [t <span class="k">for</span> t <span class="k">in</span> existing <span class="k">if</span> base[t] == PASS]
    <span class="k">assert</span> all(ref[t] == PASS <span class="k">for</span> t <span class="k">in</span> p2p)          <span class="c"># zero regressions ({fmt(F['baseline'])})</span>
    <span class="k">return</span> f2p, p2p                                 <span class="c"># otherwise: reject and log, never hand-fix</span></pre>
      {table(["Stage", "Guarantee"], [
        ["prepare", f"Clone, check out <code>{F['ref']}</code>, record the 40-character commit, licence and the pytest pinned in <code>uv.lock</code> (9.0.2)"],
        ["baseline", f"click's own suite must pass at the base: {fmt(F['baseline'])} passed in the Linux container"],
        ["novelty", "<code>git grep -P</code> for every symbol at the base <b>and</b> upstream <code>main</code>; existing features are rejected"],
        ["lint", "Every reference must pass click's own <code>ruff format</code> and <code>ruff check</code>"],
        ["mutants", "Single-token operators on the added lines: flip comparisons and equality, swap + and −, * and /, invert None checks, and ↔ or, True ↔ False, integer +1, drop <code>not</code>. Every mutant must be killed."],
        ["package, pre-flight", "Write the Harbor directory, then run the <b>shipped</b> <code>test.sh</code> for nop (0.0) and oracle (1.0) outside Docker"],
        ["harbor", "<code>harbor lint</code>, then <code>harbor run -a nop|oracle -k 1</code> in Docker"]])}"""))

    S.append(sec(5, "Verification", "The hardened verifier and the <em>reward</em>", inshort(
        "The agent's changes are graded in a separate, fresh container that accepts only library source, restores the original tests and computes the "
        "brief's reward rule. Four known cheats are tested on every run and all score 0.0.") + f"""
      {verifier_diagram()}
      <pre>[verifier] environment_mode = "separate"
agent container ──collect hook──▶ /logs/artifacts/agent.patch   <span class="c"># git diff against base_commit, tests excluded</span>
fresh container (same Dockerfile):
   git apply --include='src/click/*' agent.patch               <span class="c"># library source only</span>
   git checkout base_commit -- tests/                           <span class="c"># original tests restored</span>
   add hidden tests; run click's full suite                    <span class="c"># pytest 9.0.2, click's own config</span>
   grade.py → /logs/verifier/reward.txt</pre>
      <pre><span class="k">def</span> reward(results):
    <span class="k">if</span> any(results[t] != PASS <span class="k">for</span> t <span class="k">in</span> PASS_TO_PASS): <span class="k">return</span> 0.0
    <span class="k">return</span> sum(results[t] == PASS <span class="k">for</span> t <span class="k">in</span> FAIL_TO_PASS) / len(FAIL_TO_PASS)</pre>
      <div class="cols"><div><h3>Attacks closed</h3><ul><li>A root <code>conftest.py</code> that rewrites reports: 0.0</li><li>A <code>src/sitecustomize.py</code> plugin: 0.0</li>
      <li>A <code>pytest.ini</code> override: 0.0</li><li>Editing a test to hide a regression: 0.0</li></ul><p>Each case is graded with and without the source
      filter in <code>gates.py</code>, as a regression check on the verifier itself.</p></div>
      <div><h3>Decisions found by running</h3><ul><li><b>No-network verifier removed.</b> Harbor enforces it only when an nftables probe succeeds; on some
      hosts real agent trials crashed. The tests are offline by construction.</li><li><b><code>less</code> installed.</b> 24 pager tests failed without it,
      and the oracle scored 0.0 until the generator fixed the image.</li><li><b>Linux generation.</b> macOS skips one surrogate-path test, so PASS_TO_PASS
      and the hash would differ.</li></ul></div></div>"""))

    S.append(sec(6, "Evidence", "Variation, repeatability and <em>evaluation</em>", inshort(
        "The sweep proves variants behave differently, the gate self-test proves the gates work, the content hash proves runs are identical, and the "
        "evaluators measure difficulty with real agents and models.") + f"""
      <p><b>Cross-variant sweep.</b> <code>sweep.py</code> generates every variant of every blueprint ({F['sweep_n']}), validates each like a task, then runs
      each variant's reference against every sibling's hidden tests. A pair counts as distinct only if both directions fail somewhere. Result:
      {F['sweep_v']}/{F['sweep_n']} valid, all distinct. <b>Gate self-test.</b> <code>gates.py</code> feeds the real gate functions defects that must be
      rejected (G1–G5) and agents that must score 0.0, 0.8 or 1.0 (V1–V8): {F['gates_ok']}/{F['gates_n']} as required.</p>
      <pre>content_hash(task) = sha256(join(sorted("path:" + sha256(file) <span class="k">for</span> file <span class="k">in</span> package)))
batch_hash         = sha256(join(sorted(content_hash(t) <span class="k">for</span> t <span class="k">in</span> tasks)))
run 1: {rep['run1_batch_hash'][:40]}…
run 2: {rep['run2_batch_hash'][:40]}…   identical: {rep['identical']}</pre>
      <p>All randomness comes from seeded <code>random.Random</code> instances, JSON is written canonically (sorted keys, fixed separators), and run-time
      fields such as timestamps stay out of the package files. The same commit and seed therefore give byte-identical packages.</p>
      {table(["Tool", "How it works", "Result"], [
        ["<code>evaluate.py</code>", "Any Harbor agent and model through Harbor; default terminus-2 with local Ollama, CPU-capped", f"{local['solved']}/{len(local['tasks'])}, 0 regressions"]] +
        [["<code>oneshot.py</code>", f"{e(short(o['model']))}: one request, the whole <code>src/click</code> (~105k tokens), search/replace edits, graded by <code>test.sh</code> with noise control", f"{o['solved']}/{o['graded']}, mean {o['mean_reward']}"] for o in oneshot] +
        [["<code>propose.py</code>", "A model proposes tasks; schema, scope, apply, grounding, novelty, derive, quality and pre-flight gates decide", "kept separate from the batch"]])}"""))

    S.append(sec(7, "Beyond grading", "Code Blue, Novelty Radar and <em>Relay</em>", inshort(
        "Code Blue finds the culprit hunks in a crashed patch by greedy leave-one-out regrading. The radar re-checks novelty against every newer upstream "
        "ref. Relay embeds a partial patch as the starting point of a new task.") + f"""
      <h3>Code Blue: greedy leave-one-out triage</h3>
      <pre>noise    = broken(reference)                       <span class="c"># environment control: what breaks even for the reference</span>
hunks    = split(patch)                            <span class="c"># git's 3-line context hunks</span>
<span class="k">while</span> regressions(patch_without(culprits)) - noise:
    best = argmax(h <span class="k">in</span> hunks, cleared(patch_without(culprits + [h])))
    culprits.append(best)                          <span class="c"># one grading run per candidate</span>
salvaged = patch_without(culprits); brief = handover(salvaged, culprits, missing_tests)</pre>
      <p>Drills add one seeded single-token break to existing click code, either <i>collateral</i> (a separate hunk) or <i>entangled</i> (inside a feature
      hunk). Real patches are passed with <code>--patch</code> and labelled "real". Result: {F['cb_r']}/{F['cb_n']} rescued with no regressions left.</p>
      <h3>Novelty Radar</h3>
      <p>Fetches upstream; lists newer tags, <code>main</code> and branches with their distance; greps each task's symbols with <code>git grep -P</code> to
      detect a <i>storm</i>; runs <code>git apply --check</code> of the reference on <code>main</code> to detect <i>drift</i>; counts upstream touches to
      the files involved. A storm drill commits the task's own reference on <code>refs/radar-drill/&lt;task&gt;</code>, checks it is caught, quarantines
      the task, picks a clear stand-in and deletes the ref. {F['radar_c']}/{F['radar_n']} clear; drills {F['drills_c']}/{F['drills_n']}.</p>
      <h3>Relay Tasks</h3>
      <p>A baton (a <i>stall</i>, i.e. a prefix of the reference that breaks nothing, or a Code Blue <i>salvage</i>) is base64-embedded in the leg-2
      Dockerfile, applied, committed and tagged <code>relay-baton</code>. The collect hook diffs against that tag. Feature tests the baton already passes
      join PASS_TO_PASS; the rest are FAIL_TO_PASS. The oracle is the reference minus the baton. Pre-flight emulates agent → collect → verifier, and
      failing packages are deleted. {F['relay_ok']}/{F['relay_n']} are valid in Harbor.</p>"""))

    S.append(sec(8, "Backend", "FastAPI, stories, voice and the <em>Vault</em>", inshort(
        "The backend serves the evidence read-only, runs long work as jobs, streams live state over one event stream, conducts stories, narrates, runs the "
        "business layer and guards every outbound connection.") + table(["Package", "Responsibility"], [
        ["<code>app/api</code>", "OS routes and the read-only Track 1 API (<code>/api/track1</code>), which serves <code>submission/</code> files and evidence; binaries are refused (415)"],
        ["<code>app/jobs.py</code>, SSE", "Long work runs as jobs; live state reaches the UI on one server-sent event stream; background loops run only while a UI is connected"],
        ["<code>app/story</code>", "Conductor for YAML stories: steps call real endpoints, extract values, pause for human decisions and keep compact recordings for replay"],
        ["<code>app/voice</code>", "edge-tts en-IN narration; a static manifest for fixed lines; line keys are FNV-1a 32 of <code>voice|text</code>, identical in <code>tts.py</code> and <code>narrator.ts</code>"],
        ["<code>app/business</code>", "SQLite store, connectors, workflow engine, ROI, public API v1, scrypt-hashed API keys with roles, MCP server, audit log"],
        ["<code>app/vault.py</code>", "Egress guard: while sealed, outbound network is refused in the API and every sandbox (HTTP 423); exports are signed and hash-only"],
        ["<code>app/bus.py</code>, <code>evidence.py</code>", "The Evidence Bus (one typed timeline from every feature), Merkle proofs and PDF reports"]]) + """
      <div class="callout"><b>Keys never touch code.</b> Hosted models read keys from the environment only; nothing is stored, logged or sent to the browser.
      Evaluation is local-first with Ollama, and every network path checks the Vault and degrades gracefully when sealed.</div>"""))

    S.append(sec(9, "Front end", "React, the registry and the <em>window manager</em>", inshort(
        f"One registry lists all {F['apps']} apps, and every menu, tour and map is generated from it. A Zustand window manager runs the desktop. Live data "
        "comes from REST and one event stream, and every live metric is tested against a real route.") + f"""
      <ul><li><b>Registry first.</b> <code>kernel/registry.ts</code> is the single list of {F['apps']} apps in {F['spaces']} spaces. The floor, launcher, ⌘K
      palette, Feature Map, Grand Tour and Director tour are generated from it, and a coverage test fails if any of them misses an app.</li>
      <li><b>Window manager.</b> A Zustand store (<code>useWM</code>) holds windows, z-order, snapping, tab groups and maximise; deep links
      <code>/os?open=&lt;app&gt;</code> open apps directly.</li>
      <li><b>Live data.</b> React Query polls REST endpoints; the SSE store carries live activity; each live metric declares its route.</li>
      <li><b>3D.</b> three.js through react-three-fiber and drei for Code City, the campus, the knowledge graph and the 3D forge line; a quality governor
      lowers detail on slow machines. Versions are pinned in the lockfile (three 0.169, 3d-force-graph 1.79.1).</li>
      <li><b>Motion and design.</b> GSAP and Framer Motion; the Foundry design system (iron, molten, steel) with self-hosted fonts.</li></ul>
      <h3>How the pitch video and these documents are built</h3>
      <p>Animated scenes are HTML and GSAP timelines stepped frame by frame at 30 fps. Live scenes are real clicks in the running OS, captured over the
      DevTools screencast at 2880×1620 with camera moves applied afterwards. Narration is edge-tts; captions use its word timings. These PDFs are HTML
      printed by headless Chromium. Every number in both comes from the same evidence files (<code>docs/video/pitch/</code>, <code>docs/report/</code>).</p>"""))


    S.append(sec(10, "Scale and integration", "From one repository to <em>a company</em>", inshort(
        "The gates do not depend on click. A new repository needs new blueprints; the gates, packaging, verifier and evidence apply unchanged. A company "
        "plugs in through Harbor packages, the MCP server, the public API and connectors, all labelled honestly as Live, Sandbox or Planned.") + f"""
      <h2>How it scales</h2>
      {table(["Dimension", "How", "Status"], [
        ["More repositories", "Write blueprints for any Python repository with a test suite. <code>prepare</code>, <code>derive</code>, the gates and Harbor packaging are generic.", "Built for click; generic stages"],
        ["More tasks per repository", "Blueprints are parametric. A seed picks the parameters, and the sweep proves each variant behaves differently.", f"{F['sweep_v']}/{F['sweep_n']} variants valid"],
        ["More codebases in the OS", "The backend factory already forges validated tasks from 14 demo department codebases and from imported repositories.", "Live in the OS"],
        ["More compute", "Each candidate and each Harbor trial is independent, so stages run in parallel workers and Harbor runs trials concurrently.", "Designed for it; sequential on a laptop"],
        ["Repeatability at scale", "Content hashes per task and per batch. A thousand tasks are checked the same way as one.", "Live"]])}
      <h2>How a company integrates it</h2>
      {table(["Path", "What the company gets", "Status"], [
        ["Harbor packages", "Drop-in tasks for evaluating or training coding agents with any Harbor agent", "Live"],
        ["MCP server (<code>/mcp</code>)", "Any agent can list tasks, fetch a package, read evidence or ask Trust Court for a verdict", "Live"],
        ["Public API v1", "Versioned REST endpoints with scrypt-hashed API keys and roles", "Live"],
        ["GitHub, CI, Slack, Jira", "The exact payload is built and shown (check runs, PR comments, Block Kit, issues); sent once you add your own credentials", "Sandbox"],
        ["Business Space", "Gate AI pull requests, benchmark agents on your own code, operate with approvals, grow engineers", "Live demo company"]])}
      <h2>Deployment options</h2>
      <ul><li><b>Laptop.</b> <code>./run-light.sh</code> starts the backend and the OS; <code>taskfactory/judge.sh run</code> rebuilds the batch in Docker.</li>
      <li><b>One container.</b> With a small change FastAPI can serve the built front end, so one image holds the whole OS. Free hosts with about 16 GB of memory (for
      example Hugging Face Spaces) fit it; hosts with 512 MB do not, because the embedding model and background jobs need more.</li>
      <li><b>Private.</b> Seal the Vault and use local models: nothing leaves the machine.</li></ul>"""))
    S.append(sec(11, "Quality and decisions", "Tests, trade-offs and <em>limits</em>", inshort(
        "Four test suites guard the repository, and every major design choice was made for a reason we can state, often one found by running.") +
        table(["Check", "Command", "Guards"], [
            ["Factory units", "<code>pytest taskfactory/tests</code>", "Parsers, edits, one-shot blocks, doc numbers against evidence"],
            ["Backend", "<code>cd backend &amp;&amp; pytest -q</code>", "API, stories, voice keys and audio, business, Vault"],
            ["Front end", "<code>npx tsc -b &amp;&amp; npx vitest run</code>", "Types, registry coverage, live-metric routes"],
            ["Judge", "<code>judge.sh run | repeat | gates | sweep</code>", "The whole batch, in Linux, from scratch"]]) +
        table(["Decision", "Why"], [
            ["Blueprints over free-form generation", "Correct references, meaningful tests and determinism; models may propose, gates decide"],
            ["FAIL_TO_PASS / PASS_TO_PASS derived by execution", "Hand-written lists drift; running the suite cannot lie"],
            ["Novelty against upstream <code>main</code>, then the radar", "A task must ask for something click does not have, today and later"],
            ["Opt-in interrupt exit code", "The first design broke click's own Ctrl+C contract; the sweep caught it and the blueprint was redesigned"],
            ["Standard-library factory", "Judges need only Docker; nothing to install that can break"],
            ["Local-first models", "No keys needed to reproduce; hosted free models only for the one-shot difficulty check"]]) + """
      <h3>Known limits</h3><ul><li>Blueprints are click-specific; new repositories need new blueprints or accepted proposals.</li>
      <li>Agent code runs inside the pytest process; full isolation needs grading in a separate process.</li>
      <li>Greedy triage reports "no single culprit" when two hunks must be removed together.</li></ul>"""))
    return S


def write(name, secs, title):
    doc = f'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>{e(title)}</title><style>{CSS}</style></head><body><div id="bgpage"></div>{"".join(secs)}</body></html>'
    (HERE / name).write_text(doc, encoding="utf-8")
    print("wrote", name)


figures()
backgrounds()
write("report.html", report(), "TaskForge · Project report")
write("technical.html", technical(), "TaskForge · Technical architecture")

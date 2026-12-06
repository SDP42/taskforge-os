"""Fills the organizer's idea-submission template (docs/idea/template.pptx) with TaskForge's content.

Every template slide, background, header bar and heading is kept in place and in order; only the sample text under
each heading is replaced. Numbers come from submission/evidence (see docs/TaskForge-Deck.pptx speaker notes for sources).
Run:  python docs/idea/build_idea.py     (needs python-pptx)   ->  docs/TaskForge-Idea-Submission.pptx
"""
from __future__ import annotations

import copy
from pathlib import Path

from lxml import etree
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_CONNECTOR, MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.oxml.ns import qn
from pptx.util import Inches, Pt

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
TEMPLATE = HERE / "template.pptx"
OUT = ROOT / "docs" / "TaskForge-Idea-Submission.pptx"
ICON = lambda name, c="blue": str(HERE / "icons" / f"{name}-{c}.png")  # noqa: E731
SHOT = lambda n: str(ROOT / "docs" / "deck" / "img" / n)  # noqa: E731
QR = lambda n: str(ROOT / "docs" / "deck" / "img" / f"qr-{n}.png")  # noqa: E731

# template palette
BLUE, ORANGE, INK = "176EB8", "DC8335", "202729"
MUTED, LINE, CARD, SOFTB, SOFTO, GREEN, RED, WHITE = "5B6670", "D5DCE4", "F4F6F9", "E8F1FA", "FCF1E7", "1E8E5A", "C0392B", "FFFFFF"
SOFTG, SOFTR = "E7F5EE", "FBEAE8"
FONT = "Arial"
DRIVE = lambda i: f"https://drive.google.com/file/d/{i}/view?usp=sharing"  # noqa: E731
LINKS = {
    "render": "https://taskforge-os.onrender.com/",
    "server": "http://139.99.135.145/",
    "github": "https://github.com/SDP42/taskforge-os",
    "downloads": "https://taskforge-os.onrender.com/downloads",
    "solution": DRIVE("1hgSFFofZQzyaBdDImQuyiOCHtefaKq3T"),
    "demo": DRIVE("1DKmA8SIlwRGBUtBx2MAZ666Ar8f5FlAw"),
    "report": DRIVE("1aTB-3t7uOSnWfLendC-MqcWt1k4hZQuB"),
    "technical": DRIVE("1INoBRLNybAbj2gC1ZxDgVGjssCz5WMXD"),
}


def rgb(h: str) -> RGBColor:
    return RGBColor.from_string(h)


# ---------------------------------------------------------------- primitives
def rect(s, x, y, w, h, fill=CARD, line=LINE, lw=0.75, radius=0.06, shape=MSO_SHAPE.ROUNDED_RECTANGLE, name="box"):
    sh = s.shapes.add_shape(shape, Inches(x), Inches(y), Inches(w), Inches(h))
    sh.name = name
    if shape == MSO_SHAPE.ROUNDED_RECTANGLE:
        sh.adjustments[0] = min(0.5, radius / max(min(w, h), 0.01))
    if fill:
        sh.fill.solid(); sh.fill.fore_color.rgb = rgb(fill)
    else:
        sh.fill.background()
    if line:
        sh.line.color.rgb = rgb(line); sh.line.width = Pt(lw)
    else:
        sh.line.fill.background()
    sh.shadow.inherit = False
    sh.text_frame.text = ""
    return sh


def grad(sh, ang=0, a=BLUE, b=ORANGE):
    """The template's signature fill: blue -> orange, as on its bottom strip."""
    spPr = sh._element.spPr
    for tag in ("a:solidFill", "a:noFill", "a:gradFill", "a:pattFill", "a:blipFill"):
        for e in spPr.findall(qn(tag)):
            spPr.remove(e)
    g = etree.Element(qn("a:gradFill")); g.set("rotWithShape", "1")
    lst = etree.SubElement(g, qn("a:gsLst"))
    for pos, c in (("0", a), ("100000", b)):
        gs = etree.SubElement(lst, qn("a:gs")); gs.set("pos", pos); etree.SubElement(gs, qn("a:srgbClr")).set("val", c)
    lin = etree.SubElement(g, qn("a:lin")); lin.set("ang", str(int(ang * 60000))); lin.set("scaled", "0")
    spPr.find(qn("a:prstGeom")).addnext(g)
    return sh


def card(s, x, y, w, h, accent=BLUE, name="card", fill=WHITE, gradient=False):
    """White card with a coloured edge on the left (gradient edge for highlights)."""
    rect(s, x, y, w, h, fill=fill, line=LINE, radius=0.05, name=name)
    edge = rect(s, x, y + 0.03, 0.055, h - 0.06, fill=accent, line=None, shape=MSO_SHAPE.RECTANGLE, name=name + " edge")
    if gradient:
        grad(edge, 90)


def heading_mark(s):
    """Gradient marker to the left of the template heading."""
    grad(rect(s, 0.25, 0.71, 0.07, 0.27, line=None, shape=MSO_SHAPE.RECTANGLE, name="heading mark"), 90)


def badge(s, t, x, y, d=0.3, size=9):
    c = s.shapes.add_shape(MSO_SHAPE.OVAL, Inches(x), Inches(y), Inches(d), Inches(d))
    c.line.fill.background(); c.shadow.inherit = False; c.name = "badge " + t
    grad(c, 45)
    text(s, x, y, d, d, t, size=size, bold=True, color=WHITE, align="c", anchor="m", name="badge text")


def _bullet(p, char="•", color=BLUE, indent=0.13):
    pPr = p._p.get_or_add_pPr()
    pPr.set("marL", str(int(Inches(indent)))); pPr.set("indent", str(-int(Inches(indent))))
    for tag in ("a:buClr", "a:buFont", "a:buChar", "a:buNone"):
        for e in pPr.findall(qn(tag)):
            pPr.remove(e)
    clr = etree.SubElement(pPr, qn("a:buClr")); etree.SubElement(clr, qn("a:srgbClr")).set("val", color)
    etree.SubElement(pPr, qn("a:buFont")).set("typeface", "Arial")
    etree.SubElement(pPr, qn("a:buChar")).set("char", char)


def text(s, x, y, w, h, paras, size=10, color=INK, bold=False, align="l", anchor="t", font=FONT, space=2, name="text",
         lsp=None, bullets=False, link=None):
    """paras: str | list of (str | list of runs). A run is str or (str, dict(bold,color,size,italic,link))."""
    tb = s.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tb.name = name
    tf = tb.text_frame
    tf.word_wrap = True
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    tf.vertical_anchor = {"t": MSO_ANCHOR.TOP, "m": MSO_ANCHOR.MIDDLE, "b": MSO_ANCHOR.BOTTOM}[anchor]
    if isinstance(paras, str):
        paras = [paras]
    flat = []
    for para in paras:   # a "\n" in a plain string starts a new paragraph (keeps alignment on every line)
        flat.extend(para.split("\n") if isinstance(para, str) else [para])
    paras = flat
    for i, para in enumerate(paras):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = {"l": PP_ALIGN.LEFT, "c": PP_ALIGN.CENTER, "r": PP_ALIGN.RIGHT}[align]
        p.space_after = Pt(space)
        if lsp:
            p.line_spacing = lsp
        if bullets:
            _bullet(p)
        runs = para if isinstance(para, list) else [para]
        for r in runs:
            t, o = (r, {}) if isinstance(r, str) else r
            run = p.add_run()
            run.text = t
            f = run.font
            f.name = font; f.size = Pt(o.get("size", size)); f.bold = o.get("bold", bold); f.italic = o.get("italic", False)
            f.color.rgb = rgb(o.get("color", color))
            if o.get("link") or link:
                run.hyperlink.address = o.get("link") or link
    return tb


def icon(s, name, x, y, d=0.34, color="white", ring=None):
    c = s.shapes.add_shape(MSO_SHAPE.OVAL, Inches(x), Inches(y), Inches(d), Inches(d))
    c.line.fill.background(); c.shadow.inherit = False; c.name = "icon ring"
    if ring:
        c.fill.solid(); c.fill.fore_color.rgb = rgb(ring)
    else:
        grad(c, 45)
    pad = d * 0.22
    s.shapes.add_picture(ICON(name, color), Inches(x + pad), Inches(y + pad), Inches(d - 2 * pad), Inches(d - 2 * pad))


def arrow(s, x1, y1, x2, y2, color=MUTED, w=1.25, dash=False):
    c = s.shapes.add_connector(MSO_CONNECTOR.STRAIGHT, Inches(x1), Inches(y1), Inches(x2), Inches(y2))
    c.line.color.rgb = rgb(color); c.line.width = Pt(w)
    ln = c.line._get_or_add_ln()
    if dash:
        etree.SubElement(ln, qn("a:prstDash")).set("val", "dash")
    tail = etree.SubElement(ln, qn("a:tailEnd")); tail.set("type", "triangle"); tail.set("w", "med"); tail.set("len", "med")
    c.name = "arrow"
    return c


def chip(s, x, y, w, h, t, fill=SOFTB, color=BLUE, size=8, bold=True, align="c", line=None):
    rect(s, x, y, w, h, fill=fill, line=line, radius=0.05, name="chip")
    text(s, x + 0.05, y, w - 0.1, h, t, size=size, color=color, bold=bold, align=align, anchor="m", name="chip text")


def picture(s, path, x, y, w=None, h=None, link=None, border=LINE):
    pic = s.shapes.add_picture(path, Inches(x), Inches(y), Inches(w) if w else None, Inches(h) if h else None)
    if border:
        pic.line.color.rgb = rgb(border); pic.line.width = Pt(0.75)
    if link:
        pic.click_action.hyperlink.address = link
    return pic


def table(s, x, y, w, col_w, rows, size=8, header_fill=BLUE, row_h=0.26, first_bold=True, zebra=True, colors=None):
    shp = s.shapes.add_table(len(rows), len(rows[0]), Inches(x), Inches(y), Inches(w), Inches(row_h * len(rows)))
    tbl = shp.table
    tblPr = tbl._tbl.tblPr
    for e in tblPr.findall(qn("a:tableStyleId")):
        tblPr.remove(e)
    tblPr.set("firstRow", "1"); tblPr.set("bandRow", "0")
    for i, cw in enumerate(col_w):
        tbl.columns[i].width = Inches(cw)
    for r, row in enumerate(rows):
        tbl.rows[r].height = Inches(row_h)
        for c, val in enumerate(row):
            cell = tbl.cell(r, c)
            cell.margin_left = cell.margin_right = Inches(0.05); cell.margin_top = cell.margin_bottom = Inches(0.02)
            cell.vertical_anchor = MSO_ANCHOR.MIDDLE
            cell.fill.solid()
            cell.fill.fore_color.rgb = rgb(header_fill if r == 0 else (CARD if zebra and r % 2 == 0 else WHITE))
            runs = val if isinstance(val, list) else [val]
            tf = cell.text_frame; tf.word_wrap = True
            p = tf.paragraphs[0]
            for rr in runs:
                t, o = (rr, {}) if isinstance(rr, str) else rr
                run = p.add_run(); run.text = t
                f = run.font; f.name = FONT; f.size = Pt(o.get("size", size))
                f.bold = o.get("bold", r == 0 or (first_bold and c == 0))
                col = WHITE if r == 0 else o.get("color", (colors[c] if colors else INK))
                f.color.rgb = rgb(col)
                if o.get("link"):
                    run.hyperlink.address = o["link"]
            # thin borders
            tcPr = cell._tc.get_or_add_tcPr()
            for k, side in enumerate(("a:lnL", "a:lnR", "a:lnT", "a:lnB")):   # schema order: borders before the fill
                ln = etree.Element(qn(side)); ln.set("w", "6350")
                sf = etree.SubElement(ln, qn("a:solidFill")); etree.SubElement(sf, qn("a:srgbClr")).set("val", LINE)
                tcPr.insert(k, ln)
            if r == 0:   # header row in the template's blue -> orange gradient, one colour step per column
                fill = tcPr.find(qn("a:solidFill"))
                n = len(row) - 1 or 1
                mix = lambda t: "".join(f"{round(int(BLUE[j:j + 2], 16) * (1 - t) + int(ORANGE[j:j + 2], 16) * t):02X}" for j in (0, 2, 4))  # noqa: E731
                g = etree.Element(qn("a:gradFill"))
                lst = etree.SubElement(g, qn("a:gsLst"))
                for pos, t in (("0", c / (n + 1)), ("100000", (c + 1) / (n + 1))):
                    gs = etree.SubElement(lst, qn("a:gs")); gs.set("pos", pos); etree.SubElement(gs, qn("a:srgbClr")).set("val", mix(t))
                lin = etree.SubElement(g, qn("a:lin")); lin.set("ang", "0"); lin.set("scaled", "0")
                fill.addprevious(g); tcPr.remove(fill)
    shp.name = "table"
    return shp


# ---------------------------------------------------------------- template helpers
def keep_heading(shape, keep=1, heading=None):
    """Keep the first `keep` paragraphs (the template's heading) and drop the sample text below it."""
    txBody = shape.text_frame._txBody
    ps = txBody.findall(qn("a:p"))
    for p in ps[keep:]:
        txBody.remove(p)
    first = ps[0]
    # a heading paragraph may hold the sample text after a soft line break (<a:br/>): cut it there
    for br in first.findall(qn("a:br")):
        nxt = br.getnext()
        first.remove(br)
        while nxt is not None and nxt.tag != qn("a:endParaRPr"):
            n2 = nxt.getnext(); first.remove(nxt); nxt = n2
        break
    if heading is not None:
        rs = first.findall(qn("a:r"))
        rs[0].find(qn("a:t")).text = heading
        for r in rs[1:]:
            first.remove(r)
    shape.text_frame.auto_size = None
    bp = shape.text_frame._txBody.find(qn("a:bodyPr"))
    for e in list(bp):
        bp.remove(e)
    bp.set("tIns", "0"); bp.set("bIns", "0"); bp.set("anchor", "t")


def fit_box(shape, x, y, w, h):
    shape.left, shape.top, shape.width, shape.height = Inches(x), Inches(y), Inches(w), Inches(h)


def set_field(shape, label, value, size=16):
    """Title-slide field: keep the template's label run, add the value after it."""
    p = shape.text_frame._txBody.find(qn("a:p"))
    r0 = p.find(qn("a:r"))
    r0.find(qn("a:t")).text = label + " "
    r1 = copy.deepcopy(r0)
    r1.find(qn("a:t")).text = value
    r1.find(qn("a:rPr")).set("b", "1")
    sf = r1.find(qn("a:rPr")).find(qn("a:solidFill"))
    sf.find(qn("a:srgbClr")).set("val", BLUE)
    r0.addnext(r1)
    for r in (r0, r1):
        r.find(qn("a:rPr")).set("sz", str(size * 100))


def notes(s, t):
    s.notes_slide.notes_text_frame.text = t


# ---------------------------------------------------------------- slides
prs = Presentation(str(TEMPLATE))
S = list(prs.slides)
by_name = lambda s, n: next(sh for sh in s.shapes if sh.name == n)  # noqa: E731

# 1 ── title ------------------------------------------------------------------------------------------------------------
s = S[0]
set_field(by_name(s, "Google Shape;56;p14"), "Team Name :", "Outlierz")
set_field(by_name(s, "Google Shape;59;p14"), "Team Leader Name :", "Jeevesh Bodhani")
set_field(by_name(s, "Google Shape;57;p14"), "Problem Statement :", "Track 1 · Coding Task Factory")
fit_box(by_name(s, "Google Shape;56;p14"), 0.37, 3.05, 9.32, 0.42)
fit_box(by_name(s, "Google Shape;59;p14"), 0.39, 3.47, 9.32, 0.42)
fit_box(by_name(s, "Google Shape;57;p14"), 0.41, 3.89, 9.32, 0.42)
text(s, 0.52, 4.42, 9.0, 0.24, [[("Members: ", {"bold": True, "color": INK}), ("Jeevesh Bodhani (leader) · Swayam Panchal · Rishit Lahoti · Shreyas Kale", {"color": MUTED})]], size=11)
text(s, 0.52, 4.68, 9.0, 0.36, [[("TaskForge: ", {"bold": True, "color": ORANGE}),
                                 ("an automated factory that turns pallets/click 8.5.1 into Harbor 0.25 feature-development tasks, each one proven by running code, "
                                  "and a control room (TaskForge OS) that uses them to evaluate AI coding agents.", {"color": INK})]], size=10.5, lsp=1.1)
# at a glance: right of the template fields
rect(s, 6.42, 3.04, 3.22, 1.32, fill=SOFTB, line=None, radius=0.06, name="glance")
grad(rect(s, 6.42, 3.04, 3.22, 0.05, line=None, shape=MSO_SHAPE.RECTANGLE, name="glance band"), 0)
text(s, 6.54, 3.12, 3, 0.18, "AT A GLANCE", size=7.5, bold=True, color=ORANGE)
glance = [("FiGithub", "pallets/click 8.5.1", "pinned commit"), ("FiPackage", "11 verified tasks", "10 families"),
          ("FiCheckCircle", "Harbor 22/22", "nop 0.0 · oracle 1.0"), ("FiTarget", "109/109 mutants", "all caught")]
for i, (ic, a, b) in enumerate(glance):
    x = 6.52 + (i % 2) * 1.56; y = 3.36 + (i // 2) * 0.48
    icon(s, ic, x, y + 0.03, d=0.32)
    text(s, x + 0.38, y + 0.02, 1.16, 0.2, a, size=8, bold=True, color=BLUE)
    text(s, x + 0.38, y + 0.21, 1.16, 0.18, b, size=7, color=MUTED)
# links row
lk = [("FiGlobe", "Live demo", "taskforge-os.onrender.com", LINKS["render"]), ("FiGithub", "Code", "github.com/SDP42/taskforge-os", LINKS["github"]),
      ("FiPlayCircle", "Solution video", "Google Drive", LINKS["solution"]), ("FiFileText", "All documents", "/downloads", LINKS["downloads"])]
for i, (ic, a, b, u) in enumerate(lk):
    x = 0.52 + i * 2.3
    rect(s, x, 5.06, 2.18, 0.34, fill=WHITE, line=LINE, radius=0.05, name="link " + a)
    icon(s, ic, x + 0.05, 5.09, d=0.28)
    text(s, x + 0.39, 5.07, 1.76, 0.32, [[(a + "  ", {"bold": True, "color": BLUE, "link": u}), (b, {"color": MUTED, "size": 6.8, "link": u})]],
         size=7.5, anchor="m")
notes(s, "Team Outlierz (leader: Jeevesh Bodhani), Track 1 Coding Task Factory. Repository: pallets/click (one of the three compulsory starter repositories), "
         "pinned to the 8.5.1 release commit cf19179e8e2fd54c601378cec9e0d21bb12b6fb1.")

# 2 ── brief about the idea -------------------------------------------------------------------------------------------
s = S[1]
body = by_name(s, "Google Shape;67;p15")
body._element.getparent().remove(body._element)
fit_box(by_name(s, "Google Shape;65;p15"), 0.34, 0.74, 6, 0.4)
heading_mark(s)
text(s, 0.46, 1.17, 9.1, 0.62, [[
    ("TaskForge is a coding-task factory. ", {"bold": True, "color": BLUE}),
    ("It reads a real repository (pallets/click 8.5.1, pinned 40-character commit) and builds new feature-development tasks in the "
     "Harbor 0.25 format: a requirement (instruction.md), a reference patch, hidden tests and a Docker environment. "
     "No task ships until running code proves it. The same tasks then rank AI coding agents, gate AI-written pull requests and prove skills.", {})]],
    size=10, lsp=1.1)
steps = [("FiGitBranch", "1 · Generate", "A seeded blueprint (10 behaviour families, seed 42) picks a feature click does not have yet. "
          "The factory writes the requirement, the reference patch and hidden tests. Novelty is checked against upstream main."),
         ("FiShield", "2 · Prove", "Hidden tests must fail on the base commit and pass with the reference. All 2,434 existing click tests must "
          "stay green. Every planted bug (mutant) must be caught. Any failed gate drops the task."),
         ("FiPackage", "3 · Package", "A Harbor task folder with fail_to_pass.json and pass_to_pass.json. Grading runs in a separate verifier "
          "container. Evidence with hashes; ./judge.sh run replays it all.")]
for i, (ic, h, d) in enumerate(steps):
    x = 0.46 + i * 3.06
    card(s, x, 1.9, 2.88, 1.55, accent=[BLUE, ORANGE, GREEN][i], name="step " + h)
    icon(s, ic, x + 0.12, 2.0)
    text(s, x + 0.54, 2.0, 2.25, 0.34, h, size=12, bold=True, color=BLUE, anchor="m")
    text(s, x + 0.12, 2.4, 2.66, 0.76, d, size=8.3, lsp=1.0)
    if i < 2:
        arrow(s, x + 2.9, 2.67, x + 3.04, 2.67, color=ORANGE, w=1.75)
    chip(s, x + 0.12, 3.18, 2.66, 0.22, ["Out: requirement + patch + hidden tests", "Out: only tasks that pass G1–G5", "Out: Harbor folder + hashed evidence"][i],
         fill=[SOFTB, SOFTO, SOFTG][i], color=[BLUE, ORANGE, GREEN][i], size=7)
text(s, 0.46, 3.58, 6, 0.22, "PROVEN ON THE SUBMITTED BATCH", size=8, bold=True, color=ORANGE)
stats = [("11", "tasks in 10\nbehaviour families"), ("155", "hidden feature tests,\nall fail-to-pass"), ("2,434", "existing click tests\nkept green per task"),
         ("22/22", "Harbor runs: nop 0.0,\noracle 1.0"), ("109/109", "planted bugs caught\n(+95/95 in variants)"), ("×2", "same batch hash\nb8630939 on 2 runs")]
for i, (n, l) in enumerate(stats):
    x = 0.46 + i * 1.53
    rect(s, x, 3.82, 1.43, 0.95, fill=WHITE, line=LINE, radius=0.05, name="stat " + n)
    grad(rect(s, x, 3.82, 1.43, 0.06, line=None, shape=MSO_SHAPE.RECTANGLE, name="stat band"), 0)
    text(s, x + 0.08, 3.86, 1.27, 0.4, n, size=17, bold=True, color=BLUE if i % 2 == 0 else ORANGE)
    text(s, x + 0.08, 4.26, 1.3, 0.5, l, size=7.5, color=MUTED, lsp=1.0)
card(s, 0.46, 4.88, 9.08, 0.5, accent=ORANGE, fill=SOFTO, gradient=True, name="around it")
text(s, 0.58, 4.88, 8.9, 0.5, [[("Around the factory: ", {"bold": True, "color": ORANGE}),
     ("TaskForge OS, a control room with 61 apps in 8 Spaces. Judge Mode, Code Blue, Novelty Radar, Relay Tasks and Trust Court all read the same "
      "evidence files. Every number on screen comes from a live endpoint.", {})]], size=8.5, anchor="m", lsp=1.05)
notes(s, "Brief: Generate, Prove, Package. All numbers are from submission/evidence and SCORECARD.md, produced by python -m taskfactory report.")

# 3 ── opportunity ----------------------------------------------------------------------------------------------------
s = S[2]
h = by_name(s, "Google Shape;73;p16")
keep_heading(h, keep=1)
fit_box(h, 0.34, 0.68, 9.32, 0.34)
heading_mark(s)
cols = [(0.34, "How different is it from any of the other existing ideas?"), (3.48, "How will it be able to solve the problem?"),
        (6.62, "USP of the proposed solution")]
for x, q in cols:
    grad(rect(s, x, 1.12, 3.04, 0.42, line=None, name="question"), 0)
    text(s, x + 0.1, 1.12, 2.86, 0.42, q, size=9, bold=True, color=WHITE, anchor="m", lsp=1.0)
# col 1: existing ideas and what they lack
ex = [("HumanEval / MBPP", "small public puzzles; saturated and leaked into training data"),
      ("SWE-bench / Verified", "32.67% of solved issues had the answer in the issue; 31.08% passed on weak tests"),
      ("SWE-bench Verified audit", "OpenAI (2026): 35.5% of 138 hard tasks demand one exact implementation"),
      ("SWE-bench Pro", "audits flag 27–34% of tasks as broken"),
      ("LiveCodeBench", "fresh contest puzzles fight leaks, but no real repository or feature work"),
      ("SWE-smith / SWE-Gym", "scale to 50k tasks, but never prove the tests catch wrong code"),
      ("Defects4J / BugsInPy", "real repositories, but bug fixes only, never new features"),
      ("Hand-made by vendors", "₹17,600–1,76,000 per task, slow, hard to rerun")]
y = 1.64
for n, d in ex:  # 7 rows, height by length (about 62 characters a line at 7.3 pt)
    lines = -(-len(n + ": " + d) // 62)
    text(s, 0.4, y, 2.95, lines * 0.13 + 0.04, [[(n + ": ", {"bold": True}), (d, {"color": MUTED})]], size=7.3, lsp=1.0)
    y += lines * 0.13 + 0.07
card(s, 0.34, 4.12, 3.04, 1.24, accent=ORANGE, fill=SOFTO, gradient=True, name="different")
text(s, 0.44, 4.14, 2.86, 1.2, [[("What is different: ", {"bold": True, "color": ORANGE}),
     ("we do not collect tasks, we manufacture them from a pinned commit, and every task carries its own proof: mutation testing, novelty against "
      "upstream main, a separate verifier container and byte-identical reruns.", {})]], size=8.5, lsp=1.05, anchor="m")
# col 2: gap -> fix -> proof
gp = [("Weak tests", "Mutation testing on the reference", "109/109"), ("Leaked answers", "Novelty vs upstream main", "Radar 11/11"),
      ("Gaming the grader", "Separate verifier restores tests", "13/13 gates"), ("Not repeatable", "Seed 42 + pinned commit", "same hash ×2"),
      ("Copy-paste tasks", "Cross-run variants' tests", "22/22 distinct"), ("Too costly", "Laptop + Docker + local models", "11 tasks · 259 s"),
      ("Agents crash or stall", "Code Blue and Relay recover the run", "18/21 · 10/10")]
for i, (g, f, p) in enumerate(gp):
    y = 1.64 + i * 0.52
    card(s, 3.48, y, 3.04, 0.47, accent=RED, name="gap " + g)
    text(s, 3.56, y + 0.02, 1.95, 0.22, g, size=8, bold=True, color=RED)
    text(s, 3.56, y + 0.22, 2.0, 0.24, f, size=7.5, color=INK)
    chip(s, 5.55, y + 0.11, 0.9, 0.26, p, fill=SOFTG, color=GREEN, size=7)
# col 3: USP
usp = [("Proven, not assumed", "every hidden test is shown to fail on base, pass with the reference and catch planted bugs"),
       ("Cheat-proof grading", "the verifier runs in its own container; editing tests, conftest or pytest plugins scores 0"),
       ("Repeatable to the byte", "same commit + seed gives the same packages and batch hash"),
       ("Stays fresh", "Novelty Radar re-checks shipped tasks against new upstream code"),
       ("Real agent signal", "best free model solves 5/11; five 'perfect' answers that broke click were caught"),
       ("Free and local-first", "Docker + Ollama, no paid API; one command: ./judge.sh run")]
for i, (h_, d) in enumerate(usp):
    y = 1.62 + i * 0.53
    icon(s, "FiCheck", 6.64, y + 0.02, d=0.28)
    text(s, 6.98, y, 2.68, 0.6, [[(h_ + ". ", {"bold": True, "color": BLUE}), (d[0].upper() + d[1:] + ".", {})]], size=8, lsp=1.0)
card(s, 6.62, 4.82, 3.04, 0.54, accent=BLUE, fill=SOFTB, gradient=True, name="one line")
text(s, 6.74, 4.82, 2.88, 0.54, [[("In one line: ", {"bold": True, "color": BLUE}),
     ("real-repo feature tasks with built-in proof, cheaper to make and harder to game than any benchmark above.", {})]], size=7.8, anchor="m", lsp=1.0)
notes(s, "Sources: SWE-Bench+ (arXiv 2410.06992), The SWE-Bench Illusion (arXiv 2506.12286), SWE-smith (arXiv 2504.21798), OpenAI on SWE-bench Verified (2026), "
         "Epoch AI on RL environment pricing. Proof chips are from submission/evidence.")

# 4 ── features ---------------------------------------------------------------------------------------------------------
s = S[3]
h = by_name(s, "Google Shape;80;p17")
keep_heading(h, keep=1)
fit_box(h, 0.34, 0.68, 9.32, 0.34)
heading_mark(s)
feats = [("FiLayers", "Automated task factory", "Real repo in, Harbor 0.25 feature tasks out: instruction.md, reference patch, hidden tests, Dockerfile and task.toml with the 40-char base commit. One command, 259 s.", "11 tasks"),
         ("FiShield", "Five validation gates", "G1 fail on base, G2 pass with reference, G3 all 2,434 old tests green, G4 every mutant caught, G5 same hash on rerun. Any failure drops the task.", "13/13 gate cases"),
         ("FiTarget", "Mutation testing", "Small bugs are planted in every reference patch (flipped conditions, off-by-one, dropped branches). The hidden tests must fail on each one; weak tests are rejected.", "109/109 + 95/95"),
         ("FiShuffle", "Seeded variants", "Each blueprint yields a second variant with different rules (e.g. 1024 vs 1000 bytes). A's reference must fail B's tests, so they differ in behaviour, not wording.", "22/22 distinct"),
         ("FiLock", "Cheat-proof verifier", "Grading runs in its own container with the original tests restored. Editing tests, conftest or pytest plugins scores 0. Reward: 0 if any old test breaks, else share passed.", "8 cheats score 0"),
         ("FiPlayCircle", "Judge Mode", "Judges replay the evidence claim by claim: all 22 packages graded in Docker, nop 0.0, oracle 1.0, batch hash b8630939. In the OS or with ./judge.sh run.", "./judge.sh run"),
         ("FiLifeBuoy", "Code Blue", "When an agent's change breaks existing tests, Code Blue finds the guilty hunks, keeps the good ones and writes a handover brief for the next attempt.", "18/21 rescued"),
         ("FiRadio", "Novelty Radar", "After release, every task is re-checked against newer upstream click. If upstream ships the feature, the task is flagged stale. Storm drills test the alarm.", "11/11 still new"),
         ("FiFastForward", "Relay Tasks", "When an agent stalls or crashes, its partial work becomes the starting point of a new leg-2 task, validated by the same gates.", "10/10 valid")]
for i, (ic, t, d, p) in enumerate(feats):
    x = 0.34 + (i % 3) * 3.13; y = 1.12 + (i // 3) * 0.97
    card(s, x, y, 3.0, 0.9, accent=BLUE if i % 2 == 0 else ORANGE, name="feature " + t)
    icon(s, ic, x + 0.1, y + 0.1, d=0.32)
    text(s, x + 0.5, y + 0.1, 1.55, 0.32, t, size=9.5, bold=True, color=BLUE, anchor="m")
    chip(s, x + 2.0, y + 0.13, 0.92, 0.25, p, fill=SOFTO, color=ORANGE, size=6.5)
    text(s, x + 0.14, y + 0.44, 2.8, 0.45, d, size=6.9, lsp=1.0)
card(s, 0.34, 4.06, 9.26, 1.32, accent=BLUE, fill=SOFTB, gradient=True, name="beyond")
text(s, 0.46, 4.1, 6, 0.22, "BEYOND TRACK 1: TASKFORGE OS (61 APPS, 8 SPACES)", size=8, bold=True, color=BLUE)
more = [("Arena + MCP", "real agents on the tasks; any agent can call us over MCP"), ("Trust Court", "one merge verdict for an AI pull request"),
        ("Slopsquat Shield", "catches made-up and typosquatted packages"), ("Skill Passport", "signed, offline-checkable proof of skill"),
        ("Private Vault", "one switch seals all network egress"), ("Story Mode", "narrated walk-throughs with real backend calls"),
        ("Code City", "the repository and its tasks as a 3D city"), ("Business Space", "ROI, workflows and integrations for a company"),
        ("Monitor + LED wall", "live status of every run and gate")]
for i, (t, d) in enumerate(more):
    x = 0.46 + (i % 3) * 3.06; y = 4.34 + (i // 3) * 0.34
    icon(s, ["FiActivity", "FiShield", "FiSearch", "FiAward", "FiLock", "FiBookOpen", "FiLayers", "FiBriefcase", "FiMonitor"][i], x, y + 0.02, d=0.24)
    text(s, x + 0.3, y, 2.7, 0.33, [[(t + ": ", {"bold": True, "color": INK}), (d, {"color": MUTED})]], size=7.5, lsp=1.0)
notes(s, "Features: the first nine are the Track 1 factory and its tools. The bottom row is TaskForge OS, which uses the verified tasks. "
         "GitHub, CI, Slack and Jira connectors run in Sandbox until a company adds its own keys.")

# 5 ── process flow + use cases ---------------------------------------------------------------------------------------
s = S[4]
h = by_name(s, "Google Shape;87;p18")
keep_heading(h, keep=1)
fit_box(h, 0.34, 0.68, 9.32, 0.34)
heading_mark(s)
text(s, 0.34, 1.08, 5, 0.2, "PROCESS FLOW: ONE COMMAND, TEN STAGES (taskfactory/pipeline.py)", size=8, bold=True, color=ORANGE)
flow = [("Pin repo", "click 8.5.1\ncf19179…"), ("Build env", "Docker, pip\ninstall -e ."), ("Baseline", "2,434 tests\nmust pass"), ("Blueprint", "10 families\nseed 42"),
        ("Generate", "requirement +\nreference patch"), ("Hidden tests", "155 fail-to-pass\n+ P2P list"), ("Five gates", "G1–G5 + mutants\n(see below)"),
        ("Package", "Harbor 0.25\ntask folder"), ("Harbor run", "nop 0.0\noracle 1.0"), ("Evidence", "hashes, logs,\nSCORECARD.md")]
bw, gap = 0.86, 0.077
for i, (t, d) in enumerate(flow):
    x = 0.34 + i * (bw + gap)
    gate = t == "Five gates"
    st = rect(s, x, 1.34, bw, 0.86, fill=SOFTB, line=None, name="stage " + t)
    if gate:
        grad(st, 45)
    text(s, x + 0.03, 1.38, bw - 0.06, 0.25, f"{i + 1} · {t}", size=7.5, bold=True, color=WHITE if gate else BLUE, align="c")
    text(s, x + 0.03, 1.65, bw - 0.06, 0.52, d, size=6.8, color=WHITE if gate else INK, align="c", lsp=1.0)
    if i < len(flow) - 1:
        arrow(s, x + bw, 1.77, x + bw + gap, 1.77, color=MUTED, w=1)
# gates detail
rect(s, 0.34, 2.32, 9.26, 1.22, fill=WHITE, line=ORANGE, name="gates")
text(s, 0.46, 2.36, 6, 0.2, "THE FIVE GATES: A TASK SHIPS ONLY IF ALL PASS", size=8, bold=True, color=ORANGE)
gates = [("G1", "Hidden tests FAIL on the base commit (the feature is really missing)"), ("G2", "Hidden tests PASS with the reference patch"),
         ("G3", "All 2,434 existing click tests still pass (pass_to_pass)"), ("G4", "Every planted bug in the reference is caught by the tests"),
         ("G5", "Rebuild from the same commit + seed gives the same bytes")]
for i, (g, d) in enumerate(gates):
    x = 0.46 + i * 1.83
    badge(s, g, x, 2.6, d=0.34, size=8)
    text(s, x + 0.38, 2.6, 1.42, 0.62, d, size=7, lsp=1.0)
text(s, 0.46, 3.24, 9.0, 0.26, [[("Reject path: ", {"bold": True, "color": RED}),
     ("any failed gate drops the task and logs the reason. Reward rule (grade.py): 0.0 if any pass_to_pass test fails, otherwise the share of "
      "fail_to_pass tests that pass. 1.0 = all pass.", {})]], size=7.5)
# use cases
text(s, 0.34, 3.64, 5, 0.2, "USE CASES: WHO USES IT AND HOW", size=8, bold=True, color=BLUE)
uc = [("FiAward", "Hackathon judge", "Runs ./judge.sh run: rebuilds and grades all 22 packages in Docker, checks nop 0.0 / oracle 1.0 and the batch hash.", "Gets: a pass/fail per claim, in minutes."),
      ("FiCpu", "AI lab", "Buys fresh, verified task packs to train and evaluate coding agents; Radar flags tasks that upstream has caught up with.", "Gets: proven tasks, kept fresh."),
      ("FiBarChart2", "Engineering leader", "Compares agents in Arena on the same tasks and cost; picks one with evidence, not a leaderboard.", "Gets: solve rate, cost per fix, failure types."),
      ("FiUsers", "Team shipping AI code", "Sends an AI pull request to Trust Court: tests, behaviour diff and planted bugs in one verdict.", "Gets: merge or hold, with reasons.")]
for i, (ic, t, d, out) in enumerate(uc):
    x = 0.34 + i * 2.33
    card(s, x, 3.88, 2.22, 1.5, accent=[BLUE, ORANGE, BLUE, ORANGE][i], name="use case " + t)
    icon(s, ic, x + 0.1, 3.96, d=0.32)
    text(s, x + 0.5, 3.96, 1.65, 0.32, t, size=9, bold=True, color=BLUE, anchor="m")
    text(s, x + 0.14, 4.34, 2.0, 0.72, d, size=7.3, lsp=1.03)
    chip(s, x + 0.14, 5.04, 1.98, 0.26, out, fill=SOFTG, color=GREEN, size=6.5)
notes(s, "Process: python -m taskfactory run executes the ten stages. Gates G1 to G5 plus the gate self-test (13/13 cases: 5 bad candidates rejected, "
         "8 simulated agents including 3 cheaters get the right reward).")

# 6 ── wireframes: real screens -----------------------------------------------------------------------------------------
s = S[5]
h = by_name(s, "Google Shape;94;p19")
keep_heading(h, keep=1)
fit_box(h, 0.34, 0.68, 9.32, 0.34)
heading_mark(s)
text(s, 0.34, 1.04, 9.3, 0.3, [[("Real screens of the working prototype, not mock-ups. ", {"bold": True, "color": ORANGE}),
     ("The command line (./judge.sh) and the web control room read the same evidence.", {"color": MUTED})]], size=8.5)
shots = [("os1.jpg", "Home", "What needs a human, the Track 1 card and a start-here strip"),
         ("harbor.jpg", "Harbor Factory", "11 tasks from click 8.5.1, the forge line and Judge Mode"),
         ("gates.jpg", "Five gates", "Fail on base, pass with reference, 2,434 old tests, 109/109 mutants"),
         ("matrix.jpg", "Validation matrix", "Every package graded in Harbor: nop 0.0, oracle 1.0"),
         ("judge.jpg", "Judge Mode", "Replays the evidence claim by claim; batch b8630939"),
         ("codeblue.jpg", "Code Blue", "Triage and salvage of a crashed agent run: 18/21 rescued")]
pw, ph = 2.96, 2.96 * 9 / 16
for i, (f, t, d) in enumerate(shots):
    x = 0.34 + (i % 3) * 3.15; y = 1.36 + (i // 3) * 2.03
    picture(s, SHOT(f), x, y, w=pw, h=ph, link=LINKS["render"] + "os")
    badge(s, str(i + 1), x + 0.07, y + 0.07, d=0.3, size=9)
    text(s, x, y + ph + 0.04, pw, 0.36, [[(t + ": ", {"bold": True, "color": BLUE}), (d, {"color": INK})]], size=7.5, lsp=1.0)
notes(s, "Screens captured from the running prototype. Live: " + LINKS["render"] + " (light demo) and " + LINKS["server"] + " (full OS).")

# 7 ── architecture: the team's diagram (docs/idea/architecture.png) + how to read it -----------------------------------
s = S[6]
h = by_name(s, "Google Shape;101;p20")
keep_heading(h, keep=1)
fit_box(h, 0.34, 0.68, 9.32, 0.34)
heading_mark(s)
picture(s, str(HERE / "architecture.png"), 0.25, 1.06, w=9.5, h=9.5 * 727 / 1920, border=None)
read = [("FiSettings", "Factory", "Ten stages. Five gates drop any weak task before it ships."),
        ("FiShield", "Grading", "The agent edits code in one container; the tests run in a separate verifier."),
        ("FiFileText", "Evidence", "Every number in the OS is read from submission/evidence, nothing is typed in."),
        ("FiLock", "Vault", "Every network call passes the egress guard. Sealed means local models only.")]
for i, (ic, t, d) in enumerate(read):
    x = 0.25 + i * 2.39
    card(s, x, 4.74, 2.3, 0.64, accent=[BLUE, ORANGE, GREEN, RED][i], name="read " + t)
    icon(s, ic, x + 0.12, 4.88, d=0.36)
    text(s, x + 0.56, 4.76, 1.7, 0.6, [[(t + ". ", {"bold": True, "color": BLUE}), (d, {})]], size=7.2, anchor="m", lsp=1.0)
notes(s, "Architecture: inputs → ten-stage factory with five gates → Harbor (agent and verifier containers) → evidence. The OS backend only reads evidence, "
         "so every number in the UI can be traced to a file. Render profile: deploy/render (TF-IDF instead of the embedding model, heavy actions off).")

# 8 ── technologies: a layered stack, not a table ---------------------------------------------------------------------
s = S[7]
h = by_name(s, "Google Shape;108;p21")
keep_heading(h, keep=1)
fit_box(h, 0.34, 0.68, 9.32, 0.34)
heading_mark(s)


def mix(t):
    return "".join(f"{round(int(BLUE[j:j + 2], 16) * (1 - t) + int(ORANGE[j:j + 2], 16) * t):02X}" for j in (0, 2, 4))


def chips_row(s, x, y, w, items, size=6.6, fill=WHITE, color=INK, line=LINE, h=0.21, gap=0.05):
    cx, cy = x, y
    for t in items:
        cw = len(t) * 0.05 + 0.16
        if cx + cw > x + w:
            cx, cy = x, cy + h + 0.04
        chip(s, cx, cy, cw, h, t, fill=fill, color=color, size=size, line=line)
        cx += cw + gap
    return cy + h


text(s, 0.25, 1.06, 6, 0.2, "THE STACK, FROM THE SCREEN DOWN TO THE GRADER", size=7.5, bold=True, color=ORANGE)
layers = [("FiMonitor", "Front end", "what people see", ["React 18.3", "TypeScript 5.6", "Vite 5.4", "Zustand", "TanStack Query", "three.js", "GSAP 3.12"],
           "61 apps in one shell, a 3D Code City, split bundles that load fast"),
          ("FiMic", "Voice and docs", "stories and reports", ["edge-tts (en-IN neural)", "ReportLab", "pptxgenjs", "Playwright → PDF"],
           "Narrated Story Mode; every report and deck is built from code"),
          ("FiServer", "Backend", "API on :8077", ["FastAPI 0.115", "Uvicorn 0.32", "Pydantic 2.10", "SQLite", "Server-Sent Events"],
           "A typed API; live updates reach the screen without polling"),
          ("FiTrendingUp", "ML and scoring", "small CPU models", ["scikit-learn 1.5", "NumPy 2.1", "fastembed 0.4", "bge-small (ONNX)", "VADER"],
           "IRT task difficulty, triage and retrieval, all on a laptop CPU"),
          ("FiCpu", "Models and agents", "who solves the tasks", ["Ollama · qwen2.5-coder 1.5B", "OpenRouter free tier", "Nemotron 3.5 Super / 3 Ultra", "MCP 1.12"],
           "Agents are evaluated with no paid API; any agent can call us over MCP"),
          ("FiSettings", "Task factory", "the Track 1 deliverable", ["Python 3.12 stdlib", "git worktrees", "pytest 9.0.2", "ruff", "seed 42"],
           "Judges need only Docker; exact commits; click's own test runner"),
          ("FiPackage", "Grading", "where reward is decided", ["Harbor 0.25", "Docker", "Colima (macOS)", "verifier container", "grade.py"],
           "The official task format; the agent can never touch the tests")]
for i, (ic, name, role, chips_, why) in enumerate(layers):
    y = 1.3 + i * 0.555
    c = mix(i / (len(layers) - 1))
    rect(s, 0.25, y, 6.85, 0.5, fill=WHITE, line=LINE, radius=0.05, name="layer " + name)
    lb = rect(s, 0.25, y, 1.55, 0.5, fill=c, line=None, radius=0.05, name="layer label " + name)
    s.shapes.add_picture(ICON(ic, "white"), Inches(0.32), Inches(y + 0.13), Inches(0.24), Inches(0.24))
    text(s, 0.62, y + 0.04, 1.16, 0.44, [[(name, {"bold": True, "size": 8.3})], [(role, {"size": 6.2})]], color=WHITE, anchor="m", lsp=0.95, space=0)
    chips_row(s, 1.88, y + 0.05, 5.16, chips_, size=6.4, fill=SOFTB if i % 2 == 0 else SOFTO, color=BLUE if i % 2 == 0 else ORANGE, line=None)
    text(s, 1.88, y + 0.29, 5.16, 0.2, [[("Why: ", {"bold": True, "color": c}), (why, {"color": MUTED})]], size=6.6, anchor="m")
# cross-cutting pillars
text(s, 7.25, 1.06, 2.5, 0.2, "ACROSS EVERY LAYER", size=7.5, bold=True, color=BLUE)
pillars = [("FiLock", "Security", RED, ["cryptography 44", "Ed25519 signatures", "scrypt API keys", "Vault egress guard"],
            "Signed passports, checkable offline. Hashed API keys. One switch seals all egress."),
           ("FiCheckSquare", "Testing", GREEN, ["pytest", "Vitest", "tsc", "UI coverage test"],
            "pytest, Vitest and tsc before every commit. Every number on screen must come from an endpoint."),
           ("FiUploadCloud", "Deploy", BLUE, ["Docker", "Render 512 MB", "Ubuntu + Apache", "GitHub"],
            "One Docker image for laptop, server and Render. 512 MB profile, peak 245 MB.")]
for i, (ic, name, c, chips_, why) in enumerate(pillars):
    y = 1.3 + i * 1.3
    card(s, 7.25, y, 2.5, 1.22, accent=c, name="pillar " + name)
    icon(s, ic, 7.38, y + 0.08, d=0.3, ring=c)
    text(s, 7.76, y + 0.08, 1.9, 0.3, name, size=9, bold=True, color=c, anchor="m")
    end = chips_row(s, 7.38, y + 0.45, 2.3, chips_, size=6.3, fill=CARD, color=INK, line=LINE, h=0.19)
    text(s, 7.38, end + 0.04, 2.3, y + 1.2 - end - 0.04, why, size=6.6, color=MUTED, lsp=1.0)
rect(s, 0.25, 5.2, 9.5, 0.2, fill=SOFTO, line=None, radius=0.04, name="licence line")
text(s, 0.33, 5.2, 9.4, 0.2, [[("All free and open source (MIT, BSD, Apache-2.0). ", {"bold": True, "color": ORANGE}),
     ("Every tool and model is declared in the technical document. No API keys in code; keys are read from the environment.", {"color": INK})]], size=6.8, anchor="m")
notes(s, "Model use: the factory itself is deterministic and does not call a model for the submitted batch. Models are used to evaluate agents "
         "(Ollama locally, OpenRouter free tier) and are listed in docs/13-technical-explanation.md.")

# 9 ── cost, in rupees: what each item costs and why it is zero ----------------------------------------------------------
s = S[8]
h = by_name(s, "Google Shape;115;p22")
keep_heading(h, keep=1)
fit_box(h, 0.34, 0.68, 9.32, 0.34)
heading_mark(s)
RATE = 88   # rupees per US dollar, approximate; US$ prices (Render, Epoch AI) are converted with it
tiles = [("FiCode", "₹0", "Software", "Every tool is open source (MIT, BSD, Apache-2.0). There is no licence to buy."),
         ("FiSettings", "₹0", "Build a batch", "Runs on a laptop CPU the team already has: 11 tasks in 259 s. No cloud GPU."),
         ("FiCpu", "₹0", "Agent evaluation", "Ollama runs models locally; bigger models use OpenRouter's free tier. No paid API key."),
         ("FiCloud", "₹0", "Demo hosting", "Render's free plan (512 MB) and a server the team already runs."),
         ("FiHardDrive", "₹0", "Storage", "Evidence and packages are about 14 MB, kept free in the GitHub repository."),
         ("FiTrendingUp", f"₹{25 * RATE:,}/mo", "Bigger demo", "Optional. Only to put the full OS with embeddings online: Render 1 CPU / 2 GB (US$25).")]
for i, (ic, v, t, d) in enumerate(tiles):
    x = 0.25 + i * 1.59
    opt = i == 5
    rect(s, x, 1.06, 1.5, 1.4, fill=SOFTO if opt else WHITE, line=ORANGE if opt else LINE, radius=0.06, name="tile " + t)
    grad(rect(s, x, 1.06, 1.5, 0.05, line=None, shape=MSO_SHAPE.RECTANGLE, name="tile band"), 0)
    icon(s, ic, x + 0.08, 1.17, d=0.32)
    text(s, x + 0.46, 1.14, 1.02, 0.38, v, size=15 if not opt else 11, bold=True, color=ORANGE if opt else GREEN, anchor="m")
    text(s, x + 0.08, 1.54, 1.38, 0.2, t, size=8, bold=True, color=BLUE)
    text(s, x + 0.08, 1.76, 1.38, 0.68, [[("Optional: " if opt else "Why ₹0: ", {"bold": True, "color": ORANGE if opt else GREEN}),
                                         (d.replace("Optional. ", ""), {"color": INK})]], size=6.8, lsp=1.0)
text(s, 0.25, 2.56, 5.4, 0.2, f"COST PER VERIFIED TASK (Epoch AI prices, at about ₹{RATE} per US$1)", size=7.5, bold=True, color=ORANGE)
bars = [("By hand, 1 task", "₹17,600 – ₹1,76,000", 5.3, RED), ("By hand, 11 tasks", "₹1,93,600 – ₹19,36,000", 5.3, RED),
        ("TaskForge, 11 tasks", "≈ 4 minutes of laptop time, ₹0", 0.9, GREEN)]
for i, (l, v, w_, c) in enumerate(bars):
    y = 2.8 + i * 0.36
    text(s, 0.25, y, 1.25, 0.28, l, size=7.3, bold=True, anchor="m")
    rect(s, 1.5, y + 0.02, w_ * 0.72, 0.25, fill=c, line=None, radius=0.03, name="bar " + l)
    text(s, 1.56 + (0.0 if w_ > 2 else w_ * 0.72), y + 0.02, 3.4, 0.25, v, size=7.5, bold=True, color=WHITE if w_ > 2 else GREEN, anchor="m")
text(s, 0.25, 3.92, 5.4, 0.2, "HOW IT GROWS WITH YOU", size=7.5, bold=True, color=BLUE)
path = [("FiHome", "Hackathon", "a laptop + Docker, what we used", "₹0"), ("FiUsers", "Team", "a CI runner that builds nightly batches", "₹0 extra"),
        ("FiBriefcase", "Company", "a private server behind the Vault, or Render 2 GB", f"from ₹{25 * RATE:,}/mo")]
for i, (ic, t, d, v) in enumerate(path):   # shapes first, then text, so no arrow covers the text before it
    x = 0.25 + i * 1.78
    sh = s.shapes.add_shape(MSO_SHAPE.CHEVRON if i else MSO_SHAPE.PENTAGON, Inches(x), Inches(4.14), Inches(1.9), Inches(1.24))
    sh.line.fill.background(); sh.shadow.inherit = False; sh.name = "grow " + t
    sh.adjustments[0] = 0.35
    grad(sh, 0, mix(i / 2.6), mix((i + 1) / 2.6))
for i, (ic, t, d, v) in enumerate(path):
    x = 0.25 + i * 1.78 + (0.45 if i else 0.12)
    s.shapes.add_picture(ICON(ic, "white"), Inches(x), Inches(4.24), Inches(0.22), Inches(0.22))
    text(s, x + 0.28, 4.23, 0.95, 0.24, t, size=8.3, bold=True, color=WHITE, anchor="m")
    text(s, x, 4.52, 1.12, 0.46, d, size=6.8, color=WHITE, lsp=1.0)
    text(s, x, 5.02, 1.2, 0.26, v, size=9, bold=True, color=WHITE)
card(s, 5.75, 2.56, 4.0, 2.82, accent=BLUE, fill=SOFTB, gradient=True, name="scale")
text(s, 5.88, 2.6, 3.7, 0.2, "HOW THE COST SCALES, AND WHAT IS NOT COUNTED", size=7.5, bold=True, color=BLUE)
sc = [("FiCpu", "Compute, not people", "Cost grows with Docker minutes, not expert hours. One command builds a whole batch."),
      ("FiServer", "Runs where the code is", "Laptop, CI or a private server. Source code never leaves the company."),
      ("FiRepeat", "Reuse, not rebuild", "Novelty Radar finds tasks that went stale after an upstream change; only those are rebuilt."),
      ("FiAward", "Event credits", "Organizer model credits can add extra agent runs. The batch did not need them."),
      ("FiAlertTriangle", "Not counted", "Laptops the team already owns, electricity, and the time four people gave to the hackathon.")]
for i, (ic, t, d) in enumerate(sc):
    y = 2.86 + i * 0.5
    icon(s, ic, 5.9, y + 0.04, d=0.3)
    text(s, 6.28, y, 3.4, 0.46, [[(t + ". ", {"bold": True, "color": BLUE}), (d, {})]], size=7.4, lsp=1.0, anchor="m")
notes(s, f"All amounts in Indian rupees at about ₹{RATE} per US$1. Hand-made task prices: Epoch AI, state of RL environments (2025): typical US$200 to "
         "US$2,000 per task, complex software tasks up to about US$20,000. Render prices are the public plan prices shown in the Render dashboard (US$25/month "
         "for 1 CPU / 2 GB). Not counted: hardware the team already owns, electricity and team time.")

# 10 ── hackathon requirements: a checklist of cards + QR codes --------------------------------------------------------
s = S[9]
h = by_name(s, "Google Shape;122;p23")
keep_heading(h, keep=1)
fit_box(h, 0.34, 0.68, 9.32, 0.34)
heading_mark(s)
L = LINKS
req = [("FiGitCommit", "One starter repository", "pallets/click, release 8.5.1. The 40-char base_commit is in every task.toml.", "github.com/pallets/click", "https://github.com/pallets/click"),
       ("FiStar", "Feature tasks, not bug fixes", "11 new features in 10 behaviour families. The guide asks for 5 distinct.", "submission/tasks", L["github"] + "/tree/main/submission/tasks"),
       ("FiFolder", "Harbor 0.25 package", "instruction.md, solution/, tests/ with fail_to_pass + pass_to_pass, environment/, task.toml.", "TASKS.md", L["github"] + "/blob/main/submission/TASKS.md"),
       ("FiGrid", "Validation matrix", "nop 0.0 and oracle 1.0 on all 22 packages (11 tasks + 11 variants).", "EVIDENCE.md", L["github"] + "/blob/main/submission/EVIDENCE.md"),
       ("FiTarget", "Mutation testing", "109/109 planted bugs caught, +95/95 in variants. Failure cases 13/13.", "submission/evidence", L["github"] + "/tree/main/submission/evidence"),
       ("FiTerminal", "Runnable source + setup", "taskfactory/ pipeline. ./judge.sh run rebuilds and grades with only Docker.", "GitHub repo", L["github"]),
       ("FiBookOpen", "Technical explanation", "Design, assumptions, reused parts, models and tools, variation strategy.", "Technical report", L["technical"]),
       ("FiVideo", "Walkthrough demo", "A solution video and a prototype demonstration, both on Google Drive.", "Watch the video", L["solution"]),
       ("FiGlobe", "Live prototype", "Light demo on Render (23 apps); the full OS (61 apps) on our server.", "Open the demo", L["render"])]
for i, (ic, t, d, lt, u) in enumerate(req):
    x = 0.25 + (i % 3) * 2.27; y = 1.08 + (i // 3) * 1.45
    card(s, x, y, 2.18, 1.37, accent=GREEN if i % 2 == 0 else BLUE, name="req " + t)
    icon(s, ic, x + 0.12, y + 0.1, d=0.32)
    rect(s, x + 1.82, y + 0.1, 0.28, 0.28, fill=SOFTG, line=None, radius=0.14, name="done")
    s.shapes.add_picture(ICON("FiCheck", "green"), Inches(x + 1.87), Inches(y + 0.15), Inches(0.18), Inches(0.18))
    text(s, x + 0.5, y + 0.08, 1.3, 0.36, t, size=8, bold=True, color=BLUE, anchor="m", lsp=0.95)
    text(s, x + 0.14, y + 0.5, 1.98, 0.5, d, size=6.8, lsp=1.03)
    rect(s, x + 0.14, y + 1.04, 1.96, 0.24, fill=SOFTB, line=None, radius=0.05, name="link chip")
    s.shapes.add_picture(ICON("FiLink", "blue"), Inches(x + 0.19), Inches(y + 1.08), Inches(0.15), Inches(0.15))
    text(s, x + 0.4, y + 1.04, 1.68, 0.24, lt, size=6.8, bold=True, color=BLUE, anchor="m", link=u)
rect(s, 7.1, 1.08, 2.65, 4.3, fill=CARD, line=LINE, radius=0.06, name="qr panel")
grad(rect(s, 7.1, 1.08, 2.65, 0.26, line=None, radius=0.06, name="qr head"), 0)
text(s, 7.1, 1.08, 2.65, 0.26, "SCAN OR CLICK", size=8, bold=True, color=WHITE, align="c", anchor="m")
qrs = [("prototype", "Prototype", L["render"]), ("github", "GitHub", L["github"]), ("solution", "Solution video", L["solution"]),
       ("demo", "Prototype demo", L["demo"]), ("report", "Project report", L["report"]), ("technical", "Technical report", L["technical"])]
for i, (q, t, u) in enumerate(qrs):
    x = 7.27 + (i % 2) * 1.2; y = 1.42 + (i // 2) * 1.32
    picture(s, QR(q), x, y, w=1.05, h=1.05, link=u)
    text(s, x - 0.1, y + 1.06, 1.25, 0.2, t, size=7, bold=True, color=BLUE, align="c", link=u)
notes(s, "Every link and every QR code is clickable. Links: " + "; ".join(f"{k}: {v}" for k, v in LINKS.items()))

# 11 ── thank you: the template slide is kept as it is.

prs.save(str(OUT))
print("wrote", OUT)

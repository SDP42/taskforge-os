"""Tiny markdown → PDF renderer (headings, bullets, numbered lists, tables, bold/italic) via reportlab."""
from __future__ import annotations

import io
import re

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

_ss = getSampleStyleSheet()
H1 = ParagraphStyle("h1", parent=_ss["Heading1"], fontSize=18, textColor=colors.HexColor("#3730a3"))
H2 = ParagraphStyle("h2", parent=_ss["Heading2"], fontSize=13, textColor=colors.HexColor("#4f46e5"))
B = ParagraphStyle("b", parent=_ss["BodyText"], fontSize=10, leading=14)


def _inline(t: str) -> str:
    t = t.replace("&", "&amp;").replace("<", "&lt;").replace("₹", "Rs ")
    t = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", t)
    t = re.sub(r"(?<![\w`])_([^_`]+?)_(?![\w`])", r"<i>\1</i>", t)   # not inside snake_case names
    return re.sub(r"`(.+?)`", r"<font face='Courier'>\1</font>", t)


def markdown_pdf(md: str) -> bytes:
    story, table = [], []
    for line in md.splitlines() + [""]:
        if line.startswith("|"):
            if not set(line.replace("|", "").strip()) <= set("-: "):
                table.append([Paragraph(_inline(c.strip()), B) for c in line.strip("|").split("|")])
            continue
        if table:
            t = Table(table, repeatRows=1)
            t.setStyle(TableStyle([("GRID", (0, 0), (-1, -1), .3, colors.HexColor("#cbd0e6")),
                                   ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#eef0fb"))]))
            story += [t, Spacer(1, 6)]
            table = []
        if line.startswith("# "):
            story.append(Paragraph(_inline(line[2:]), H1))
        elif line.startswith("## "):
            story.append(Paragraph(_inline(line[3:]), H2))
        elif line.startswith("- "):
            story.append(Paragraph("• " + _inline(line[2:]), B))
        elif re.match(r"^\d+\. ", line):
            story.append(Paragraph(_inline(line), B))
        elif line.strip():
            story.append(Paragraph(_inline(line), B))
        else:
            story.append(Spacer(1, 4))
    buf = io.BytesIO()
    SimpleDocTemplate(buf, pagesize=A4, leftMargin=16 * mm, rightMargin=16 * mm, title="TaskForge mission report").build(story)
    return buf.getvalue()

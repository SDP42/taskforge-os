"""Offline accessibility checks for HTML snippets (a Python subset of common axe-core rules, stdlib only).

Rules: image-alt · label · button-name · link-name · color-contrast (inline styles, WCAG AA 4.5:1) · tabindex (>0) ·
click-role (non-interactive element with onclick needs role="button" and tabindex="0").
"""
from __future__ import annotations

import re
from html.parser import HTMLParser

VOID = {"img", "input", "br", "hr", "meta", "link"}


class _Node:
    def __init__(self, tag: str, attrs: dict, parent: "_Node | None", idx: int):
        self.tag, self.attrs, self.parent, self.idx, self.children, self.text = tag, attrs, parent, idx, [], ""


class _Tree(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = _Node("#root", {}, None, -1)
        self.cur, self.nodes = self.root, []

    def handle_starttag(self, tag, attrs):
        n = _Node(tag, {k: (v if v is not None else "") for k, v in attrs}, self.cur, len(self.nodes))
        self.nodes.append(n)
        self.cur.children.append(n)
        if tag not in VOID:
            self.cur = n

    def handle_endtag(self, tag):
        n = self.cur
        while n is not self.root and n.tag != tag:
            n = n.parent
        if n is not self.root:
            self.cur = n.parent

    def handle_data(self, data):
        n = self.cur
        while n is not None:
            n.text += data
            n = n.parent


def _style(n: _Node) -> dict:
    return {k.strip(): v.strip() for k, v in (p.split(":", 1) for p in n.attrs.get("style", "").split(";") if ":" in p)}


def _inherited(n: _Node, prop: str) -> str | None:
    while n is not None:
        v = _style(n).get(prop)
        if v:
            return v
        n = n.parent
    return None


def _lum(hexc: str) -> float:
    h = hexc.lstrip("#")
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    rgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb]
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2]


def contrast(fg: str, bg: str) -> float:
    a, b = sorted((_lum(fg), _lum(bg)), reverse=True)
    return round((a + 0.05) / (b + 0.05), 2)


def check(html: str) -> list[dict]:
    t = _Tree()
    t.feed(html)
    labelled = {n.attrs.get("for") for n in t.nodes if n.tag == "label" and n.attrs.get("for")}
    out = []

    def v(rule, n, msg):
        out.append({"rule": rule, "element": n.idx, "tag": n.tag, "message": msg})
    for n in t.nodes:
        a = n.attrs
        name = (n.text.strip() or a.get("aria-label", "").strip() or a.get("title", "").strip())
        if n.tag == "img" and "alt" not in a:
            v("image-alt", n, "image has no alt text")
        if n.tag in ("input", "select", "textarea") and a.get("type") not in ("hidden", "submit", "button"):
            if not (a.get("id") in labelled or a.get("aria-label") or a.get("aria-labelledby")):
                v("label", n, f"form field `{a.get('name', a.get('id', n.tag))}` has no label")
        if n.tag == "button" and not name:
            v("button-name", n, "button has no accessible name")
        if n.tag == "a" and ("href" not in a or not name):
            v("link-name", n, "link has no href or no accessible name")
        if re.fullmatch(r"\d+", a.get("tabindex", "")) and int(a["tabindex"]) > 0:
            v("tabindex", n, f"tabindex={a['tabindex']} breaks the natural focus order")
        if "onclick" in a and n.tag not in ("button", "a", "input") and not (a.get("role") == "button" and a.get("tabindex") == "0"):
            v("click-role", n, f"clickable <{n.tag}> is not reachable by keyboard or screen reader")
        if n.text.strip() and "color" in _style(n):
            fg, bg = _style(n)["color"], _inherited(n, "background-color") or "#ffffff"
            if fg.startswith("#") and bg.startswith("#"):
                r = contrast(fg, bg)
                if r < 4.5:
                    v("color-contrast", n, f"text contrast {r}:1 is below 4.5:1 ({fg} on {bg})")
    return out


def annotate(html: str) -> str:
    """Return the HTML with data-a11y="rule" on every violating element (for the visual lens)."""
    bad = {}
    for x in check(html):
        bad.setdefault(x["element"], x["rule"])
    counter = {"i": -1}

    def tag(m):
        counter["i"] += 1
        r = bad.get(counter["i"])
        return m.group(0) if r is None else m.group(0)[:-1].rstrip("/") + f' data-a11y="{r}"' + (" />" if m.group(0).endswith("/>") else ">")
    return re.sub(r"<(?!/|!)[a-zA-Z][^>]*>", tag, html)


def accessible_tree(html: str) -> list[str]:
    """What a screen reader would announce, in document order (simplified)."""
    t = _Tree()
    t.feed(html)
    out = []
    labels = {n.attrs.get("for"): n.text.strip() for n in t.nodes if n.tag == "label"}
    for n in t.nodes:
        a = n.attrs
        if n.tag == "img":
            out.append(f"image: {a['alt']}" if "alt" in a else "image (unlabelled!)")
        elif n.tag in ("input", "select", "textarea") and a.get("type") != "hidden":
            kind = "dropdown" if n.tag == "select" else "text area" if n.tag == "textarea" else f"{a.get('type', 'text')} field"
            out.append(f"{kind}: {labels.get(a.get('id')) or a.get('aria-label') or '(no label!)'}")
        elif n.tag == "button":
            out.append(f"button: {n.text.strip() or a.get('aria-label') or '(no name!)'}")
        elif n.tag == "a":
            out.append(f"link: {n.text.strip() or a.get('aria-label') or '(no name!)'}")
        elif n.tag in ("h1", "h2", "h3"):
            out.append(f"heading: {n.text.strip()}")
        elif "onclick" in a and a.get("role") != "button":
            out.append("(clickable element invisible to the screen reader)")
    return out

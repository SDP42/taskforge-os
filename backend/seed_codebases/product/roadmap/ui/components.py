"""Server-rendered UI components for the product roadmap portal."""
from __future__ import annotations

from html import escape


def signup_form() -> str:
    return (
        '<form action="/subscribe" method="post">'
        '<h2>Get roadmap updates</h2>'
        '<label for="email">Work email</label>'
        '<input id="email" name="email" type="email" required>'
        '<label for="team">Team</label>'
        '<select id="team" name="team"><option>Product</option><option>Engineering</option></select>'
        '<button type="submit">Subscribe</button>'
        '</form>'
    )


def promo_banner(title: str, note: str) -> str:
    return (
        '<section style="background-color: #ffffff">'
        f'<h2 style="color: #1a1f36">{escape(title)}</h2>'
        f'<p style="color: #4a5568">{escape(note)}</p>'
        '<img src="/static/launch.png" alt="Q4 launch timeline">'
        '</section>'
    )


def nav_bar(items: list[str]) -> str:
    links = "".join(f'<a href="/roadmap/{escape(i.lower())}">{escape(i)}</a>' for i in items)
    return f'<nav aria-label="Roadmap">{links}<button type="button" aria-label="Open search"><span class="icon-search" aria-hidden="true"></span></button></nav>'


def feature_card(name: str, votes: int) -> str:
    return (
        f'<article><h3>{escape(name)}</h3>'
        f'<div role="button" tabindex="0" onclick="vote()">Upvote ({votes})</div></article>'
    )

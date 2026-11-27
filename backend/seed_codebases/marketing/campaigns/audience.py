"""Audience segmentation and link tooling."""
from __future__ import annotations

from urllib.parse import urlencode


def segment(age: int, sessions_last_30d: int) -> str:
    """Bucket a user: 'champion' (>= 20 sessions), 'active' (>= 5), 'dormant' (0), else 'casual'.
    Users under 18 are always 'restricted'."""
    if age < 18:
        return "restricted"
    if sessions_last_30d >= 20:
        return "champion"
    if sessions_last_30d >= 5:
        return "active"
    if sessions_last_30d == 0:
        return "dormant"
    return "casual"


def build_utm_url(base: str, source: str, medium: str, campaign: str) -> str:
    """Append lowercase utm_source/utm_medium/utm_campaign; spaces in campaign become '-'."""
    params = {
        "utm_source": source.lower(),
        "utm_medium": medium.lower(),
        "utm_campaign": campaign.lower().replace(" ", "-"),
    }
    separator = "&" if "?" in base else "?"
    return base + separator + urlencode(params)


def top_channels(revenue_by_channel: dict[str, float], n: int = 3) -> list[str]:
    """Names of the n highest-revenue channels, highest first; ties broken alphabetically."""
    ranked = sorted(revenue_by_channel.items(), key=lambda kv: (-kv[1], kv[0]))
    return [name for name, _ in ranked[:n]]

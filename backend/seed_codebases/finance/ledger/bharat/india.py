"""₹ formatting (lakh/crore grouping), IST display, GSTIN format checks and Indic name normalisation."""
from __future__ import annotations

import re
import unicodedata
from datetime import datetime, timedelta, timezone

IST = timezone(timedelta(hours=5, minutes=30), "IST")
GSTIN = re.compile(r"(0[1-9]|[1-2][0-9]|3[0-8])[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]")


def format_inr(amount: float) -> str:
    """Indian grouping: last three digits, then pairs — ₹12,34,567.89; negatives as -₹1,500.00."""
    sign = "-" if amount < 0 else ""
    whole, frac = f"{abs(amount):.2f}".split(".")
    head, tail = whole[:-3], whole[-3:]
    groups = []
    while len(head) > 2:
        groups.insert(0, head[-2:])
        head = head[:-2]
    if head:
        groups.insert(0, head)
    return f"{sign}₹{','.join(groups + [tail])}.{frac}"


def to_ist(ts_utc: str) -> str:
    """'2026-11-27T19:00:00Z' → '28 Nov 2026, 12:30 AM IST' (India has no daylight saving)."""
    dt = datetime.fromisoformat(ts_utc.replace("Z", "+00:00")).astimezone(IST)
    return dt.strftime("%d %b %Y, %I:%M %p IST")


def valid_gstin(gstin: str) -> bool:
    """Format check only (state code 01–38, PAN-like body, entity code, the fixed 'Z', check character)."""
    return bool(GSTIN.fullmatch(gstin.strip().upper()))


def dedupe_names(names: list[str]) -> list[str]:
    """Unicode-normalise (NFC) and drop duplicates, keeping first occurrence order."""
    seen, out = set(), []
    for n in names:
        k = unicodedata.normalize("NFC", n.strip())
        if k not in seen:
            seen.add(k)
            out.append(k)
    return out

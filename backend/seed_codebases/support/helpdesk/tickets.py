"""Ticket triage and SLAs."""
from __future__ import annotations

from datetime import datetime, timedelta

SLA_HOURS = {"urgent": 4, "high": 8, "normal": 24, "low": 72}


def priority(customer_tier: str, keywords: list[str]) -> str:
    """'urgent' if 'outage' or 'security' appears; 'high' for enterprise customers or 'refund';
    'low' if only 'question'/'feedback' keywords; otherwise 'normal'."""
    words = {k.lower() for k in keywords}
    if words & {"outage", "security"}:
        return "urgent"
    if customer_tier == "enterprise" or "refund" in words:
        return "high"
    if words and words <= {"question", "feedback"}:
        return "low"
    return "normal"


def sla_deadline(opened: datetime, level: str) -> datetime:
    """Opened time + SLA hours for the priority level."""
    return opened + timedelta(hours=SLA_HOURS[level])


def is_breached(opened: datetime, level: str, now: datetime, resolved: datetime | None = None) -> bool:
    """True when the ticket was (or still is) unresolved past its deadline."""
    end = resolved if resolved is not None else now
    return end > sla_deadline(opened, level)


def route(subject: str) -> str:
    """Route by first matching keyword: billing → 'finance', password/login → 'it', ship/delivery → 'operations',
    else 'general'."""
    text = subject.lower()
    if "billing" in text or "invoice" in text:
        return "finance"
    if "password" in text or "login" in text:
        return "it"
    if "ship" in text or "delivery" in text:
        return "operations"
    return "general"

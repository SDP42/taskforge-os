"""Password policy and access hygiene."""
from __future__ import annotations

from datetime import date


def password_issues(password: str, min_length: int = 12) -> list[str]:
    """Return policy violations in order: 'length', 'upper', 'lower', 'digit', 'symbol'."""
    issues = []
    if len(password) < min_length:
        issues.append("length")
    if not any(c.isupper() for c in password):
        issues.append("upper")
    if not any(c.islower() for c in password):
        issues.append("lower")
    if not any(c.isdigit() for c in password):
        issues.append("digit")
    if all(c.isalnum() for c in password):
        issues.append("symbol")
    return issues


def stale_accounts(last_login: dict[str, date], today: date, max_idle_days: int = 90) -> list[str]:
    """Users idle for more than max_idle_days, sorted."""
    return sorted(u for u, d in last_login.items() if (today - d).days > max_idle_days)


def failed_login_lockout(attempts: list[bool], limit: int = 5) -> bool:
    """True when the most recent `limit` attempts all failed (False = failed attempt)."""
    if len(attempts) < limit:
        return False
    return not any(attempts[-limit:])


def mask_secret(secret: str, visible: int = 4) -> str:
    """Mask all but the last `visible` characters with '*'; short secrets are fully masked."""
    if len(secret) <= visible:
        return "*" * len(secret)
    return "*" * (len(secret) - visible) + secret[-visible:]

from datetime import datetime

from helpdesk.tickets import is_breached, priority, route, sla_deadline


def test_priority():
    assert priority("smb", ["Outage"]) == "urgent"
    assert priority("enterprise", ["security", "question"]) == "urgent"
    assert priority("enterprise", ["question"]) == "high"
    assert priority("smb", ["refund"]) == "high"
    assert priority("smb", ["question", "feedback"]) == "low"
    assert priority("smb", ["question", "bug"]) == "normal"
    assert priority("smb", []) == "normal"


def test_sla_deadline():
    opened = datetime(2026, 11, 27, 9, 0)
    assert sla_deadline(opened, "urgent") == datetime(2026, 11, 27, 13, 0)
    assert sla_deadline(opened, "low") == datetime(2026, 11, 30, 9, 0)


def test_is_breached():
    opened = datetime(2026, 11, 27, 9, 0)
    assert not is_breached(opened, "urgent", datetime(2026, 11, 27, 13, 0))
    assert is_breached(opened, "urgent", datetime(2026, 11, 27, 13, 1))
    assert not is_breached(opened, "urgent", datetime(2026, 11, 28), resolved=datetime(2026, 11, 27, 12, 0))
    assert is_breached(opened, "high", datetime(2026, 11, 27, 10), resolved=datetime(2026, 11, 27, 18, 30))


def test_route():
    assert route("Billing question") == "finance"
    assert route("Invoice copy") == "finance"
    assert route("Cannot LOGIN") == "it"
    assert route("Reset password") == "it"
    assert route("Where is my delivery") == "operations"
    assert route("Hello") == "general"

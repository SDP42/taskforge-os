"""Weekly KPI digest lines for the leadership email."""
from __future__ import annotations


def kpi_line(name: str, value: float, unit: str = "") -> str:
    """One KPI, two decimals, optional unit."""
    return f"{name}: {value:.2f}{unit}"


def weekly_digest(rows: list[dict]) -> list[str]:
    """One aligned line per metric: name, this week, direction arrow, absolute change."""
    lines = []
    for row in rows:
        change = row["this_week"] - row["last_week"]
        arrow = "▲" if change > 0 else "▼" if change < 0 else "■"
        lines.append(f"{row['metric']:<12} {row['this_week']:>8.1f} {arrow} {abs(change):.1f}")
    return lines


def top_movers(rows: list[dict], n: int = 3) -> list[str]:
    """The n metrics with the largest relative change, as `name (+12%)`."""
    scored = []
    for row in rows:
        base = row["last_week"] or 1
        scored.append(((row["this_week"] - row["last_week"]) / base, row["metric"]))
    scored.sort(key=lambda s: (-abs(s[0]), s[1]))
    return [f"{name} ({pct * 100:+.0f}%)" for pct, name in scored[:n]]

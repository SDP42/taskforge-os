"""Release engineering helpers."""
from __future__ import annotations


def parse_semver(version: str) -> tuple[int, int, int]:
    """'v1.2.3' or '1.2.3' -> (1, 2, 3); anything else raises ValueError."""
    parts = version.lstrip("v").split(".")
    if len(parts) != 3 or not all(p.isdigit() for p in parts):
        raise ValueError(f"bad version {version!r}")
    return int(parts[0]), int(parts[1]), int(parts[2])


def bump(version: str, change: str) -> str:
    """Bump 'major' | 'minor' | 'patch' following SemVer reset rules."""
    major, minor, patch = parse_semver(version)
    if change == "major":
        return f"{major + 1}.0.0"
    if change == "minor":
        return f"{major}.{minor + 1}.0"
    if change == "patch":
        return f"{major}.{minor}.{patch + 1}"
    raise ValueError(change)


def error_budget_remaining(slo_percent: float, total: int, failed: int) -> float:
    """Remaining error budget as % of the allowed failures (1 decimal); negative when overspent."""
    allowed = total * (100 - slo_percent) / 100
    if allowed == 0:
        return 0.0
    return round((allowed - failed) / allowed * 100, 1)


def can_deploy(hour: int, weekday: int, budget_remaining: float) -> bool:
    """Deploys allowed Mon-Thu (0-3) between 9 and 16 inclusive, and only with budget_remaining > 0."""
    return 0 <= weekday <= 3 and 9 <= hour <= 16 and budget_remaining > 0

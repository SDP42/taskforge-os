"""Prioritisation and rollouts."""
from __future__ import annotations

import hashlib


def rice(reach: int, impact: float, confidence_pct: float, effort: float) -> float:
    """RICE = reach * impact * confidence / effort (1 decimal). Effort must be positive."""
    if effort <= 0:
        raise ValueError("effort must be positive")
    return round(reach * impact * confidence_pct / 100 / effort, 1)


def rank_features(scores: dict[str, float], top: int = 3) -> list[str]:
    """Top feature names by score desc, ties alphabetical."""
    return [k for k, _ in sorted(scores.items(), key=lambda kv: (-kv[1], kv[0]))[:top]]


def in_rollout(user_id: str, flag: str, percent: int) -> bool:
    """Deterministic bucketing: sha256(flag:user) mod 100 < percent."""
    if not 0 <= percent <= 100:
        raise ValueError("percent must be 0..100")
    bucket = int(hashlib.sha256(f"{flag}:{user_id}".encode()).hexdigest(), 16) % 100
    return bucket < percent


def adoption_rate(active_users: int, eligible_users: int) -> float:
    """Active / eligible as a percentage (1 decimal); 0.0 when nobody is eligible."""
    if eligible_users == 0:
        return 0.0
    return round(active_users / eligible_users * 100, 1)

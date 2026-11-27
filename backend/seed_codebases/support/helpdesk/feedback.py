"""Customer satisfaction metrics."""
from __future__ import annotations


def nps(scores: list[int]) -> int:
    """Net Promoter Score: % promoters (9-10) minus % detractors (0-6), rounded to an int."""
    if not scores:
        return 0
    promoters = sum(1 for s in scores if s >= 9)
    detractors = sum(1 for s in scores if s <= 6)
    return round((promoters - detractors) / len(scores) * 100)


def csat(ratings: list[int]) -> float:
    """Share of 4-5 star ratings as a percentage (1 decimal)."""
    if not ratings:
        return 0.0
    return round(sum(1 for r in ratings if r >= 4) / len(ratings) * 100, 1)


def dedupe_subjects(subjects: list[str]) -> list[str]:
    """Remove duplicates ignoring case and surrounding whitespace, keeping first occurrence order."""
    seen: set[str] = set()
    unique = []
    for subject in subjects:
        key = subject.strip().lower()
        if key not in seen:
            seen.add(key)
            unique.append(subject.strip())
    return unique

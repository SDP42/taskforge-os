"""External signals: weather (Open-Meteo, free/no key), news (GDELT free; NewsAPI optional key).

All calls are cached and fail soft to synthetic fallbacks so the system runs offline.
Only the configured company coordinates / generic business keywords are sent — never user data.
"""
from __future__ import annotations

import time
from typing import Any

import httpx

from app.config import COMPANY_CITY, COMPANY_LAT, COMPANY_LON, NEWSAPI_KEY, OFFLINE

_CACHE: dict[str, tuple[float, Any]] = {}
TTL = 900

POSITIVE = {"growth", "surge", "record", "boost", "rally", "gain", "strong", "rise", "beat", "expansion", "festive"}
NEGATIVE = {"slump", "fall", "drop", "crisis", "layoff", "strike", "flood", "storm", "outage", "inflation", "decline",
            "recession", "loss", "warning", "cut"}


def _cached(key: str, fn):
    now = time.time()
    if key in _CACHE and now - _CACHE[key][0] < TTL:
        return _CACHE[key][1]
    value = fn()
    _CACHE[key] = (now, value)
    return value


def headline_sentiment(text: str) -> float:
    """Lexicon sentiment in [-1, 1] (swap for a pre-trained transformer, e.g. FinBERT, when available)."""
    words = {w.strip(".,:;!?'\"()").lower() for w in text.split()}
    pos, neg = len(words & POSITIVE), len(words & NEGATIVE)
    return 0.0 if pos == neg else round((pos - neg) / (pos + neg), 3)


def weather() -> dict:
    def fetch():
        if OFFLINE:
            raise RuntimeError("offline")
        r = httpx.get("https://api.open-meteo.com/v1/forecast", timeout=8, params={
            "latitude": COMPANY_LAT, "longitude": COMPANY_LON, "timezone": "auto", "forecast_days": 3,
            "current": "temperature_2m,precipitation,wind_speed_10m,weather_code",
            "hourly": "temperature_2m,precipitation_probability,precipitation"})
        r.raise_for_status()
        j = r.json()
        return {"source": "open-meteo", "city": COMPANY_CITY, "current": j.get("current", {}),
                "hourly": {k: j["hourly"][k][:48] for k in ("time", "temperature_2m", "precipitation_probability", "precipitation")}}
    try:
        return _cached("weather", fetch)
    except Exception as exc:  # noqa: BLE001
        return {"source": "synthetic-fallback", "city": COMPANY_CITY, "error": str(exc)[:120],
                "current": {"temperature_2m": 28.4, "precipitation": 0.0, "wind_speed_10m": 11.0, "weather_code": 1},
                "hourly": {"time": [], "temperature_2m": [], "precipitation_probability": [], "precipitation": []}}


def news(query: str = "retail OR ecommerce OR supply chain OR economy") -> dict:
    def fetch():
        if OFFLINE:
            raise RuntimeError("offline")
        if NEWSAPI_KEY:
            r = httpx.get("https://newsapi.org/v2/everything", timeout=8, params={
                "q": query, "pageSize": 15, "sortBy": "publishedAt", "language": "en"}, headers={"X-Api-Key": NEWSAPI_KEY})
            r.raise_for_status()
            arts = [{"title": a["title"], "url": a["url"], "source": a["source"]["name"], "at": a["publishedAt"]}
                    for a in r.json().get("articles", [])]
            src = "newsapi"
        else:
            r = httpx.get("https://api.gdeltproject.org/api/v2/doc/doc", timeout=10, params={
                "query": f"({query}) sourcelang:english", "mode": "artlist", "maxrecords": 15, "format": "json",
                "timespan": "24h", "sort": "datedesc"})
            r.raise_for_status()
            arts = [{"title": a["title"], "url": a["url"], "source": a.get("domain", ""), "at": a.get("seendate", "")}
                    for a in r.json().get("articles", [])]
            src = "gdelt"
        for a in arts:
            a["sentiment"] = headline_sentiment(a["title"])
        avg = round(sum(a["sentiment"] for a in arts) / len(arts), 3) if arts else 0.0
        return {"source": src, "articles": arts, "sentiment": avg}
    try:
        return _cached(f"news:{query}", fetch)
    except Exception as exc:  # noqa: BLE001
        fallback = [
            "Festive season demand surge lifts online retail orders",
            "Monsoon storm warning issued for coastal logistics corridors",
            "Cloud provider outage disrupts payment gateways for two hours",
            "Inflation cools as fuel prices drop for third month",
        ]
        arts = [{"title": t, "url": "", "source": "synthetic", "at": "", "sentiment": headline_sentiment(t)} for t in fallback]
        return {"source": "synthetic-fallback", "error": str(exc)[:120], "articles": arts,
                "sentiment": round(sum(a["sentiment"] for a in arts) / len(arts), 3)}


def snapshot() -> dict:
    w, n = weather(), news()
    rain_prob = max(w["hourly"].get("precipitation_probability") or [0])
    return {"weather": w, "news": n, "derived": {"rain_risk_48h": rain_prob, "news_sentiment": n["sentiment"]}}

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
    """Sentiment in [-1, 1]: pre-trained VADER when available, else a small business lexicon."""
    from app.ml.models import sentiment
    pre = sentiment(text)
    if pre is not None:
        return pre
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


# ---------------------------------------------------------------- more free, keyless data sources
UA = {"User-Agent": "taskforge-os/0.1 (open-source research project)"}


def fx_rates() -> dict:
    """ECB reference rates via Frankfurter (free, no key). Used by Finance (convert, invoices)."""
    def fetch():
        if OFFLINE:
            raise RuntimeError("offline")
        r = httpx.get("https://api.frankfurter.app/latest", params={"from": "INR", "to": "USD,EUR,GBP,AED,SGD"},
                      timeout=8, follow_redirects=True, headers=UA)
        r.raise_for_status()
        j = r.json()
        return {"source": "frankfurter (ECB)", "date": j.get("date"), "base": "INR", "rates": j.get("rates", {})}
    try:
        return _cached("fx", fetch)
    except Exception as exc:  # noqa: BLE001
        return {"source": "synthetic-fallback", "error": str(exc)[:120], "base": "INR",
                "rates": {"USD": 0.0118, "EUR": 0.0109, "GBP": 0.0093, "AED": 0.0434, "SGD": 0.0154}}


def air_quality() -> dict:
    """Open-Meteo air-quality API (free, no key). Feeds Facilities/HR (wellbeing, WFH advisories)."""
    def fetch():
        if OFFLINE:
            raise RuntimeError("offline")
        r = httpx.get("https://air-quality-api.open-meteo.com/v1/air-quality", timeout=8, headers=UA,
                      params={"latitude": COMPANY_LAT, "longitude": COMPANY_LON, "current": "pm2_5,pm10,us_aqi"})
        r.raise_for_status()
        return {"source": "open-meteo-aq", "city": COMPANY_CITY, "current": r.json().get("current", {})}
    try:
        return _cached("aq", fetch)
    except Exception as exc:  # noqa: BLE001
        return {"source": "synthetic-fallback", "error": str(exc)[:120], "city": COMPANY_CITY,
                "current": {"pm2_5": 38.0, "pm10": 71.0, "us_aqi": 104}}


def demand_trend(article: str = "Black_Friday_(shopping)", days: int = 21) -> dict:
    """Wikipedia pageviews (Wikimedia REST, free) as a public-interest proxy for upcoming demand moments."""
    from datetime import date, timedelta
    def fetch():
        if OFFLINE:
            raise RuntimeError("offline")
        end = date.today() - timedelta(days=1)
        start = end - timedelta(days=days)
        url = (f"https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/"
               f"{article}/daily/{start:%Y%m%d}/{end:%Y%m%d}")
        r = httpx.get(url, timeout=8, headers=UA)
        r.raise_for_status()
        views = [i["views"] for i in r.json().get("items", [])]
        growth = round((sum(views[-3:]) / 3) / (sum(views[:3]) / 3 or 1) * 100 - 100, 1) if len(views) >= 6 else 0.0
        return {"source": "wikimedia-pageviews", "article": article, "views": views, "growth_%": growth}
    try:
        return _cached(f"trend:{article}", fetch)
    except Exception as exc:  # noqa: BLE001
        return {"source": "synthetic-fallback", "error": str(exc)[:120], "article": article, "views": [], "growth_%": 0.0}


def global_holidays(year: int, countries: tuple[str, ...] = ("US", "GB", "AE", "SG")) -> dict:
    """Public holidays in export markets via Nager.Date (free, no key)."""
    def fetch():
        if OFFLINE:
            raise RuntimeError("offline")
        out = []
        for cc in countries:
            r = httpx.get(f"https://date.nager.at/api/v3/PublicHolidays/{year}/{cc}", timeout=8, headers=UA)
            if r.status_code == 200 and r.text.strip():
                out += [{"country": cc, "date": h["date"], "name": h["localName"]} for h in r.json()]
        return {"source": "nager.date", "holidays": sorted(out, key=lambda h: h["date"])}
    try:
        return _cached(f"hol:{year}", fetch)
    except Exception as exc:  # noqa: BLE001
        return {"source": "unavailable", "error": str(exc)[:120], "holidays": []}


def full_snapshot() -> dict:
    snap = snapshot()
    snap.update(fx=fx_rates(), air=air_quality(), trend=demand_trend())
    return snap

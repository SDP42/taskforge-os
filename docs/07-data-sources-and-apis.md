# 07 · Data sources & APIs

| Source | Endpoint | Key? | Licence / terms | Used by |
|---|---|---|---|---|
| Open-Meteo forecast | api.open-meteo.com/v1/forecast | no | CC BY 4.0, non-commercial free tier | JARVIS drivers (rain, temperature), monsoon missions |
| Open-Meteo air quality | air-quality-api.open-meteo.com | no | CC BY 4.0 | AQI-triggered health mission |
| GDELT DOC 2.0 | api.gdeltproject.org/api/v2/doc/doc | no | free, attribution | news headlines → VADER sentiment |
| NewsAPI.org | newsapi.org/v2/everything | yes (free dev) | dev key non-commercial; paid for production | richer news (optional) |
| Frankfurter | api.frankfurter.app/latest | no | open source, ECB reference rates | Finance FX |
| Wikimedia pageviews | wikimedia.org/api/rest_v1/metrics/pageviews | no | CC0 data; set a descriptive User-Agent | public-interest demand proxy |
| Nager.Date | date.nager.at/api/v3/PublicHolidays | no | MIT | export-market holidays (no India coverage) |
| Anthropic Messages API | api.anthropic.com/v1/messages | yes | paid | LLM solver in the Arena |
| Synthetic telemetry | `app/intel/synthetic.py` | — | ours | 29 KPIs with labelled incidents |

Candidates for later: data.gov.in (free key: CPI, GST statistics), OpenWeather (key), Alpha Vantage (key: market
indices), Google Trends (no official API), RBI DBIE (FX/rates downloads), CricAPI (key: live match schedules).

All calls are cached for 15 minutes and fail soft to synthetic values. Only company coordinates and generic business
keywords are sent; no personal data leaves the system.

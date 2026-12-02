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

## Libraries added in "Beyond the Factory" (all free, OSI-licensed)

| Library | Version | Licence | Used by |
|---|---|---|---|
| cryptography (pyca) | 44.0.0 | Apache-2.0 OR BSD-3-Clause | N25 Skill Passport — Ed25519 signing and verification |
| qrcode | 8.0 | BSD-3-Clause | N25 Skill Passport — SVG QR code linking to the credential |
| coverage.py | 7.6.9 | Apache-2.0 | N05 Requirement Web — per-test line coverage inside the sandbox |
| Ollama (optional, already installed) | system | MIT | local model runtime for N07/N12 — used only through `app/llm.py` |
| qwen2.5-coder:1.5b weights (optional, pulled) | — | Apache-2.0 | default local model; Llama/Gemma weights are refused as non-OSI |
| PyPI JSON API / npm registry (optional, opt-in) | — | public API | N08 — only package names are sent, never code |
| PyYAML (already installed) | 6.0 | MIT | N16 Pipeline Surgeon — offline workflow/compose checks |
| sqlite3 / html.parser / unicodedata (stdlib) | — | PSF | N18 SQL variant, N19 a11y checker, N20 Indic normalisation |
| git (CLI, already present) | system | GPL-2.0 (invoked as a separate process, not linked) | N26 Code Tectonics — `git log --numstat` |
| Web Speech API (browser built-in) | — | browser feature | N30 Podcast voices — offline-capable, no audio files |
| socket / ipaddress / re (stdlib) + `cryptography` (already installed) | — | PSF / Apache-2.0 or BSD | N31 Private Vault guard, scrubber and signed exports |
| zustand (frontend) | 4.5.5 | MIT | Phase 0: shared SSE store and Quality Governor state (selector subscriptions) |
| @tanstack/react-query (frontend) | 5.59.0 | MIT | Phase 0: one deduped, visibility-gated cache for request/response endpoints |
| playwright-core (dev tool, not bundled; already in `.work/video`) | 1.x | Apache-2.0 | `frontend/scripts/perf.mjs` performance probe |
| vitest (frontend dev) | 2.1.9 | MIT | registry coverage + token contrast tests (`npx vitest run`) |
| @fontsource/instrument-serif, geist-sans, geist-mono, jetbrains-mono, space-grotesk, chakra-petch, ibm-plex-sans | 5.3.0 | OFL-1.1 (fonts) / MIT (packaging) | self-hosted fonts — Foundry type + the Holo-era faces, no Google Fonts request |

No new frontend packages: shaders are raw WebGL2, the scales/strata/passport visuals are SVG + framer-motion (MIT, already a dependency).

## Tools added for Track 1 (Coding Task Factory), all free and OSI-licensed

| Tool | Version | Licence | Used for |
|---|---|---|---|
| Harbor | 0.25.0 | Apache-2.0 | task format, `harbor lint`, `harbor run -a nop/oracle` validation |
| Colima | 0.10.3 | MIT | local Docker runtime (Linux VM) on macOS |
| Docker CLI / docker-compose / docker-buildx | 29.10.1 / 5.8.1 / 0.39.1 | Apache-2.0 | client and plugins Harbor drives |
| uv | system | MIT OR Apache-2.0 | pipeline virtualenvs, Harbor install |
| pallets/click | 8.5.1 | BSD-3-Clause | starter repository the tasks are generated from |
| pytest | 9.0.2 (pinned by click's `uv.lock`) | MIT | click's test runner, used by the verifier |
| python:3.12-slim + git + less (Debian packages) | — | PSF / GPL-2.0 / GPL-3.0 (run as separate programs in the task image) | task environment; `less` is needed by click's own pager tests |

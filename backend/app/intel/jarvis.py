"""JARVIS — the autonomous operator.

Loop:  observe (live KPIs + weather + news) → detect → forecast → prescribe → act (auto) / queue (HITL) → narrate
Command interface: free-text → intent (TF-IDF nearest-example classifier; optional LLM) → action.
"""
from __future__ import annotations

import json
import threading
import time
from collections import deque
from datetime import datetime, timezone

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app.config import DATA_DIR, DEPARTMENTS
from app.intel import calendar as bizcal
from app.intel import detect, forecast, hitl, signals, synthetic
from app.intel.prescribe import prescribe
import os as _os

FORECAST_TTL = float(_os.getenv("TASKFORGE_FORECAST_TTL", "120"))

INTENTS = {
    "briefing": ["morning briefing", "daily brief", "brief me", "good morning jarvis", "what do i need to know today"],
    "status": ["status", "how are we doing", "system status", "briefing", "what's happening", "summary", "report"],
    "anomalies": ["anomalies", "what is wrong", "any issues", "alerts", "incidents", "problems", "detect"],
    "forecast": ["forecast", "predict", "what will happen", "next 24 hours", "projection", "tomorrow"],
    "recommend": ["recommend", "what should we do", "prescribe", "actions", "suggestions", "next steps"],
    "approvals": ["approvals", "pending", "queue", "what needs my approval", "decisions"],
    "generate": ["generate tasks", "create coding tasks", "build challenges", "make tasks", "run factory"],
    "evaluate": ["evaluate", "benchmark", "test the solver", "run arena", "score ai"],
    "weather": ["weather", "rain", "temperature", "forecast weather", "is it raining"],
    "news": ["news", "headlines", "market news", "sentiment", "what's in the news"],
}


SCENARIOS = {
    "monsoon_storm": {"label": "Monsoon storm hits the city", "effects": {"late_deliveries_pct": 2.6, "tickets_per_hour": 1.9,
                      "sla_breach_pct": 2.2, "orders_per_hour": 0.7, "stockouts": 1.8}, "drivers": {"rain_mm": 22.0}},
    "flash_sale": {"label": "Viral flash sale", "effects": {"orders_per_hour": 2.4, "tickets_per_hour": 1.6,
                   "stockouts": 2.5, "ad_spend_per_hour": 1.9, "cart_abandon_pct": 1.3}},
    "cloud_outage": {"label": "Cloud provider outage", "effects": {"api_error_rate_pct": 6.0, "deploy_failure_pct": 3.0,
                     "tickets_per_hour": 2.1, "cash_in_per_hour": 0.4, "orders_per_hour": 0.5}},
    "credential_stuffing": {"label": "Credential-stuffing attack", "effects": {"failed_logins": 8.0, "tickets_per_hour": 1.3}},
    "negative_press": {"label": "Negative press cycle", "effects": {"churn_risk_accounts": 1.9, "orders_per_hour": 0.75,
                       "attrition_signals": 2.0}, "drivers": {"news_sentiment": -0.8}},
    "bad_release": {"label": "Defective release (self-healing drill)", "effects": {}},
    "quarter_close": {"label": "Quarter-end close crunch", "effects": {"overdue_invoices": 1.7, "overtime_hours": 1.8,
                      "contracts_pending": 1.9, "po_cycle_days": 1.6}},
}


class Jarvis:
    def __init__(self, seed: int = 7, history_hours: int = 24 * 21):
        base = synthetic.generate(hours=history_hours, seed=seed)
        self.metrics = {k: deque(s.values, maxlen=history_hours) for k, s in base["series"].items()}
        self.meta = {k: (s.department, s.unit, s.higher_is_bad) for k, s in base["series"].items()}
        self.drivers = {k: deque(v, maxlen=history_hours) for k, v in base["drivers"].items()}
        self.activity: deque = deque(maxlen=300)
        self.insights: list[dict] = []
        self.prescriptions: list[dict] = []
        self.forecasts: dict[str, dict] = {}
        self._fc_at: dict[str, float] = {}
        self.external: dict = {}
        self.auto_actions: deque = deque(maxlen=100)
        self.factory_requests: deque = deque(maxlen=50)
        self.cycles = 0
        self.live_events: list[str] = []
        self.interventions: list[dict] = []   # mission actions feeding back into the simulated world
        self.active_scenarios: dict[str, int] = {}
        self.autopilot_world = True
        self.last_cycle: float = 0
        self._lock = threading.Lock()
        self._params = self._load_params()
        vec_examples = [(intent, ex) for intent, exs in INTENTS.items() for ex in exs]
        self._intent_labels = [i for i, _ in vec_examples]
        self._vec = TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 4)).fit([e for _, e in vec_examples])
        self._intent_matrix = self._vec.transform([e for _, e in vec_examples])

    @staticmethod
    def _load_params() -> dict:
        path = DATA_DIR / "model_report.json"
        if path.exists():
            best = json.loads(path.read_text(encoding="utf-8"))["detector"]["best"]
            return {"threshold": best["threshold"], "period": best["period"]}
        return {"threshold": 5.0, "period": 168}

    def log(self, kind: str, text: str, **data) -> None:
        self.activity.appendleft({"at": datetime.now(timezone.utc).isoformat(), "kind": kind, "text": text, **data})

    def intervene(self, effects: dict[str, float], ticks: int = 30, label: str = "") -> None:
        self.interventions.append({"effects": effects, "remaining": ticks, "label": label})
        self.log("action", f"↯ intervention live: {label}", effects=effects)

    def inject(self, scenario: str, ticks: int = 4) -> dict:
        if scenario not in SCENARIOS:
            raise KeyError(scenario)
        self.active_scenarios[scenario] = ticks
        from app.intel import orchestra
        tpl = orchestra.SCENARIO_TO_MISSION.get(scenario)
        if tpl:
            orchestra.get().start(tpl, f"scenario:{scenario}")
        self.log("world", f"🌩 world event: {SCENARIOS[scenario]['label']}", scenario=scenario)
        return {"scenario": scenario, **SCENARIOS[scenario], "ticks": ticks}

    # ---------------- observe ----------------
    def observe(self, use_external: bool = True) -> None:
        now = datetime.now(timezone.utc)
        if self.autopilot_world and not self.active_scenarios and self.cycles and self.cycles % 9 == 0:
            names = sorted(SCENARIOS)
            self.inject(names[(self.cycles // 9) % len(names)])
        multipliers, self.live_events = bizcal.active_multipliers()
        multipliers = dict(multipliers)
        for name in list(self.active_scenarios):
            for metric, factor in SCENARIOS[name]["effects"].items():
                multipliers[metric] = multipliers.get(metric, 1.0) * factor
            self.active_scenarios[name] -= 1
            if self.active_scenarios[name] <= 0:
                del self.active_scenarios[name]
                self.log("world", f"✓ world event resolved: {SCENARIOS[name]['label']}", scenario=name)
        for iv in list(self.interventions):
            for metric, factor in iv["effects"].items():
                multipliers[metric] = multipliers.get(metric, 1.0) * factor
            iv["remaining"] -= 1
            if iv["remaining"] <= 0:
                self.interventions.remove(iv)
        for m in self.metrics:
            ref = self.metrics[m][-168] if len(self.metrics[m]) >= 168 else None
            self.metrics[m].append(round(synthetic.live_tick(m, now, ref) * multipliers.get(m, 1.0), 3))
        if use_external:
            snap = signals.snapshot()
            self.external = snap
            cur = snap["weather"].get("current", {})
            self.drivers["rain_mm"].append(float(cur.get("precipitation") or 0.0))
            self.drivers["temp_c"].append(float(cur.get("temperature_2m") or 27.0))
            self.drivers["news_sentiment"].append(float(snap["news"].get("sentiment", 0.0)))

    # ---------------- think ----------------
    def analyse(self) -> None:
        insights, prescriptions = [], []
        for m, values in self.metrics.items():
            dept, unit, bad = self.meta[m]
            vals = list(values)
            flagged, z = detect.robust_z(vals, period=self._params["period"], threshold=self._params["threshold"])
            recent = [i for i in flagged if i >= len(vals) - 6]
            # Holt-Winters fits are the costliest part of a cycle (29 KPIs): refit at most every FORECAST_TTL seconds
            fc = self.forecasts.get(m)
            if fc is None or time.time() - self._fc_at.get(m, 0) > FORECAST_TTL:
                fc = forecast.forecast(vals, horizon=24, model="holt_winters")
                self.forecasts[m] = fc; self._fc_at[m] = time.time()
            last24 = float(np.mean(vals[-24:]))
            delta = (float(np.mean(fc["values"])) - last24) / (last24 or 1) * 100
            if not recent and abs(delta) < 15:
                continue
            zi = float(z[recent[-1]]) if recent else 0.0
            direction = "up" if (zi > 0 if recent else delta > 0) else "down"
            drivers = []
            for name in ("rain_mm", "news_sentiment", "temp_c"):
                c = detect.lagged_correlation(vals, list(self.drivers[name]))
                drivers.append({"name": name, **c})
            top_driver = max(drivers, key=lambda d: abs(d["r"]))
            severity = abs(zi) if recent else abs(delta) / 5
            cal_mult, _ = bizcal.active_multipliers()
            explained = [e for e in self.live_events if m in cal_mult] if m in cal_mult else []
            if explained and recent:
                severity *= 0.5
            insight = {"explained_by": explained, "metric": m, "department": dept, "unit": unit, "direction": direction,
                       "severity": round(severity, 2), "latest": vals[-1], "forecast_delta_pct": round(delta, 1),
                       "driver": top_driver, "kind": "anomaly" if recent else "trend",
                       "summary": (f"{DEPARTMENTS[dept].name}: {m.replace('_', ' ')} {'spiked' if direction == 'up' else 'dropped'}"
                                   f" (|z|={abs(zi):.1f})" if recent else
                                   f"{DEPARTMENTS[dept].name}: {m.replace('_', ' ')} forecast {delta:+.0f}% next 24h")}
            insights.append(insight)
            prescriptions += prescribe(m, dept, direction, severity, delta, top_driver, bad)
        insights.sort(key=lambda i: -i["severity"])
        prescriptions.sort(key=lambda p: -p["priority"])
        self.insights, self.prescriptions = insights, prescriptions

    # ---------------- act ----------------
    def act(self) -> None:
        for p in self.prescriptions:
            if p["automation"] == "auto":
                if p["id"] in {a["id"] for a in self.auto_actions}:
                    continue
                self.auto_actions.appendleft({**p, "executed_at": time.time()})
                hitl.audit("auto-executed", id=p["id"], title=p["title"])
                if "factory" in p:
                    self.factory_requests.appendleft({**p["factory"], "reason": p["evidence"][0], "at": time.time()})
                self.log("action", f"⚡ auto: {p['title']}", id=p["id"], department=p["department"])
            else:
                if p["id"] not in hitl.QUEUE:
                    self.log("approval", f"🛂 needs approval: {p['title']}", id=p["id"], department=p["department"])
                hitl.enqueue(p)

    def cycle(self, use_external: bool = True) -> dict:
        with self._lock:
            t0 = time.time()
            self.observe(use_external)
            self.analyse()
            self.act()
            self.cycles += 1
            self.last_cycle = time.time()
            for ins in self.insights[:3]:
                self.log("insight", ins["summary"], metric=ins["metric"], department=ins["department"])
            return {"cycle": self.cycles, "ms": int((time.time() - t0) * 1000), "insights": len(self.insights),
                    "prescriptions": len(self.prescriptions)}

    # ---------------- talk ----------------
    def classify(self, text: str) -> tuple[str, float]:
        """Intent routing: pre-trained sentence embeddings (bge-small) with char-TF-IDF fallback."""
        from app.ml.models import embed
        if not hasattr(self, "_intent_emb"):
            self._intent_emb = embed([e for i, exs in INTENTS.items() for e in exs])
        if self._intent_emb is not None:
            q = embed([text])
            sims = (self._intent_emb @ q[0]).ravel()
            i = int(np.argmax(sims))
            return self._intent_labels[i], round(float(sims[i]), 3)
        sims = cosine_similarity(self._vec.transform([text.lower()]), self._intent_matrix).ravel()
        i = int(np.argmax(sims))
        return self._intent_labels[i], round(float(sims[i]), 3)

    def briefing(self) -> str:
        top = self.insights[:3]
        pend = hitl.pending()
        lines = [f"Cycle {self.cycles}. Monitoring {len(self.metrics)} KPIs across {len(DEPARTMENTS)} departments."]
        if top:
            lines.append("Top signals: " + "; ".join(i["summary"] for i in top) + ".")
        else:
            lines.append("All systems nominal.")
        if pend:
            lines.append(f"{len(pend)} decision(s) await your approval — highest: “{pend[0]['title']}”.")
        w = self.external.get("weather", {}).get("current", {})
        if w:
            lines.append(f"Weather in {self.external['weather'].get('city')}: {w.get('temperature_2m')}°C, "
                         f"precip {w.get('precipitation')} mm.")
        return " ".join(lines)

    def command(self, text: str) -> dict:
        intent, conf = self.classify(text)
        if conf < (0.55 if getattr(self, "_intent_emb", None) is not None else 0.15):
            intent = "status"
        reply: dict = {"intent": intent, "confidence": conf}
        if intent == "status":
            reply["text"] = self.briefing()
        elif intent == "anomalies":
            reply["text"] = "\n".join(f"• {i['summary']}" for i in self.insights[:6]) or "No anomalies right now."
            reply["data"] = self.insights[:6]
        elif intent == "forecast":
            dept = next((d for d in DEPARTMENTS if d in text.lower()), None)
            items = [(m, f) for m, f in self.forecasts.items() if not dept or self.meta[m][0] == dept][:6]
            reply["text"] = "\n".join(
                f"• {m.replace('_', ' ')}: next-24h mean {np.mean(f['values']):.1f} {self.meta[m][1]} ({f['model']})"
                for m, f in items)
        elif intent == "recommend":
            reply["text"] = "\n".join(f"• [{p['automation']}] {p['title']} (conf {p['confidence']})"
                                      for p in self.prescriptions[:6]) or "Nothing to recommend."
            reply["data"] = self.prescriptions[:6]
        elif intent == "approvals":
            pend = hitl.pending()
            reply["text"] = "\n".join(f"• {p['title']} — {p['department']}" for p in pend[:8]) or "Queue is empty."
            reply["data"] = pend[:8]
        elif intent == "briefing":
            from app.extras import briefing
            reply["text"] = briefing()["markdown"].replace("# ", "").replace("**", "")
        elif intent == "weather":
            w = signals.weather(); c = w.get("current", {})
            reply["text"] = f"{w['city']}: {c.get('temperature_2m')}°C, wind {c.get('wind_speed_10m')} km/h (source {w['source']})."
        elif intent == "news":
            n = signals.news()
            reply["text"] = f"News sentiment {n['sentiment']:+.2f} ({n['source']}).\n" + "\n".join(
                f"• {a['title']}" for a in n["articles"][:5])
        else:
            reply["text"] = {"generate": "Opening the Factory — use ‘Generate batch’ or I will run one for flagged departments.",
                             "evaluate": "Opening the Arena — choose a solver to benchmark."}[intent]
            reply["open_app"] = {"generate": "factory", "evaluate": "arena"}[intent]
        self.log("chat", f"› {text}", intent=intent)
        return reply

    def state(self) -> dict:
        return {"cycles": self.cycles, "last_cycle": self.last_cycle, "insights": self.insights[:12],
                "prescriptions": self.prescriptions[:12], "pending": hitl.pending()[:12],
                "auto_actions": list(self.auto_actions)[:12], "factory_requests": list(self.factory_requests)[:8],
                "activity": list(self.activity)[:40], "live_events": self.live_events,
                "interventions": [{"label": i["label"], "remaining": i["remaining"], "effects": i["effects"]} for i in self.interventions], "active_scenarios": self.active_scenarios,
                "scenarios": {k: v["label"] for k, v in SCENARIOS.items()}, "briefing": self.briefing(), "params": self._params,
                "external": {"derived": self.external.get("derived", {}),
                             "weather_source": self.external.get("weather", {}).get("source"),
                             "news_source": self.external.get("news", {}).get("source")}}

    def series(self, metric: str, hours: int = 168) -> dict:
        vals = list(self.metrics[metric])[-hours:]
        return {"metric": metric, "department": self.meta[metric][0], "unit": self.meta[metric][1],
                "values": vals, "forecast": self.forecasts.get(metric)}


_JARVIS: Jarvis | None = None


def get() -> Jarvis:
    global _JARVIS
    if _JARVIS is None:
        _JARVIS = Jarvis()
    return _JARVIS

"""Mission orchestrator — live, explainable collaboration between department agents.

A *mission* is triggered by a calendar event, a world scenario or a detected anomaly. It unfolds one step per
tick; every step is a message between agents carrying:
  thought   — the agent's reasoning in plain language (what it considered and why)
  inputs    — the data points it used (live KPIs, calendar impacts, news sentiment …)
  options   — alternatives it weighed, with scores
  decision  — what it chose, with confidence
  artifact  — anything produced (promo scheme, validated coding task, rota, macro …)
Approval steps block on the human-in-the-loop queue. Code steps call the real task factory and validation gate.
"""
from __future__ import annotations

import random
import threading
import time
import uuid
from collections import deque
from datetime import date

import numpy as np

from app.config import DEPARTMENTS
from app.factory import store
from app.factory.lines.blueprints import custom_discount
from app.intel import calendar as bizcal
from app.intel import hitl, signals

AGENTS = {"jarvis": "J.A.R.V.I.S.", "calendar": "Calendar agent", "human": "Human approver",
          **{k: d.name for k, d in DEPARTMENTS.items()}}


def _now_kpi(j, metric: str, hours: int = 24) -> tuple[float, float]:
    vals = list(j.metrics[metric])
    recent, base = float(np.mean(vals[-3:])), float(np.mean(vals[-hours - 168:-168] or vals[:hours]))
    return recent, (recent - base) / (base or 1) * 100


class Mission:
    def __init__(self, template: str, title: str, trigger: str, ctx: dict):
        self.id = uuid.uuid4().hex[:8]
        self.template, self.title, self.trigger, self.ctx = template, title, trigger, ctx
        self.step = 0
        self.status = "running"
        self.messages: list[dict] = []
        self.artifacts: dict = {}
        self.started = time.time()
        self.waiting_on: str | None = None
        self.wait_ticks = 0

    def summary(self) -> dict:
        return {"id": self.id, "template": self.template, "title": self.title, "trigger": self.trigger,
                "status": self.status, "step": self.step, "total": len(PLAYBOOKS[self.template]),
                "artifacts": self.artifacts, "waiting_on": self.waiting_on, "started": self.started,
                "participants": sorted({m["from"] for m in self.messages} | {m["to"] for m in self.messages})}


# --------------------------------------------------------------------------- step builders
# Each builder: (j, mission) -> message dict (from, to, kind, title, thought, inputs, options, decision, confidence, artifact)

def s_detect_event(j, m):
    ev = m.ctx["event"]
    lift = ev["impacts"].get("orders_per_hour", 1.0)
    return dict(frm="calendar", to="jarvis", kind="signal", title=f"{ev['name']} is {ev['phase']} ({ev['days_until']}d)",
                thought=(f"{ev['name']} ({ev['region']}, {ev['category']}) starts {ev['start']}. Historical uplift profile says orders ×{lift:.1f}, "
                         f"tickets ×{ev['impacts'].get('tickets_per_hour', 1):.1f}, stock-outs ×{ev['impacts'].get('stockouts', 1):.1f}. "
                         f"Lead time for this class of event is {ev['lead_days']} days, so departments must align now."),
                inputs={k: f"×{v}" for k, v in list(ev["impacts"].items())[:6]}, options=[], decision="Open a cross-department mission",
                confidence=0.93, artifact=None)


def s_mkt_research(j, m):
    news = signals.news()
    ctr, ctr_d = _now_kpi(j, "ad_ctr_pct")
    social, social_d = _now_kpi(j, "social_mentions")
    top = [a["title"] for a in news["articles"][:3]]
    m.ctx["sentiment"] = news["sentiment"]
    return dict(frm="marketing", to="jarvis", kind="research", title="Market research: demand, sentiment, channels",
                thought=(f"Scanned {len(news['articles'])} headlines ({news['source']}); net sentiment {news['sentiment']:+.2f}. "
                         f"Social mentions are {social_d:+.0f}% vs the same hour last week and CTR is {ctr:.2f}% ({ctr_d:+.0f}%). "
                         + ("A positive mood plus rising mentions means a promo will be amplified organically; "
                            if news["sentiment"] >= 0 else
                            "Mood is negative, so messaging should lead with value and reliability rather than hype; ")
                         + "competitor coverage suggests 20–30% is the expected headline discount."),
                inputs={"news_sentiment": news["sentiment"], "social_mentions_Δ%": round(social_d, 1), "ctr_%": round(ctr, 2),
                        "headlines": top}, options=[], decision="Recommend a percentage promo on top channels",
                confidence=0.81, artifact=None)


def s_mkt_propose(j, m):
    ev = m.ctx["event"]
    aov, _ = _now_kpi(j, "avg_order_value")
    margin, _ = _now_kpi(j, "gross_margin_pct")
    rng = random.Random(m.id)
    options = []
    for pct in (15, 20, 25, 30):
        lift = 1 + pct / 100 * 2.4 * (1 + m.ctx.get("sentiment", 0) * 0.3)
        new_margin = margin - pct * 0.55
        score = lift * 0.6 + (new_margin / 40) * 0.4 + rng.uniform(-0.02, 0.02)
        options.append({"option": f"{pct}% off", "pct": pct, "est_order_lift": f"×{lift:.2f}",
                        "est_margin_%": round(new_margin, 1), "score": round(score, 3)})
    viable = [o for o in options if o["est_margin_%"] >= 25] or options[:1]
    best = max(viable, key=lambda o: o["score"])
    min_order = int(round(aov * 0.6, -2)) or 500
    code = "".join(w[0] for w in ev["name"].split()[:2]).upper() + str(best["pct"])
    scheme = {"code": code, "value": best["pct"], "min_order": min_order, "expiry": ev["end"], "kind": "percent"}
    m.artifacts["scheme"] = scheme
    return dict(frm="marketing", to="sales", kind="proposal", title=f"Proposed scheme {code}: {best['pct']}% off ≥ ₹{min_order}",
                thought=(f"Modelled four discount depths. Deeper discounts lift orders more but erode margin from {margin:.1f}%. "
                         f"Policy floor is 25% gross margin, which rules out {', '.join(o['option'] for o in options if o not in viable) or 'none'}. "
                         f"Minimum order set at ~60% of current AOV (₹{aov:,.0f}) to protect basket size."),
                inputs={"avg_order_value": round(aov), "gross_margin_%": round(margin, 1), "margin_floor_%": 25},
                options=options, decision=f"{code}: {best['pct']}% off, min ₹{min_order}, valid to {ev['end']}",
                confidence=0.78, artifact={"scheme": scheme})


def s_sales_align(j, m):
    sc = m.artifacts["scheme"]
    conv, conv_d = _now_kpi(j, "conversion_rate_pct")
    abandon, _ = _now_kpi(j, "cart_abandon_pct")
    return dict(frm="sales", to="finance", kind="collab", title=f"Sales backs {sc['code']} — add loyalty ×2, request margin check",
                thought=(f"Conversion is {conv:.2f}% ({conv_d:+.0f}%) and cart abandonment {abandon:.0f}%. A visible code at checkout "
                         "targets abandoners directly. Pairing it with double loyalty points keeps repeat buyers from waiting for deeper cuts. "
                         "Need Finance to confirm the blended margin before go-live."),
                inputs={"conversion_%": round(conv, 2), "cart_abandon_%": round(abandon, 1)},
                options=[{"option": "code only", "score": 0.62}, {"option": "code + loyalty ×2", "score": 0.74}, {"option": "free shipping", "score": 0.55}],
                decision="code + loyalty ×2", confidence=0.74, artifact=None)


def s_fin_check(j, m):
    sc = m.artifacts["scheme"]
    margin, _ = _now_kpi(j, "gross_margin_pct")
    cash, cash_d = _now_kpi(j, "cash_in_per_hour")
    blended = margin - sc["value"] * 0.55 * 0.6  # ~60% of orders use the code
    ok = blended >= 25
    m.artifacts["finance_ok"] = ok
    return dict(frm="finance", to="jarvis", kind="decision", title=f"Margin check: blended {blended:.1f}% → {'approved' if ok else 'rejected'}",
                thought=(f"Assume ~60% of orders redeem {sc['code']}. Blended gross margin = {margin:.1f}% − {sc['value']}%×0.55×0.6 "
                         f"= {blended:.1f}%. Cash-in is running at ₹{cash:,.0f}/h ({cash_d:+.0f}%). "
                         f"{'Above' if ok else 'Below'} the 25% floor."),
                inputs={"gross_margin_%": round(margin, 1), "redemption_assumption": 0.6, "cash_in_per_hour": round(cash)},
                options=[], decision="within policy" if ok else "needs CFO override", confidence=0.88, artifact={"blended_margin_%": round(blended, 1)})


def s_approval(title_fn, risk="high"):
    def build(j, m):
        title = title_fn(m)
        item = {"id": f"mission-{m.id}-{m.step}", "metric": "mission", "department": "jarvis", "title": title,
                "confidence": 0.8, "impact": 0.8, "priority": 0.9, "risk": risk, "automation": "approval",
                "evidence": [f"Mission: {m.title}", *[f"{k}: {v}" for k, v in list(m.artifacts.items())[:2]]], "mission": m.id}
        hitl.enqueue(item)
        m.waiting_on = item["id"]
        return dict(frm="jarvis", to="human", kind="approval", title=f"Awaiting approval: {title}",
                    thought=("This action commits budget or changes customer-facing behaviour, so policy requires a human decision. "
                             "Everything upstream (research, proposal, margin check) is attached as evidence."),
                    inputs={}, options=[], decision="paused for human-in-the-loop", confidence=None, artifact={"approval_id": item["id"]})
    return build


def s_eng_ship(j, m):
    sc = m.artifacts["scheme"]
    from app.factory.pipeline import build_task  # local import: heavy
    cand = custom_discount(sc["code"], sc["value"], sc["min_order"], sc["expiry"], sc["kind"])
    task = build_task(cand, 0, lambda _: None)
    if task:
        task["mission"] = m.id
        store.add(task)
        m.artifacts["task_id"] = task["id"]
    f2p = len(task["tests"]["fail_to_pass"]) if task else 0
    return dict(frm="engineering", to="sales", kind="code", title=f"Shipped {sc['code']} support — task {task['id'] if task else 'FAILED'}",
                thought=("Turned the approved scheme into a specification, generated a reference implementation and hidden tests from the "
                         f"same parameters, and ran the validation gate: {f2p} tests fail on the current checkout and all pass with the patch. "
                         "The task is now also in the evaluation pool so AI coding agents can be benchmarked on exactly this change."),
                inputs={"code": sc["code"], "percent": sc["value"], "min_order": sc["min_order"], "expiry": sc["expiry"]},
                options=[], decision="deploy behind feature flag", confidence=0.95 if task else 0.2,
                artifact={"task_id": task["id"] if task else None, "fail_to_pass": f2p})


def s_simple(frm, to, kind, title, thought_fn, decision, metric=None):
    def build(j, m):
        inputs = {}
        if metric:
            v, d = _now_kpi(j, metric)
            inputs = {metric: round(v, 2), f"{metric}_Δ%": round(d, 1)}
        return dict(frm=frm, to=to, kind=kind, title=title if isinstance(title, str) else title(m),
                    thought=thought_fn(j, m, inputs), inputs=inputs, options=[], decision=decision, confidence=0.8, artifact=None)
    return build


def s_measure(metrics: list[str]):
    def build(j, m):
        res = {}
        for k in metrics:
            v, d = _now_kpi(j, k)
            res[k] = f"{v:,.1f} ({d:+.0f}%)"
        return dict(frm="jarvis", to="human", kind="kpi", title="Impact readout", thought=(
            "Compared the last 3 hours with the same hours last week. Effects are attributed to the mission when they exceed "
            "the detector's normal band; residual effects are monitored for 24h."), inputs=res, options=[],
            decision="mission complete — keep monitoring", confidence=0.7, artifact=res)
    return build


OPS = s_simple("operations", "jarvis", "action", "Pre-stocked A-class SKUs, +30% carrier capacity",
               lambda j, m, i: f"Stock-outs at {i.get('stockouts', '?')} SKUs. ABC analysis says A-class SKUs drive ~70% of value, so "
                               "safety stock was raised for those first and a backup carrier booked for the peak window.", "pre-stock", "stockouts")
HR = s_simple("hr", "operations", "action", "Approved temp staff and an overtime rota",
              lambda j, m, i: f"Overtime is {i.get('overtime_hours', '?')}h/h. Peak demand needs ~25% more pickers; temp staff are cheaper "
                              "than sustained 1.5× overtime beyond a week, so both were combined.", "12 temps + capped overtime", "overtime_hours")
SUPPORT = s_simple("support", "marketing", "action", "Published promo FAQ macros + overflow queue",
                   lambda j, m, i: f"Ticket volume is {i.get('tickets_per_hour', '?')}/h. Promo launches historically add 'code not working' "
                                   "and delivery-date tickets, so macros were pre-written and an overflow queue opened.", "macros live", "tickets_per_hour")
SECURITY = s_simple("security", "engineering", "action", "Raised bot & fraud defences on checkout",
                    lambda j, m, i: "Promo codes attract scripted redemption. Rate limits per account/IP were tightened and code reuse capped.",
                    "rate-limit + reuse cap", "failed_logins")

PLAYBOOKS: dict[str, list] = {
    "festive_sale": [s_detect_event, s_mkt_research, s_mkt_propose, s_sales_align, s_fin_check,
                     s_approval(lambda m: f"Launch {m.artifacts['scheme']['code']} campaign"), s_eng_ship, SECURITY, OPS, HR, SUPPORT,
                     s_measure(["orders_per_hour", "revenue_per_hour", "conversion_rate_pct", "tickets_per_hour"])],
    "monsoon_response": [
        s_simple("jarvis", "operations", "signal", "Rain + late deliveries spike detected",
                 lambda j, m, i: f"Late deliveries at {i.get('late_deliveries_pct', '?')}%; correlation with rainfall is strong at lag 0h.",
                 "open mission", "late_deliveries_pct"),
        s_simple("operations", "support", "collab", "Re-routing to backup carrier for flooded pincodes",
                 lambda j, m, i: "Carrier A misses SLA in waterlogged zones; carrier B costs 8% more but holds 92% on-time.", "switch carrier"),
        s_approval(lambda m: "Notify affected customers + pay carrier premium", "medium"),
        s_simple("support", "marketing", "action", "Proactive delay SMS sent; macros updated",
                 lambda j, m, i: "Pre-emptive notices cut 'where is my order' tickets by ~30% in past incidents.", "notify", "tickets_per_hour"),
        s_simple("marketing", "sales", "collab", "Paused delivery-promise ads in affected cities",
                 lambda j, m, i: "Ads promising next-day delivery would create complaints; budget shifted to unaffected regions.", "pause geo"),
        s_measure(["late_deliveries_pct", "tickets_per_hour", "csat_pct"])],
    "outage_response": [
        s_simple("jarvis", "engineering", "signal", "API error rate breach", lambda j, m, i: f"Error rate {i.get('api_error_rate_pct', '?')}%, "
                 "far beyond SLO; error budget burning ~6× faster than allowed.", "page on-call", "api_error_rate_pct"),
        s_simple("engineering", "jarvis", "decision", "Root cause: last deploy — rolling back",
                 lambda j, m, i: "Errors began 4 minutes after deploy v2.14.0; the diff touches payment retries. Rollback is lower risk than hotfix.", "rollback"),
        s_approval(lambda m: "Freeze deploys for 24h + publish status page", "high"),
        s_simple("support", "success", "collab", "Status page + enterprise account outreach", lambda j, m, i: "Enterprise customers get "
                 "direct CSM calls; others see the status banner.", "communicate", "tickets_per_hour"),
        s_simple("engineering", "jarvis", "code", "Generated regression tasks for deploy gates", lambda j, m, i: "Hardening tasks queued "
                 "for can_deploy / error_budget_remaining so the factory benchmarks agents on this failure mode.", "factory hardening"),
        s_measure(["api_error_rate_pct", "orders_per_hour", "tickets_per_hour"])],
    "security_incident": [
        s_simple("security", "jarvis", "signal", "Credential-stuffing pattern", lambda j, m, i: f"Failed logins {i.get('failed_logins', '?')}/h "
                 "from rotating IPs with breached-password hits.", "contain", "failed_logins"),
        s_approval(lambda m: "Force step-up MFA for suspicious logins", "high"),
        s_simple("security", "support", "collab", "Lockout policy applied; macros for locked users", lambda j, m, i: "5 failed attempts → lock; "
                 "support gets a verified-unlock macro.", "lockout"),
        s_simple("legal", "security", "decision", "Breach-notification assessment", lambda j, m, i: "No confirmed account takeover → "
                 "no statutory notification under DPDP Act 2023, but log retained.", "no notification"),
        s_measure(["failed_logins", "tickets_per_hour"])],
    "pr_crisis": [
        s_simple("marketing", "jarvis", "signal", "Negative press detected", lambda j, m, i: "News sentiment turned negative; social mentions "
                 "spiking with negative tone.", "respond", "social_mentions"),
        s_simple("legal", "marketing", "collab", "Approved holding statement", lambda j, m, i: "Statement avoids admitting liability.", "statement"),
        s_approval(lambda m: "Publish CEO statement + pause brand ads 48h", "high"),
        s_simple("success", "sales", "collab", "Save-plays for at-risk accounts", lambda j, m, i: f"Churn-risk accounts at {i.get('churn_risk_accounts', '?')}.",
                 "CSM outreach", "churn_risk_accounts"),
        s_simple("hr", "jarvis", "action", "Internal comms + stay-interviews", lambda j, m, i: "Attrition signals rise after bad press; managers briefed.",
                 "brief managers", "attrition_signals"),
        s_measure(["social_mentions", "churn_risk_accounts", "orders_per_hour"])],
    "quarter_close": [
        s_simple("calendar", "finance", "signal", "Quarter/statutory close approaching", lambda j, m, i: "Books close in 7 days; GST filing due.",
                 "open mission", "overdue_invoices"),
        s_simple("finance", "sales", "collab", "Chasing 60+ day receivables", lambda j, m, i: f"{i.get('overdue_invoices', '?')} overdue invoices; "
                 "late-fee policy applies after grace period.", "reminders"),
        s_simple("legal", "procurement", "collab", "Renewing contracts expiring this quarter", lambda j, m, i: "Notice windows close before quarter end.", "renew"),
        s_simple("hr", "finance", "action", "Overtime cap for finance team", lambda j, m, i: "Close crunch raises overtime; capped at 10h/week.", "cap", "overtime_hours"),
        s_measure(["overdue_invoices", "cash_in_per_hour", "overtime_hours"])],
}

TEMPLATE_TITLES = {"festive_sale": "{event} campaign", "monsoon_response": "Monsoon disruption response",
                   "outage_response": "Cloud outage response", "security_incident": "Credential-stuffing containment",
                   "pr_crisis": "Reputation crisis response", "quarter_close": "Statutory close"}
SCENARIO_TO_MISSION = {"monsoon_storm": "monsoon_response", "cloud_outage": "outage_response", "credential_stuffing": "security_incident",
                       "negative_press": "pr_crisis", "quarter_close": "quarter_close", "flash_sale": "festive_sale"}


class Orchestra:
    def __init__(self):
        self.missions: deque[Mission] = deque(maxlen=30)
        self.feed: deque = deque(maxlen=200)
        self.agent_status: dict[str, dict] = {a: {"state": "idle", "doing": "", "at": 0} for a in AGENTS}
        self.started_events: set[str] = set()
        self.autopilot_approve_after = 8   # demo mode: auto-approve after N ticks if no human acts (None = never)
        self._lock = threading.Lock()
        self.ticks = 0

    def start(self, template: str, trigger: str, ctx: dict | None = None) -> Mission:
        ctx = ctx or {}
        if template == "festive_sale" and "event" not in ctx:
            ev = next((e for e in bizcal.upcoming(horizon_days=60) if e["category"] in ("retail", "festival")), None)
            ctx["event"] = ev or {"name": "Flash Sale", "phase": "live", "days_until": 0, "impacts": bizcal.SALE, "region": "IN",
                                  "category": "retail", "start": date.today().isoformat(), "end": date.today().isoformat(), "lead_days": 3}
        title = TEMPLATE_TITLES[template].format(event=ctx.get("event", {}).get("name", ""))
        m = Mission(template, title, trigger, ctx)
        with self._lock:
            self.missions.appendleft(m)
        return m

    def running(self) -> list[Mission]:
        return [m for m in self.missions if m.status in ("running", "waiting")]

    def tick(self, j) -> None:
        self.ticks += 1
        # autonomous triggers: calendar events in prep/live
        for ev in bizcal.upcoming(horizon_days=21):
            k = f"{ev['key']}:{ev['start']}"
            busy = any(x.template == "festive_sale" for x in self.running())
            if not busy and ev["phase"] in ("live", "prep") and ev["category"] in ("retail", "festival") and k not in self.started_events:
                self.started_events.add(k)
                self.start("festive_sale", f"calendar:{ev['name']}", {"event": ev})
                break
        if not self.running() and self.ticks % 20 == 0:
            names = sorted(SCENARIO_TO_MISSION)
            j.inject(names[(self.ticks // 20) % len(names)])
        for m in self.running():
            self._advance(j, m)
        now = time.time()
        for a, s in self.agent_status.items():
            if s["state"] != "idle" and now - s["at"] > 12:
                self.agent_status[a] = {"state": "idle", "doing": "", "at": now}

    def _advance(self, j, m: Mission) -> None:
        if m.waiting_on:
            item = hitl.QUEUE.get(m.waiting_on)
            m.wait_ticks += 1
            if item and item["status"] == "pending" and self.autopilot_approve_after and m.wait_ticks >= self.autopilot_approve_after:
                hitl.decide(m.waiting_on, True, actor="autopilot(demo)", note="auto-approved after timeout in demo mode")
                item = hitl.QUEUE.get(m.waiting_on)
            if item and item["status"] == "pending":
                m.status = "waiting"
                return
            approved = bool(item and item["status"] == "approved")
            self._emit(m, dict(frm="human", to="jarvis", kind="decision", title="Approved" if approved else "Rejected",
                               thought=f"Decision by {item.get('actor', 'operator') if item else 'operator'}. {item.get('note', '') if item else ''}",
                               inputs={}, options=[], decision="proceed" if approved else "stop mission", confidence=None, artifact=None))
            m.waiting_on, m.wait_ticks = None, 0
            m.status = "running"
            if not approved:
                m.status = "cancelled"
                return
        steps = PLAYBOOKS[m.template]
        if m.step >= len(steps):
            m.status = "done"
            return
        try:
            msg = steps[m.step](j, m)
        except Exception as exc:  # noqa: BLE001
            msg = dict(frm="jarvis", to="human", kind="error", title="Step failed", thought=str(exc)[:200], inputs={}, options=[],
                       decision="skip", confidence=None, artifact=None)
        m.step += 1
        self._emit(m, msg)
        if m.step >= len(steps) and not m.waiting_on:
            m.status = "done"

    def _emit(self, m: Mission, msg: dict) -> None:
        msg = {"id": uuid.uuid4().hex[:8], "mission": m.id, "mission_title": m.title, "at": time.time(),
               "from": msg.pop("frm"), **msg}
        m.messages.append(msg)
        self.feed.appendleft(msg)
        now = time.time()
        self.agent_status[msg["from"]] = {"state": "talking", "doing": msg["title"], "at": now}
        if msg["to"] in self.agent_status:
            self.agent_status[msg["to"]] = {"state": "listening", "doing": f"← {AGENTS.get(msg['from'], msg['from'])}", "at": now}

    def state(self) -> dict:
        return {"agents": [{"key": k, "name": v, **self.agent_status[k]} for k, v in AGENTS.items()],
                "missions": [m.summary() for m in self.missions][:12], "feed": list(self.feed)[:60],
                "calendar": bizcal.upcoming(horizon_days=75)[:14], "autopilot_approve_after": self.autopilot_approve_after}

    def mission(self, mid: str) -> dict | None:
        m = next((x for x in self.missions if x.id == mid), None)
        return {**m.summary(), "messages": m.messages} if m else None


_ORCH: Orchestra | None = None


def get() -> Orchestra:
    global _ORCH
    if _ORCH is None:
        _ORCH = Orchestra()
    return _ORCH

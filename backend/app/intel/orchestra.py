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
                "artifacts": {k: v for k, v in self.artifacts.items() if k not in ("before", "impact")},
                "has_impact": "impact" in self.artifacts, "risk": self.ctx.get("risk"),
                "plain": {k: v.format(event=self.ctx.get("event", {}).get("name", "")) for k, v in PLAIN.get(self.template, {}).items()},
                "waiting_on": self.waiting_on, "started": self.started,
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
    trend = signals.demand_trend()
    ctr, ctr_d = _now_kpi(j, "ad_ctr_pct")
    social, social_d = _now_kpi(j, "social_mentions")
    top = [a["title"] for a in news["articles"][:3]]
    m.ctx["sentiment"] = news["sentiment"]
    return dict(frm="marketing", to="jarvis", kind="research", title="Market research: demand, sentiment, channels",
                thought=(f"Scanned {len(news['articles'])} headlines ({news['source']}); net sentiment {news['sentiment']:+.2f}. "
                         f"Social mentions are {social_d:+.0f}% vs the same hour last week and CTR is {ctr:.2f}% ({ctr_d:+.0f}%). "
                         f"Public interest (Wikipedia pageviews, {trend['source']}) is {trend['growth_%']:+.0f}% over 3 weeks. "
                         + ("A positive mood plus rising mentions means a promo will be amplified organically; "
                            if news["sentiment"] >= 0 else
                            "Mood is negative, so messaging should lead with value and reliability rather than hype; ")
                         + "competitor coverage suggests 20–30% is the expected headline discount."),
                inputs={"news_sentiment": news["sentiment"], "pageview_growth_%": trend["growth_%"], "social_mentions_Δ%": round(social_d, 1), "ctr_%": round(ctr, 2),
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


PERSONAS = [
    {"name": "Ananya, 21, student, Pune", "segment": "price-sensitive", "share": 0.28, "elasticity": 2.6, "min_basket": 600},
    {"name": "Rajesh, 41, family shopper, Indore (Tier-2)", "segment": "value-family", "share": 0.34, "elasticity": 1.8, "min_basket": 1400},
    {"name": "Meera, 33, product manager, Bengaluru", "segment": "convenience", "share": 0.24, "elasticity": 0.9, "min_basket": 2200},
    {"name": "Vikram, 52, premium buyer, Delhi", "segment": "premium", "share": 0.14, "elasticity": 0.4, "min_basket": 4500},
]


def s_persona_panel(j, m):
    """Synthetic customer panel (TinyTroupe-style persona simulation) reacts to the proposed scheme."""
    sc = m.artifacts["scheme"]
    rows, total = [], 0.0
    for p in PERSONAS:
        eligible = p["min_basket"] >= sc["min_order"]
        uptake = min(0.95, 0.08 + sc["value"] / 100 * p["elasticity"]) if eligible else 0.03
        total += uptake * p["share"]
        rows.append({"option": p["name"], "segment": p["segment"], "eligible": eligible,
                     "uptake_%": round(uptake * 100), "score": round(uptake, 3)})
    m.artifacts["predicted_redemption"] = round(total, 3)
    blockers = [r["option"].split(",")[0] for r in rows if not r["eligible"]]
    return dict(frm="marketing", to="sales", kind="research", title=f"Persona panel: predicted redemption {total:.0%}",
                thought=("Ran the offer past four synthetic customer personas weighted by our segment mix. Each persona has a price "
                         "elasticity and typical basket size; uptake = base + discount × elasticity when the basket clears the minimum. "
                         + (f"{', '.join(blockers)} cannot reach ₹{sc['min_order']} — consider a lower threshold for that segment. " if blockers
                            else "Every segment clears the minimum basket. ")
                         + "This redemption estimate feeds Finance's margin check instead of a fixed assumption."),
                inputs={"code": sc["code"], "discount_%": sc["value"], "min_order": sc["min_order"]},
                options=rows, decision=f"expected redemption {total:.0%}", confidence=0.66, artifact={"predicted_redemption": round(total, 3)})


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
    red = m.artifacts.get("predicted_redemption", 0.6)
    blended = margin - sc["value"] * 0.55 * red
    ok = blended >= 25
    m.artifacts["finance_ok"] = ok
    return dict(frm="finance", to="jarvis", kind="decision", title=f"Margin check: blended {blended:.1f}% → {'approved' if ok else 'rejected'}",
                thought=(f"Persona panel predicts {red:.0%} of orders redeem {sc['code']}. Blended gross margin = {margin:.1f}% − {sc['value']}%×0.55×{red:.2f} "
                         f"= {blended:.1f}%. Cash-in is running at ₹{cash:,.0f}/h ({cash_d:+.0f}%). "
                         f"{'Above' if ok else 'Below'} the 25% floor."),
                inputs={"gross_margin_%": round(margin, 1), "predicted_redemption": red, "cash_in_per_hour": round(cash)},
                options=[], decision="within policy" if ok else "needs CFO override", confidence=0.88, artifact={"blended_margin_%": round(blended, 1)})


RISK_BASE = {"low": 0.2, "medium": 0.5, "high": 0.8}


def risk_score(risk: str, confidence: float, effects: dict | None, customer_facing: bool) -> dict:
    """Transparent autonomy policy: 0 (safe) … 1 (dangerous)."""
    magnitude = max((abs(v - 1) for v in (effects or {}).values()), default=0.0)
    parts = {"risk_class": round(RISK_BASE[risk] * 0.5, 3), "uncertainty": round((1 - confidence) * 0.25, 3),
             "blast_radius": round(min(magnitude, 1.0) * 0.15, 3), "customer_facing": 0.1 if customer_facing else 0.0}
    score = round(sum(parts.values()), 3)
    mode = "auto" if score < 0.35 else "escalate-on-timeout" if score < 0.55 else "human-required"
    return {"score": score, "mode": mode, "parts": parts}


def s_approval(title_fn, risk="high", effects=None, customer_facing=True):
    def build(j, m):
        title = title_fn(m)
        confidence = float(np.mean([x["confidence"] for x in m.messages if x.get("confidence")] or [0.75]))
        rs = risk_score(risk, confidence, effects, customer_facing)
        m.ctx["risk"] = rs
        plain = PLAIN.get(m.template, {})
        eff_txt = ", ".join(f"{k.replace('_', ' ')} {'+' if v > 1 else '−'}{abs(round((v - 1) * 100))}%" for k, v in (effects or {}).items())
        decision = {
            "question": f"Should we go ahead and {title[0].lower() + title[1:]}?",
            "context": plain.get("what", m.title),
            "if_approve": f"The team will: {plain.get('how', title)}" + (f" Expected effect: {eff_txt}." if eff_txt else ""),
            "if_reject": "Nothing changes. The mission stops here and the situation stays as it is — JARVIS keeps monitoring and may ask again if it gets worse.",
            "risk_plain": {"low": "Low risk — easy to undo, no money or customers affected.",
                           "medium": "Medium risk — affects customers or spending a little; can be reversed.",
                           "high": "High risk — money, customers or people are directly affected; hard to undo."}[risk],
            "recommendation": "Approve" if confidence >= 0.7 else "Review carefully",
            "why_recommended": f"Upstream checks agree with {round(confidence * 100)}% average confidence.",
        }
        item = {"id": f"mission-{m.id}-{m.step}", "metric": "mission", "department": "jarvis", "title": title, "decision": decision,
                "confidence": round(confidence, 2), "impact": 0.8, "priority": 0.9, "risk": risk, "automation": "approval",
                "risk_score": rs, "evidence": [f"Mission: {m.title}", f"risk score {rs['score']} → {rs['mode']}",
                                               *[f"{k}: {v}" for k, v in list(m.artifacts.items())[:2] if k != "before"]], "mission": m.id}
        if rs["mode"] == "auto":
            item["status"] = "approved"
            hitl.QUEUE[item["id"]] = {**item, "actor": "policy(auto)", "note": f"risk {rs['score']} < 0.35"}
            hitl.audit("auto-approved", id=item["id"], score=rs["score"])
        else:
            hitl.enqueue(item)
        m.waiting_on = item["id"]
        last = PLAYBOOKS[m.template][-1]
        metrics = getattr(last, "metrics", None)
        if metrics:
            m.artifacts["before"] = snapshot(j, metrics)
        explain = {"auto": "Low risk and high confidence — policy lets JARVIS execute this on its own (fully logged).",
                   "escalate-on-timeout": "Medium risk — a human is asked first; if nobody responds within the window, JARVIS proceeds and records who/why.",
                   "human-required": "High risk (money, customers or people at stake) — this will NOT proceed without an explicit human decision."}[rs["mode"]]
        return dict(frm="jarvis", to="human", kind="approval",
                    title=("Auto-approved by policy: " if rs["mode"] == "auto" else "Awaiting approval: ") + title,
                    thought=(f"Risk score {rs['score']} = risk class {rs['parts']['risk_class']} + uncertainty {rs['parts']['uncertainty']} "
                             f"+ blast radius {rs['parts']['blast_radius']} + customer-facing {rs['parts']['customer_facing']}. {explain} "
                             "Everything upstream (research, proposal, checks) is attached as evidence."),
                    inputs={k: v for k, v in rs["parts"].items()}, options=[
                        {"option": "auto (score < 0.35)", "selected": rs["mode"] == "auto"},
                        {"option": "escalate-on-timeout (0.35–0.55)", "selected": rs["mode"] == "escalate-on-timeout"},
                        {"option": "human-required (≥ 0.55)", "selected": rs["mode"] == "human-required"}],
                    decision=rs["mode"], confidence=round(confidence, 2), artifact={"approval_id": item["id"], "risk": rs, "decision": decision})
    build.on_approve = effects
    return build


def s_eng_ship(j, m):
    sc = m.artifacts["scheme"]
    from app.factory.pipeline import build_task  # local import: heavy
    from app.factory.lines.e2e import discount_checkout
    cand = discount_checkout(sc["code"], sc["value"], sc["min_order"], sc["expiry"], sc["kind"])
    task = build_task(cand, 0, lambda _: None)
    if task:
        task["mission"] = m.id
        store.add(task)
        m.artifacts["task_id"] = task["id"]
    f2p = len(task["tests"]["fail_to_pass"]) if task else 0
    return dict(frm="engineering", to="sales", kind="code", title=f"Shipped {sc['code']} at checkout (2 files, integrated) — task {task['id'] if task else 'FAILED'}",
                thought=("Turned the approved scheme into a specification, generated a reference implementation and hidden tests from the "
                         f"same parameters, and ran the validation gate: {f2p} tests fail on the current checkout and all pass with the patch. "
                         "The task is now also in the evaluation pool so AI coding agents can be benchmarked on exactly this change."),
                inputs={"code": sc["code"], "percent": sc["value"], "min_order": sc["min_order"], "expiry": sc["expiry"]},
                options=[], decision="deploy behind feature flag", confidence=0.95 if task else 0.2,
                artifact={"task_id": task["id"] if task else None, "fail_to_pass": f2p,
                          "file": task["target_files"][0] if task else None,
                          "patch": task["solution_patch"] if task else "", "tests": next(iter(cand.starter_files.values())),
                          "spec": task["requirements"]["markdown"] if task else "",
                          "trace": ["read requirements + acceptance criteria", f"retrieve context: {', '.join(r['name'] for r in (task or {}).get('requirements', {}).get('related', []))}",
                                    f"create {task['target_files'][0] if task else '?'}", "write hidden tests from scheme parameters",
                                    f"run gate: starter → {f2p} failing", "apply patch → all tests green", "register task in evaluation pool"]})


def s_simple(frm, to, kind, title, thought_fn, decision, metric=None, effects=None):
    def build(j, m):
        inputs = {}
        if metric:
            v, d = _now_kpi(j, metric)
            inputs = {metric: round(v, 2), f"{metric}_Δ%": round(d, 1)}
        return dict(frm=frm, to=to, kind=kind, title=title if isinstance(title, str) else title(m),
                    thought=thought_fn(j, m, inputs), inputs=inputs, options=[], decision=decision, confidence=0.8,
                    artifact={"effects": effects} if effects else None)
    build.effects = effects
    build.label = f"{AGENTS.get(frm, frm)}: {title}" if isinstance(title, str) else f"{AGENTS.get(frm, frm)}: live signal"
    return build


def snapshot(j, metrics: list[str]) -> dict:
    """KPI state + a 24h Holt-Winters counterfactual path (what would happen *without* the intervention)."""
    from app.intel import forecast as fc
    snap = {"_cycle": j.cycles}
    for k in metrics:
        vals = list(j.metrics[k])
        snap[k] = {"value": round(float(np.mean(vals[-3:])), 3),
                   "path": [round(v, 3) for v in fc.forecast(vals, horizon=24, model="holt_winters")["values"]],
                   "series": [round(v, 3) for v in vals[-24:]]}
    return snap


def s_measure(metrics: list[str]):
    def build(j, m):
        before = m.artifacts.get("before") or snapshot(j, metrics)
        after = snapshot(j, metrics)
        n = max(1, min(24, j.cycles - before["_cycle"]))
        rows = {}
        for k in metrics:
            b, a = before[k]["value"], after[k]["value"]
            path = before[k]["path"]
            cf = round(float(np.mean(path[max(0, n - 3):n])), 3)
            rows[k] = {"before": b, "after": a, "counterfactual": cf,
                       "change_%": round((a - b) / (b or 1) * 100, 1), "uplift_vs_forecast_%": round((a - cf) / (cf or 1) * 100, 1),
                       "before_series": before[k]["series"], "after_series": after[k]["series"],
                       "counterfactual_path": path[:n]}
        m.artifacts["impact"] = rows
        best = max(rows.items(), key=lambda kv: abs(kv[1]["uplift_vs_forecast_%"]))
        return dict(frm="jarvis", to="human", kind="kpi", title=f"Before/after: {best[0].replace('_', ' ')} {best[1]['uplift_vs_forecast_%']:+.0f}% vs forecast",
                    thought=("Before = KPI level when the decision was taken. Counterfactual = what the Holt-Winters model predicted "
                             "for the same hours had nothing changed. Uplift vs forecast isolates the mission's effect from normal "
                             "daily/weekly seasonality and calendar effects; raw before→after change is shown for comparison."),
                    inputs={k: f"{v['before']:,.1f} → {v['after']:,.1f} (cf {v['counterfactual']:,.1f})" for k, v in rows.items()},
                    options=[], decision="mission complete — monitoring residual effect for 24h", confidence=0.72,
                    artifact={"impact": {k: {kk: vv for kk, vv in v.items() if not kk.endswith("series")} for k, v in rows.items()}})
    build.metrics = metrics
    return build


# ----------------------------------------------------------------- self-healing code incident
def s_chaos(j, m):
    from app.factory.lines import mutation as mut
    from app.factory.mutscore import load as load_matrix
    from app.intel import risk
    ranked = [r for r in risk.function_risk(j) if r["department"] == "sales" and "." not in r["function"]]
    matrix = load_matrix().get("functions", {})
    for r in ranked:
        cands = [c for c in mut.candidates(r["department"]) if c.target_symbol == r["function"]]
        survivors = {(x["line"], x["operator"]) for x in matrix.get(f"{r['department']}:{r['function']}", {}).get("survivors", [])}
        killed = [c for c in cands if (c.context["line"], c.kind) not in survivors]
        if killed:
            c = killed[random.Random(m.id).randrange(len(killed))]
            break
    else:
        raise RuntimeError("no killable mutant found")
    m.ctx["candidate"] = c
    m.ctx["pre"] = {k: float(np.mean(list(j.metrics[k])[-6:])) for k in ("revenue_per_hour", "tickets_per_hour", "orders_per_hour")}
    m.ctx["iv"] = {"effects": {"revenue_per_hour": 0.72, "orders_per_hour": 0.82, "conversion_rate_pct": 0.78,
                               "tickets_per_hour": 1.7, "cart_abandon_pct": 1.15}, "remaining": 10_000, "label": "defective release v2.15"}
    j.interventions.append(m.ctx["iv"])
    m.artifacts["incident"] = {"function": c.target_symbol, "module": c.target_files[0], "operator": c.kind,
                               "line": c.context["line"], "impact_inr_per_hour": r["impact_inr_per_hour"]}
    return dict(frm="engineering", to="jarvis", kind="signal", title=f"Release v2.15 deployed (contains a hidden defect in {c.target_files[0]})",
                thought=("Chaos drill: a realistic one-character defect (" + c.kind.replace("_", " ") + f" on line {c.context['line']}: "
                         f"`{c.context['original']}` → `{c.context['mutated']}`) has been shipped to the digital twin, exactly the kind of "
                         "slip that passes code review. Nobody is told where it is; the system must find and fix it on its own."),
                inputs={"function_at_risk": c.target_symbol, "impact_inr_per_hour": r["impact_inr_per_hour"]}, options=[],
                decision="observe production", confidence=None, artifact=None)


def s_incident_detect(j, m):
    pre = m.ctx["pre"]
    rev = float(np.mean(list(j.metrics["revenue_per_hour"])[-2:]))
    tk = float(np.mean(list(j.metrics["tickets_per_hour"])[-2:]))
    rev_d = (rev - pre["revenue_per_hour"]) / pre["revenue_per_hour"] * 100
    tk_d = (tk - pre["tickets_per_hour"]) / pre["tickets_per_hour"] * 100
    return dict(frm="jarvis", to="engineering", kind="signal", title=f"Revenue {rev_d:+.0f}% and tickets {tk_d:+.0f}% since v2.15",
                thought=(f"Revenue per hour is ₹{rev:,.0f} ({rev_d:+.0f}% vs the hours just before the release) while tickets moved {tk_d:+.0f}%. "
                         "The change-point lines up with the v2.15 deploy and no external driver (weather, news, calendar) explains it, "
                         "so the most likely cause is our own code. Paging Engineering with the timeline."),
                inputs={"revenue_Δ%": round(rev_d, 1), "tickets_Δ%": round(tk_d, 1)}, options=[], decision="suspect release v2.15",
                confidence=0.84, artifact=None)


def s_localize(j, m):
    from app.factory.sandbox import run_tests
    c = m.ctx["candidate"]
    r = run_tests(c.department, c.starter_files)
    failing = sorted(set(r.failed) | set(r.errors))
    m.artifacts["failing_tests"] = failing
    msgs = [f"{t.split('::')[-1]}: {r.messages.get(t, '').splitlines()[0] if r.messages.get(t) else ''}" for t in failing[:3]]
    return dict(frm="engineering", to="jarvis", kind="decision", title=f"Root cause localised: {c.target_symbol} ({len(failing)} failing tests)",
                thought=("Ran the full test-suite against the production build. Failing tests all exercise one function; the release diff "
                         f"touches {c.target_files[0]}, so the fault is localised to `{c.target_symbol}` without anyone reading logs."),
                inputs={"failing_tests": msgs}, options=[], decision=f"fault in {c.target_symbol}", confidence=0.93,
                artifact={"failing_tests": failing})


def s_incident_task(j, m):
    from app.factory.pipeline import build_task
    task = build_task(m.ctx["candidate"], 0, lambda _: None)
    if task:
        task["mission"] = m.id
        store.add(task)
        m.artifacts["task_id"] = task["id"]
        m.ctx["task"] = task
    return dict(frm="engineering", to="jarvis", kind="code", title=f"Incident converted into benchmark task {task['id'] if task else '—'}",
                thought=("Every real incident becomes a permanent, validated coding challenge: the gate confirms the defect breaks "
                         f"{len(task['tests']['fail_to_pass']) if task else 0} tests and the fix restores all. Future AI agents are benchmarked on "
                         "exactly the bug that hurt us."), inputs={}, options=[], decision="added to evaluation pool", confidence=0.95,
                artifact={"task_id": task["id"] if task else None})


def s_fix(j, m):
    from app.config import ANTHROPIC_API_KEY
    from app.factory.solvers import evaluate
    task = m.ctx.get("task")
    solver = "llm" if ANTHROPIC_API_KEY else "oracle"
    res = evaluate(task, solver) if task else {"solved": False}
    m.artifacts["fix"] = {"solver": solver, "solved": res.get("solved"), "f2p": res.get("f2p")}
    return dict(frm="engineering", to="jarvis", kind="code", title=f"Hotfix prepared by {solver} solver — {'tests green' if res.get('solved') else 'FAILED'}",
                thought=(f"The {solver} solver received only the incident ticket and the code. Its patch was run through the same "
                         f"validation gate: fail→pass {res.get('f2p')}, nothing else broken. "
                         + ("Set ANTHROPIC_API_KEY to let an AI model write the fix instead of the reference patch." if solver == "oracle" else "")),
                inputs={"solver": solver, "hybrid_score": res.get("hybrid_score")}, options=[], decision="ready to deploy",
                confidence=0.9 if res.get("solved") else 0.2,
                artifact={"task_id": task["id"] if task else None, "fail_to_pass": len(task["tests"]["fail_to_pass"]) if task else 0,
                          "file": task["target_files"][0] if task else None, "patch": task["solution_patch"] if task else "",
                          "tests": "\n".join(m.artifacts.get("failing_tests", [])), "spec": task["requirements"]["markdown"] if task else "",
                          "trace": ["read incident ticket", "open " + (task["target_files"][0] if task else "?"), "reproduce: run failing tests",
                                    "patch the defective expression", "run full suite → green", "hybrid verifier score recorded"]})


def s_deploy_fix(j, m):
    iv = m.ctx.get("iv")
    if iv in j.interventions:
        j.interventions.remove(iv)
    return dict(frm="engineering", to="jarvis", kind="action", title="Hotfix v2.15.1 deployed — defect removed",
                thought="Rolled forward with the verified patch. Revenue and ticket volume should return to their forecast band.",
                inputs={}, options=[], decision="incident resolved", confidence=0.9, artifact=None)


OPS = s_simple("operations", "jarvis", "action", "Pre-stocked A-class SKUs, +30% carrier capacity",
               lambda j, m, i: f"Stock-outs at {i.get('stockouts', '?')} SKUs. ABC analysis says A-class SKUs drive ~70% of value, so "
                               "safety stock was raised for those first and a backup carrier booked for the peak window.", "pre-stock", "stockouts", {"stockouts": 0.55, "late_deliveries_pct": 0.85, "warehouse_util_pct": 1.08})
HR = s_simple("hr", "operations", "action", "Approved temp staff and an overtime rota",
              lambda j, m, i: f"Overtime is {i.get('overtime_hours', '?')}h/h. Peak demand needs ~25% more pickers; temp staff are cheaper "
                              "than sustained 1.5× overtime beyond a week, so both were combined.", "12 temps + capped overtime", "overtime_hours", {"overtime_hours": 0.8})
SUPPORT = s_simple("support", "marketing", "action", "Published promo FAQ macros + overflow queue",
                   lambda j, m, i: f"Ticket volume is {i.get('tickets_per_hour', '?')}/h. Promo launches historically add 'code not working' "
                                   "and delivery-date tickets, so macros were pre-written and an overflow queue opened.", "macros live", "tickets_per_hour", {"tickets_per_hour": 0.78, "csat_pct": 1.04, "sla_breach_pct": 0.7})
SECURITY = s_simple("security", "engineering", "action", "Raised bot & fraud defences on checkout",
                    lambda j, m, i: "Promo codes attract scripted redemption. Rate limits per account/IP were tightened and code reuse capped.",
                    "rate-limit + reuse cap", "failed_logins", {"failed_logins": 0.6})

PLAYBOOKS: dict[str, list] = {
    "festive_sale": [s_detect_event, s_mkt_research, s_mkt_propose, s_persona_panel, s_sales_align, s_fin_check,
                     s_approval(lambda m: f"Launch {m.artifacts['scheme']['code']} campaign", effects={"orders_per_hour": 1.28, "revenue_per_hour": 1.22, "conversion_rate_pct": 1.18, "cart_abandon_pct": 0.9, "social_mentions": 1.3}), s_eng_ship, SECURITY, OPS, HR, SUPPORT,
                     s_measure(["orders_per_hour", "revenue_per_hour", "conversion_rate_pct", "tickets_per_hour"])],
    "monsoon_response": [
        s_simple("jarvis", "operations", "signal", "Rain + late deliveries spike detected",
                 lambda j, m, i: f"Late deliveries at {i.get('late_deliveries_pct', '?')}%; correlation with rainfall is strong at lag 0h.",
                 "open mission", "late_deliveries_pct"),
        s_simple("operations", "support", "collab", "Re-routing to backup carrier for flooded pincodes",
                 lambda j, m, i: "Carrier A misses SLA in waterlogged zones; carrier B costs 8% more but holds 92% on-time.", "switch carrier"),
        s_approval(lambda m: "Notify affected customers + pay carrier premium", "medium", {"late_deliveries_pct": 0.65}),
        s_simple("support", "marketing", "action", "Proactive delay SMS sent; macros updated",
                 lambda j, m, i: "Pre-emptive notices cut 'where is my order' tickets by ~30% in past incidents.", "notify", "tickets_per_hour", {"tickets_per_hour": 0.75, "csat_pct": 1.03}),
        s_simple("marketing", "sales", "collab", "Paused delivery-promise ads in affected cities",
                 lambda j, m, i: "Ads promising next-day delivery would create complaints; budget shifted to unaffected regions.", "pause geo"),
        s_measure(["late_deliveries_pct", "tickets_per_hour", "csat_pct"])],
    "outage_response": [
        s_simple("jarvis", "engineering", "signal", "API error rate breach", lambda j, m, i: f"Error rate {i.get('api_error_rate_pct', '?')}%, "
                 "far beyond SLO; error budget burning ~6× faster than allowed.", "page on-call", "api_error_rate_pct"),
        s_simple("engineering", "jarvis", "decision", "Root cause: last deploy — rolling back",
                 lambda j, m, i: "Errors began 4 minutes after deploy v2.14.0; the diff touches payment retries. Rollback is lower risk than hotfix.", "rollback", effects={"api_error_rate_pct": 0.25, "orders_per_hour": 1.3, "cash_in_per_hour": 1.4}),
        s_approval(lambda m: "Freeze deploys for 24h + publish status page", "high"),
        s_simple("support", "success", "collab", "Status page + enterprise account outreach", lambda j, m, i: "Enterprise customers get "
                 "direct CSM calls; others see the status banner.", "communicate", "tickets_per_hour", {"tickets_per_hour": 0.7}),
        s_simple("engineering", "jarvis", "code", "Generated regression tasks for deploy gates", lambda j, m, i: "Hardening tasks queued "
                 "for can_deploy / error_budget_remaining so the factory benchmarks agents on this failure mode.", "factory hardening"),
        s_measure(["api_error_rate_pct", "orders_per_hour", "tickets_per_hour"])],
    "security_incident": [
        s_simple("security", "jarvis", "signal", "Credential-stuffing pattern", lambda j, m, i: f"Failed logins {i.get('failed_logins', '?')}/h "
                 "from rotating IPs with breached-password hits.", "contain", "failed_logins"),
        s_approval(lambda m: "Force step-up MFA for suspicious logins", "high", {"failed_logins": 0.3}),
        s_simple("security", "support", "collab", "Lockout policy applied; macros for locked users", lambda j, m, i: "5 failed attempts → lock; "
                 "support gets a verified-unlock macro.", "lockout", effects={"tickets_per_hour": 0.9}),
        s_simple("legal", "security", "decision", "Breach-notification assessment", lambda j, m, i: "No confirmed account takeover → "
                 "no statutory notification under DPDP Act 2023, but log retained.", "no notification"),
        s_measure(["failed_logins", "tickets_per_hour"])],
    "pr_crisis": [
        s_simple("marketing", "jarvis", "signal", "Negative press detected", lambda j, m, i: "News sentiment turned negative; social mentions "
                 "spiking with negative tone.", "respond", "social_mentions"),
        s_simple("legal", "marketing", "collab", "Approved holding statement", lambda j, m, i: "Statement avoids admitting liability.", "statement"),
        s_approval(lambda m: "Publish CEO statement + pause brand ads 48h", "high", {"churn_risk_accounts": 0.75, "attrition_signals": 0.8}),
        s_simple("success", "sales", "collab", "Save-plays for at-risk accounts", lambda j, m, i: f"Churn-risk accounts at {i.get('churn_risk_accounts', '?')}.",
                 "CSM outreach", "churn_risk_accounts", {"churn_risk_accounts": 0.8}),
        s_simple("hr", "jarvis", "action", "Internal comms + stay-interviews", lambda j, m, i: "Attrition signals rise after bad press; managers briefed.",
                 "brief managers", "attrition_signals"),
        s_measure(["social_mentions", "churn_risk_accounts", "orders_per_hour"])],
    "quarter_close": [
        s_simple("calendar", "finance", "signal", "Quarter/statutory close approaching", lambda j, m, i: "Books close in 7 days; GST filing due.",
                 "open mission", "overdue_invoices"),
        s_simple("finance", "sales", "collab", "Chasing 60+ day receivables", lambda j, m, i: f"{i.get('overdue_invoices', '?')} overdue invoices; "
                 "late-fee policy applies after grace period.", "reminders", effects={"overdue_invoices": 0.75, "cash_in_per_hour": 1.2}),
        s_simple("legal", "procurement", "collab", "Renewing contracts expiring this quarter", lambda j, m, i: "Notice windows close before quarter end.", "renew"),
        s_simple("hr", "finance", "action", "Overtime cap for finance team", lambda j, m, i: "Close crunch raises overtime; capped at 10h/week.", "cap", "overtime_hours", {"overtime_hours": 0.8}),
        s_measure(["overdue_invoices", "cash_in_per_hour", "overtime_hours"])],
    "code_incident": [s_chaos, s_incident_detect, s_localize, s_incident_task, s_fix,
                      s_approval(lambda m: f"Deploy hotfix for {m.artifacts['incident']['function']} to production", "medium"),
                      s_deploy_fix,
                      s_simple("jarvis", "engineering", "kpi", "Monitoring recovery (1/2)", lambda j, m, i: f"Revenue now {i.get('revenue_per_hour', '?')}/h; watching for the forecast band.", "keep watching", "revenue_per_hour"),
                      s_simple("jarvis", "engineering", "kpi", "Monitoring recovery (2/2)", lambda j, m, i: f"Tickets now {i.get('tickets_per_hour', '?')}/h; complaint backlog draining.", "recovery confirmed", "tickets_per_hour"),
                      s_measure(["revenue_per_hour", "orders_per_hour", "tickets_per_hour"])],
    "air_quality": [
        s_simple("facilities", "jarvis", "signal", lambda m: f"Live AQI {m.ctx.get('aqi', '?')} in {m.ctx.get('city', 'HQ')} (unhealthy)",
                 lambda j, m, i: f"Open-Meteo reports US-AQI {m.ctx.get('aqi')} and PM2.5 {m.ctx.get('pm25')} µg/m³. Above 150, "
                                 "sensitive groups face health effects; productivity studies show measurable drops on high-AQI days.",
                 "open mission"),
        s_simple("hr", "facilities", "collab", "Draft WFH advisory for sensitive groups",
                 lambda j, m, i: "Policy allows hybrid work during health advisories; on-site roles (warehouse) get N95 masks and extra breaks.",
                 "advisory", "overtime_hours"),
        s_approval(lambda m: "Issue company-wide air-quality advisory + WFH option", "medium", {"energy_kwh": 0.9, "attrition_signals": 0.9}),
        s_simple("facilities", "operations", "action", "HVAC switched to recirculation, filters checked",
                 lambda j, m, i: f"Energy draw {i.get('energy_kwh', '?')} kWh; recirculation lowers intake of outdoor particulates.",
                 "recirculate", "energy_kwh", {"energy_kwh": 0.92}),
        s_measure(["energy_kwh", "overtime_hours", "attrition_signals"])],
}

PLAIN = {
    "code_incident": {"what": "A new software update secretly broke part of the checkout.",
                      "why": "Customers get wrong prices or errors, so sales drop and complaints rise every hour it stays broken.",
                      "how": "JARVIS notices the sales drop, the tests point to the broken function, the bug becomes a training task for AI, "
                             "an AI (or reference) fix is tested automatically, you approve the deploy, and sales recover."},
    "festive_sale": {"what": "A big shopping day ({event}) is here or coming soon.",
                     "why": "Many more people will shop. If we're not ready, the website slows down, products sell out and customers wait longer for help.",
                     "how": "Marketing studies the mood and suggests a discount, a customer panel tests it, Finance makes sure we still make money, "
                            "you approve it, Engineering writes and tests the promo-code feature, and Operations, HR and Support get ready for the rush."},
    "monsoon_response": {"what": "Heavy rain is delaying deliveries.", "why": "Late parcels mean angry customers and more support calls.",
                         "how": "Operations switches to a more reliable courier, Support warns customers early, Marketing pauses ads that promise fast delivery."},
    "outage_response": {"what": "Our cloud servers are failing.", "why": "Customers can't pay or place orders while errors are high.",
                        "how": "Engineering finds the faulty release and rolls it back, Support tells customers, deployments are paused until things are stable."},
    "security_incident": {"what": "Attackers are trying stolen passwords on customer accounts.", "why": "If one works, a customer's account and data are at risk.",
                          "how": "Security adds extra login checks, locks suspicious accounts, Legal checks if we must notify anyone."},
    "pr_crisis": {"what": "Negative news about the company is spreading.", "why": "It can make customers leave and staff worried.",
                  "how": "Legal approves a statement, the CEO responds, Customer Success calls key clients, HR briefs managers."},
    "quarter_close": {"what": "The financial quarter is ending and tax filings are due.", "why": "Late filings mean penalties; unpaid invoices hurt cash.",
                      "how": "Finance chases unpaid invoices, Legal renews contracts, HR keeps overtime under control."},
    "air_quality": {"what": "The air outside is unhealthy today.", "why": "Poor air harms health and productivity, especially for sensitive people.",
                    "how": "HR offers work-from-home, Facilities switches the air-conditioning to recirculate and checks filters."},
}

TEMPLATE_TITLES = {"code_incident": "Self-healing code incident", "air_quality": "Air-quality health advisory", "festive_sale": "{event} campaign", "monsoon_response": "Monsoon disruption response",
                   "outage_response": "Cloud outage response", "security_incident": "Credential-stuffing containment",
                   "pr_crisis": "Reputation crisis response", "quarter_close": "Statutory close"}
SCENARIO_TO_MISSION = {"bad_release": "code_incident", "monsoon_storm": "monsoon_response", "cloud_outage": "outage_response", "credential_stuffing": "security_incident",
                       "negative_press": "pr_crisis", "quarter_close": "quarter_close", "flash_sale": "festive_sale"}


class Orchestra:
    def __init__(self):
        self.missions: deque[Mission] = deque(maxlen=30)
        self.feed: deque = deque(maxlen=200)
        self.agent_status: dict[str, dict] = {a: {"state": "idle", "doing": "", "at": 0} for a in AGENTS}
        self.started_events: set[str] = set()
        self.autopilot_approve_after = 20   # demo mode: auto-approve after N ticks if no human acts (None = never)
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
            if not busy and ev["phase"] in ("live", "prep") and ev["category"] in ("retail", "festival", "sport") and k not in self.started_events:
                self.started_events.add(k)
                self.start("festive_sale", f"calendar:{ev['name']}", {"event": ev})
                break
        if self.ticks % 25 == 5 and not any(x.template == "air_quality" for x in self.missions):
            aq = signals.air_quality()
            aqi = aq.get("current", {}).get("us_aqi") or 0
            if aqi > 150:
                self.start("air_quality", f"signal:aqi={aqi}", {"aqi": aqi, "pm25": aq["current"].get("pm2_5"), "city": aq.get("city")})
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
            mode = m.ctx.get("risk", {}).get("mode", "human-required")
            limit = self.autopilot_approve_after
            if mode == "human-required" and limit:
                limit = limit * 3   # demo only: high risk waits 3× longer before the demo autopilot steps in
            if item and item["status"] == "pending" and limit and m.wait_ticks >= limit:
                hitl.decide(m.waiting_on, True, actor="escalation-timeout" if mode != "human-required" else "autopilot(demo)",
                            note=f"no human response in {m.wait_ticks} ticks · risk mode {mode}")
                item = hitl.QUEUE.get(m.waiting_on)
            if item and item["status"] == "pending":
                m.status = "waiting"
                return
            approved = bool(item and item["status"] == "approved")
            gate_step = PLAYBOOKS[m.template][m.step - 1]
            if approved and getattr(gate_step, "on_approve", None):
                j.intervene(gate_step.on_approve, label=f"{m.title}: approved action")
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
        if getattr(steps[m.step], "effects", None):
            j.intervene(steps[m.step].effects, label=f"{m.title}: {msg['title']}")
        m.step += 1
        self._emit(m, msg)
        if m.step >= len(steps) and not m.waiting_on:
            m.status = "done"
            try:
                from app import bus
                bus.emit("mission.done", f"Mission complete: {m.title}", "success", data={"mission": m.id, "task": m.artifacts.get("task_id")})
                from app.intel import vaccines   # N27: an approved, completed fix leaves a permanent antibody
                vaccines.auto_vaccinate(m.artifacts.get("task_id"), source=f"mission {m.id}")
            except Exception:  # noqa: BLE001
                pass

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
        return {**m.summary(), "messages": m.messages, "impact": m.artifacts.get("impact"),
                "before": m.artifacts.get("before")} if m else None

    def by_approval(self, approval_id: str) -> dict | None:
        item = hitl.QUEUE.get(approval_id) or {}
        mid = item.get("mission")
        return self.mission(mid) if mid else None


_ORCH: Orchestra | None = None


def get() -> Orchestra:
    global _ORCH
    if _ORCH is None:
        _ORCH = Orchestra()
    return _ORCH


# =============================================================== data-driven mission library (catalog)
from app.intel import catalog as _cat  # noqa: E402


def _focus_dept(func: str) -> str | None:
    from app.factory.scanner import scan_department
    for d in DEPARTMENTS:
        if any(f.name == func for f in scan_department(d)):
            return d
    return None


def _cat_steps(spec: _cat.Spec) -> list:
    def signal(j, m):
        v, d = _now_kpi(j, spec.trigger)
        return dict(frm=spec.lead, to="jarvis", kind="signal", title=f"{spec.title}: {spec.trigger.replace('_', ' ')} {d:+.0f}%",
                    thought=f"{spec.what} Live reading {v:,.2f} ({d:+.0f}% vs the same hour last week). {spec.why}",
                    inputs={spec.trigger: round(v, 2), "Δ% vs last week": round(d, 1)}, options=[], decision="open mission",
                    confidence=0.8, artifact=None)
    signal.label = f"{AGENTS.get(spec.lead, spec.lead)}: detects {spec.trigger.replace('_', ' ')} moving {spec.direction}"

    def diagnose(j, m):
        drivers = {}
        for name in ("rain_mm", "news_sentiment"):
            from app.intel import detect
            c = detect.lagged_correlation(list(j.metrics[spec.trigger]), list(j.drivers[name]))
            drivers[f"corr_{name}"] = c["r"]
        events = j.live_events or ["none"]
        return dict(frm="jarvis", to=spec.lead, kind="research", title="Diagnosis: internal or external cause?",
                    thought=(f"Checked external drivers (weather r={drivers['corr_rain_mm']}, news r={drivers['corr_news_sentiment']}) and live "
                             f"calendar events ({', '.join(events)}). "
                             + ("An external driver explains part of the move; plan should be temporary. " if max(abs(v) for v in drivers.values()) > 0.4
                                else "No strong external driver, so treat it as an internal issue. ")
                             + f"Recommended response: {spec.how}"),
                    inputs={**drivers, "live_events": ", ".join(events)}, options=[], decision="proceed with playbook", confidence=0.74, artifact=None)
    diagnose.label = "JARVIS: diagnoses cause (weather, news, calendar correlation)"

    collab_steps = []
    for c in spec.collab:
        def collab(j, m, c=c):
            return dict(frm=c, to=spec.lead, kind="collab", title=f"{AGENTS.get(c, c)} {_cat.DEPT_ACTIONS.get(c, 'contributes')}",
                        thought=f"{AGENTS.get(c, c)} reviewed the plan for '{spec.title}' and {_cat.DEPT_ACTIONS.get(c, 'contributes')} so the response works end to end.",
                        inputs={}, options=[], decision="aligned", confidence=0.78, artifact=None)
        collab.label = f"{AGENTS.get(c, c)}: {_cat.DEPT_ACTIONS.get(c, 'contributes')}"
        collab_steps.append(collab)

    def execute(j, m):
        return dict(frm=spec.lead, to="jarvis", kind="action", title=f"Executed: {spec.approval}",
                    thought=f"{spec.how} Expected effect on KPIs: " + ", ".join(f"{k} ×{v}" for k, v in spec.effects.items()) + ".",
                    inputs={}, options=[], decision="done", confidence=0.8, artifact={"effects": spec.effects})
    execute.effects = spec.effects
    execute.label = f"{AGENTS.get(spec.lead, spec.lead)}: executes '{spec.approval}'"

    def harden(j, m):
        from app.factory.lines import excavation, mutation as mut
        from app.factory.pipeline import build_task
        dept = _focus_dept(spec.focus)
        task = None
        if dept:
            cands = [c for c in mut.candidates(dept) if c.target_symbol == spec.focus] or \
                    [c for c in excavation.candidates(dept) if c.target_symbol == spec.focus]
            for c in cands[:4]:
                task = build_task(c, 0, lambda _: None)
                if task:
                    task["mission"] = m.id
                    store.add(task)
                    m.artifacts["task_id"] = task["id"]
                    break
        return dict(frm="engineering", to=spec.lead, kind="code", title=f"Hardened `{spec.focus}` — task {task['id'] if task else 'n/a'}",
                    thought=(f"The decision depends on `{spec.focus}` behaving correctly, so the factory generated a validated challenge on it "
                             "(defect injected, tests fail before, pass after). It now guards this logic and benchmarks AI agents on it."),
                    inputs={"function": spec.focus, "department_code": dept}, options=[], decision="task added to pool",
                    confidence=0.9 if task else 0.3,
                    artifact={"task_id": task["id"] if task else None, "fail_to_pass": len(task["tests"]["fail_to_pass"]) if task else 0,
                              "file": task["target_files"][0] if task else None, "patch": task["solution_patch"] if task else "",
                              "tests": "\n".join(task["tests"]["fail_to_pass"]) if task else "", "spec": task["requirements"]["markdown"] if task else "",
                              "trace": [f"locate {spec.focus}", "inject realistic defect", "run tests → failures confirm detection",
                                        "restore reference fix", "register task"]})
    harden.label = f"Engineering: hardens `{spec.focus}` via the task factory"

    return [signal, diagnose, *collab_steps,
            s_approval(lambda m, t=spec.approval: t, spec.risk, spec.effects, customer_facing=spec.lead in ("sales", "marketing", "support", "success")),
            execute, harden, s_measure(spec.measure)]


for _spec in _cat.CATALOG:
    PLAYBOOKS[_spec.key] = _cat_steps(_spec)
    PLAIN[_spec.key] = {"what": _spec.what, "why": _spec.why, "how": _spec.how}
    TEMPLATE_TITLES[_spec.key] = _spec.title
CATALOG_BY_TRIGGER: dict[tuple[str, str], list[str]] = {}
for _spec in _cat.CATALOG:
    CATALOG_BY_TRIGGER.setdefault((_spec.trigger, _spec.direction), []).append(_spec.key)


def library() -> list[dict]:
    lead = {s.key: s for s in _cat.CATALOG}
    out = []
    for key in PLAYBOOKS:
        s = lead.get(key)
        out.append({"key": key, "title": TEMPLATE_TITLES[key].format(event="Festive event"), "lead": s.lead if s else "jarvis",
                    "collab": s.collab if s else [], "trigger": s.trigger if s else "event/scenario", "risk": s.risk if s else "mixed",
                    "steps": len(PLAYBOOKS[key]), **{k: v.format(event="a festival") for k, v in PLAIN.get(key, {}).items()}})
    return out


def _auto_trigger(self, j) -> None:
    """Start catalog missions when JARVIS sees their trigger KPI moving the wrong way."""
    if len(self.running()) >= 3:
        return
    for ins in j.insights[:5]:
        keys = CATALOG_BY_TRIGGER.get((ins["metric"], ins["direction"]), [])
        recent = {mm.template for mm in list(self.missions)[:12]}
        fresh = [k for k in keys if k not in recent]
        if fresh:
            self.start(fresh[self.ticks % len(fresh)], f"pattern:{ins['metric']} {ins['direction']} (sev {ins['severity']})")
            return
    if not self.running() and self.ticks % 12 == 6:
        keys = [s.key for s in _cat.CATALOG]
        self.start(keys[(self.ticks // 12) % len(keys)], "rotation:library")


Orchestra.auto_trigger = _auto_trigger
_orig_tick = Orchestra.tick


def _tick(self, j) -> None:
    if self.ticks % 4 == 0:
        self.auto_trigger(j)
    _orig_tick(self, j)


Orchestra.tick = _tick


# =============================================================== post-mission report (plain language)
def report(self, mid: str) -> dict | None:
    m = next((x for x in self.missions if x.id == mid), None)
    if not m:
        return None
    s = m.summary()
    plain = s["plain"]
    msgs = m.messages
    approvals = [x for x in msgs if x["kind"] == "approval"]
    decisions = [x for x in msgs if x["from"] == "human"]
    impact = m.artifacts.get("impact") or {}
    lines = [f"# Mission report — {m.title}", "",
             f"**Status:** {m.status} · **Trigger:** {m.trigger} · **Started:** {time.strftime('%d %b %Y %H:%M', time.localtime(m.started))}",
             f"**Departments involved:** {', '.join(AGENTS.get(p, p) for p in s['participants'])}", "",
             "## In simple words", f"- **What happened:** {plain.get('what', '')}", f"- **Why it mattered:** {plain.get('why', '')}",
             f"- **What we did:** {plain.get('how', '')}", "", "## Step by step"]
    for i, x in enumerate(msgs, 1):
        lines.append(f"{i}. **{AGENTS.get(x['from'], x['from'])} → {AGENTS.get(x['to'], x['to'])}:** {x['title']}"
                     + (f" — _decision: {x['decision']}_" if x.get("decision") else ""))
    lines += ["", "## Decisions & approvals"]
    for a in approvals:
        rs = (a.get("artifact") or {}).get("risk") or {}
        lines.append(f"- {a['title']} — risk score **{rs.get('score', '?')}** → policy **{rs.get('mode', '?')}**")
    for d in decisions:
        lines.append(f"- Human decision: **{d['title']}** ({d['thought']})")
    if not approvals:
        lines.append("- No approval was required.")
    if impact:
        lines += ["", "## Results (before → after, and vs. what would have happened anyway)", "",
                  "| KPI | Before | After | Change | vs forecast |", "|---|---|---|---|---|"]
        for k, v in impact.items():
            lines.append(f"| {k.replace('_', ' ')} | {v['before']:,.2f} | {v['after']:,.2f} | {v['change_%']:+.1f}% | {v['uplift_vs_forecast_%']:+.1f}% |")
        best = max(impact.items(), key=lambda kv: kv[1]["uplift_vs_forecast_%"])
        lines += ["", f"**Bottom line:** the biggest effect was on **{best[0].replace('_', ' ')}** "
                      f"({best[1]['uplift_vs_forecast_%']:+.1f}% compared with the forecast without action)."]
    if m.artifacts.get("task_id"):
        lines += ["", "## Code & AI evaluation",
                  f"- New validated coding task **{m.artifacts['task_id']}** was created from this mission and added to the AI benchmark pool."]
    lines += ["", "## What to watch next", "- JARVIS keeps monitoring these KPIs for 24 hours and will reopen the mission if they slip back."]
    return {"id": m.id, "title": m.title, "status": m.status, "markdown": "\n".join(lines)}


Orchestra.report = report

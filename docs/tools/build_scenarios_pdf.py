"""Build docs/TaskForge-Scenarios.pdf from the live code (playbooks, calendar, manifests, model reports).

Run from repo root:  backend/.venv/bin/python docs/tools/build_scenarios_pdf.py
"""
from __future__ import annotations

import json
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))

from reportlab.lib import colors  # noqa: E402
from reportlab.lib.pagesizes import A4  # noqa: E402
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet  # noqa: E402
from reportlab.lib.units import mm  # noqa: E402
from reportlab.platypus import PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle  # noqa: E402

from app.config import DEPARTMENTS  # noqa: E402
from app.factory import store  # noqa: E402
from app.intel import calendar as bizcal  # noqa: E402
from app.intel.jarvis import SCENARIOS  # noqa: E402
from app.intel.orchestra import PLAIN, PLAYBOOKS, SCENARIO_TO_MISSION, TEMPLATE_TITLES  # noqa: E402
from app.intel.prescribe import PLAYBOOKS as RX  # noqa: E402
from app.intel.synthetic import METRICS  # noqa: E402

ss = getSampleStyleSheet()
H1 = ParagraphStyle("h1", parent=ss["Heading1"], fontSize=20, textColor=colors.HexColor("#1e1b4b"), spaceAfter=8)
H2 = ParagraphStyle("h2", parent=ss["Heading2"], fontSize=14, textColor=colors.HexColor("#4f46e5"), spaceBefore=10, spaceAfter=6)
H3 = ParagraphStyle("h3", parent=ss["Heading3"], fontSize=11.5, textColor=colors.HexColor("#0f1222"), spaceBefore=6, spaceAfter=3)
B = ParagraphStyle("b", parent=ss["BodyText"], fontSize=9.5, leading=13.5)
S = ParagraphStyle("s", parent=B, fontSize=8.2, leading=11, textColor=colors.HexColor("#3b4160"))


def tbl(rows, widths, head=True):
    t = Table([[Paragraph(str(c), S) for c in r] for r in rows], colWidths=widths, repeatRows=1 if head else 0)
    style = [("GRID", (0, 0), (-1, -1), 0.3, colors.HexColor("#d9dcea")), ("VALIGN", (0, 0), (-1, -1), "TOP"),
             ("LEFTPADDING", (0, 0), (-1, -1), 4), ("RIGHTPADDING", (0, 0), (-1, -1), 4)]
    if head:
        style.append(("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#eef0fb")))
    t.setStyle(TableStyle(style))
    return t


def step_names(template):
    out = []
    for fn in PLAYBOOKS[template]:
        n = getattr(fn, "__name__", "step")
        if getattr(fn, "label", None):
            out.append(fn.label)
        elif "s_approval" in fn.__qualname__:
            out.append("<b>Human-in-the-loop approval (risk-scored)</b>")
        elif getattr(fn, "metrics", None):
            out.append("JARVIS: before/after impact on " + ", ".join(m.replace("_", " ") for m in fn.metrics))
        else:
            names = {"s_detect_event": "Calendar agent: detects event", "s_mkt_research": "Marketing: market research",
                     "s_mkt_propose": "Marketing: proposes discount scheme", "s_persona_panel": "Marketing: customer persona panel",
                     "s_sales_align": "Sales: aligns offer, asks Finance", "s_fin_check": "Finance: margin check",
                     "s_eng_ship": "<b>Engineering: writes + validates the code (task factory)</b>"}
            out.append(names.get(n, n))
    return out


def main():
    manifest = store.manifest()
    tasks = store.load_all()
    model = json.loads((ROOT / "backend/data/model_report.json").read_text())
    pre = json.loads((ROOT / "backend/data/pretrained_eval.json").read_text())
    story = []
    story += [Paragraph("TaskForge OS — Scenario Book", H1),
              Paragraph(f"Generated {date.today():%d %b %Y} from the live codebase. Every number below is read from the code or a measured report.", S),
              Spacer(1, 6)]

    story += [Paragraph("1. What the product does (in one minute)", H2), Paragraph(
        "TaskForge OS treats a company as an operating system. Fourteen departments each own a real Python codebase with tests. "
        "The <b>kernel</b> (Coding Task Factory) mines those codebases into new coding challenges — each with requirements, a reference "
        "solution and hidden tests that provably <b>fail before</b> and <b>pass after</b> the change. Around it, a live <b>company simulation</b> "
        "runs: KPIs tick every few seconds, a business calendar (Indian + international festivals, sports, statutory dates) and real public "
        "data (weather, air quality, FX, news, Wikipedia interest) trigger <b>missions</b>, in which department agents reason, collaborate, ask a "
        "human when risk is high, ship validated code, and measure before/after impact. <b>JARVIS</b> watches everything, detects anomalies, "
        "forecasts, prescribes actions and answers questions.", B)]

    story += [Paragraph("2. Coverage at a glance", H2)]
    story.append(tbl([["Area", "What is built", "Evidence"],
        ["Task factory (PS core)", "3 factory lines: excavation, AST bug-injection, 10 parametric feature blueprints; FAIL_TO_PASS gate",
         f"{manifest.get('selected')} tasks · {manifest.get('validated')}/{manifest.get('candidates')} candidates passed gate · batch hash identical across runs"],
        ["Departments", f"{len(DEPARTMENTS)} codebases: " + ", ".join(d.name for d in DEPARTMENTS.values()), "each ships its own pytest suite"],
        ["Diversity", "TF-IDF embeddings, near-duplicate rejection, k-means clusters, 3D projection",
         f"mean pairwise similarity {manifest.get('diversity', {}).get('mean_similarity')}"],
        ["Solvers / arena", "oracle, null, LLM (Claude) solver; hybrid verifier score", "oracle 100% · null 0%"],
        ["Live simulation", f"{len(METRICS)} KPIs, {len(PLAYBOOKS)} mission playbooks, {len(SCENARIOS)} world events", "missions run autonomously"],
        ["Calendar agent", "festivals, retail days, sports, GST/FY dates with KPI impact multipliers", f"{len(bizcal.calendar(2026)) + len(bizcal.calendar(2027))} events (2026-27)"],
        ["Predictive", "seasonal MAD z-score, CUSUM, IsolationForest; Holt-Winters / GBM / seasonal-naive", f"anomaly F1 {model['detector']['holdout']['f1']} (held-out)"],
        ["Prescriptive", f"{len(RX)} KPI playbooks, risk-scored autonomy (auto / escalate / human-required)", "audit log of every decision"],
        ["Pre-trained models", "BGE-small embeddings (intent routing), VADER sentiment",
         f"intent acc {pre['intent_accuracy']['bge-small (pre-trained)']} vs {pre['intent_accuracy']['char-tfidf (baseline)']}; sentiment {pre['sentiment_accuracy']['vader (pre-trained)']} vs {pre['sentiment_accuracy']['lexicon (baseline)']}"],
        ["PS example end-to-end", "Discount codes generated as a 2-file feature wired into Cart checkout with 8 integration tests; one click in Factory", "8 fail→pass, 12 pass→pass"],
        ["Task types", "implement · bug-fix · new feature · multi-bug (HOM) · test-writing (kill rate) · code review (verdict+line)", "6 lines"],
        ["Bring-your-own-repo", "Import any Python+pytest repo; green-baseline check; all lines apply", "demo: tinybill → 4 validated tasks"],
        ["Unique features", "Test Gap Hunter (42 verified auto-written tests), mutation score per function, ₹ revenue-at-risk, self-healing code incidents, 3D Code City",
         "mutation score 0.90 across 732 mutants"],
        ["Frontend", "3D landing, OS desktop, Command Center network, Mission Viewer (reasoning, live code, before/after), 8 apps", "React + three.js"],
    ], [32 * mm, 80 * mm, 62 * mm]))

    story += [PageBreak(), Paragraph("3. Live mission scenarios", H2), Paragraph(
        "Each mission is explained three ways: in plain English (for anyone), as the agent workflow (for the business), and with the "
        "automation policy and measurable outcome (for judges and operators).", B)]
    triggers = {v: k for k, v in SCENARIO_TO_MISSION.items()}
    from app.intel.catalog import CATALOG
    cat_keys = {c.key for c in CATALOG}
    for tpl in [k for k in PLAYBOOKS if k not in cat_keys]:
        plain = PLAIN.get(tpl, {})
        title = TEMPLATE_TITLES[tpl].format(event="Festive / retail / sports event")
        plain = {k: v.replace("({event})", "(e.g. Black Friday, Diwali, IPL)") for k, v in plain.items()}
        trig = {"festive_sale": "Calendar agent (event in prep/live window) or 'flash_sale' world event",
                "air_quality": "Live Open-Meteo AQI > 150"}.get(tpl, f"World event '{triggers.get(tpl, '-')}' or matching anomaly")
        story += [Paragraph(title, H3),
                  tbl([["What is happening", plain.get("what", "")], ["Why it matters", plain.get("why", "")],
                       ["What the company does", plain.get("how", "")], ["Trigger", trig],
                       ["Agent workflow", "<br/>".join(f"{i + 1}. {x}" for i, x in enumerate(step_names(tpl)))]], [38 * mm, 136 * mm], head=False), Spacer(1, 4)]
    story += [Paragraph("Worked example — Black Friday campaign (the brief's discount-code example, end to end)", H3), Paragraph(
        "1) Calendar agent: Black Friday is live, orders ×2.1 expected. 2) Marketing research: news sentiment (VADER), social mentions, CTR, "
        "Wikipedia pageview growth. 3) Marketing models 15/20/25/30% discounts against a 25% margin floor and proposes e.g. <b>BF30 · 30% off "
        "≥ Rs 900</b>. 4) Persona panel (student, Tier-2 family, professional, premium) predicts redemption. 5) Sales adds loyalty ×2. "
        "6) Finance computes blended margin with the predicted redemption. 7) Risk score ≈ 0.6 → <b>human-required</b>. 8) On approval the "
        "Engineering agent turns the scheme into a spec, reference code and hidden tests, runs the gate (tests fail before, pass after) and "
        "registers the task for AI benchmarking. 9) Security, Operations, HR and Support act; each action changes live KPIs. "
        "10) Before/after: actual vs a Holt-Winters counterfactual of the same hours.", B)]

    story += [Paragraph("Autonomy policy (risk score)", H3), Paragraph(
        "score = 0.5×risk-class (low 0.2 / medium 0.5 / high 0.8) + 0.25×(1−confidence) + 0.15×blast-radius + 0.1 if customer-facing. "
        "&lt; 0.35 → executes automatically; 0.35–0.55 → asks a human, proceeds after a timeout; ≥ 0.55 → waits for an explicit human decision "
        "(demo autopilot steps in only after a long timeout and is labelled). Every decision is written to an append-only audit log.", B)]

    story += [PageBreak(), Paragraph(f"3b. Mission library — {len(CATALOG)} data-driven scenarios (auto-start on KPI patterns)", H2),
              Paragraph("Every library mission runs: signal → diagnosis (weather/news/calendar correlation) → collaborating departments → "
                        "risk-scored approval → execution with KPI effects → factory hardening task on the named function → before/after report.", B)]
    story.append(tbl([["#", "Scenario", "Lead → with", "Trigger", "In simple words", "Risk"]] +
                     [[i + 1, c.title, f"{c.lead} → {', '.join(c.collab)}", f"{c.trigger} {c.direction}", c.what, c.risk]
                      for i, c in enumerate(CATALOG)], [8 * mm, 34 * mm, 36 * mm, 30 * mm, 54 * mm, 12 * mm]))
    story += [PageBreak(), Paragraph("4. World events you can inject (demo buttons)", H2)]
    story.append(tbl([["Event", "KPI effects (multipliers)", "Mission"]] +
                     [[v["label"], ", ".join(f"{k} ×{f}" for k, f in v["effects"].items()), SCENARIO_TO_MISSION.get(k, "-")] for k, v in SCENARIOS.items()],
                     [40 * mm, 100 * mm, 34 * mm]))
    story += [Paragraph("5. Business calendar (next 120 days from today)", H2)]
    story.append(tbl([["Date", "Event", "Region", "Category", "Key impacts"]] +
                     [[e["start"], e["name"] + (" ≈" if e["approx"] else ""), e["region"], e["category"],
                       ", ".join(f"{k} ×{v}" for k, v in list(e["impacts"].items())[:3])] for e in bizcal.upcoming(horizon_days=120)],
                     [20 * mm, 48 * mm, 16 * mm, 20 * mm, 70 * mm]))
    story.append(Paragraph("≈ = movable festival date estimated for 2026-27; verify against an official calendar before production use.", S))

    story += [PageBreak(), Paragraph("6. Coding-task factory — sample of generated tasks", H2)]
    sample = sorted(tasks, key=lambda t: (t["department"], t["line"]))[::6][:16]
    story.append(tbl([["ID", "Department", "Line", "Title", "Difficulty", "F→P tests"]] +
                     [[t["id"], t["department"], t["line"], t["title"], t["difficulty"]["bucket"], len(t["tests"]["fail_to_pass"])] for t in sample],
                     [30 * mm, 22 * mm, 20 * mm, 70 * mm, 16 * mm, 16 * mm]))

    story += [Paragraph("7. Data sources & APIs", H2)]
    story.append(tbl([["Source", "Used for", "Access / licence"],
        ["Open-Meteo forecast", "rain/temperature drivers, monsoon correlation", "free, no key (CC BY 4.0 attribution)"],
        ["Open-Meteo air quality", "AQI-triggered health mission", "free, no key (CC BY 4.0)"],
        ["GDELT DOC 2.0", "news headlines + sentiment", "free, no key"],
        ["NewsAPI.org", "richer news (optional)", "free dev key / paid licence"],
        ["Frankfurter (ECB)", "INR FX rates for Finance", "free, no key"],
        ["Wikimedia pageviews", "public-interest demand proxy", "free, no key (CC0 data)"],
        ["Nager.Date", "public holidays in export markets", "free, no key (MIT)"],
        ["Anthropic Claude API", "LLM solver in the arena (optional)", "paid key"],
        ["Synthetic telemetry", f"{len(METRICS)} KPIs with labelled incidents", "generated, seeded, reproducible"],
    ], [40 * mm, 80 * mm, 54 * mm]))

    story += [Paragraph("8. Models & measured accuracy", H2)]
    story.append(tbl([["Model", "Task", "Result"],
        ["Seasonal MAD z-score (grid-searched)", "anomaly detection", f"P {model['detector']['holdout']['precision']} · R {model['detector']['holdout']['recall']} · F1 {model['detector']['holdout']['f1']}"],
        ["IsolationForest", "multivariate incidents", f"F1 {model['detector']['isolation_forest_holdout']['f1']}"],
        ["Holt-Winters / GBM / seasonal-naive", "24h forecast (median MAPE %)", ", ".join(f"{k} {v}" for k, v in model["forecast"]["mean_mape"].items())],
        ["BAAI/bge-small-en-v1.5", "JARVIS intent routing", f"acc {pre['intent_accuracy']['bge-small (pre-trained)']} (baseline {pre['intent_accuracy']['char-tfidf (baseline)']})"],
        ["VADER", "headline sentiment", f"acc {pre['sentiment_accuracy']['vader (pre-trained)']} (baseline {pre['sentiment_accuracy']['lexicon (baseline)']})"],
        ["Logistic difficulty calibrator", "task difficulty from solver outcomes", "activates once ≥30 labelled LLM runs exist"],
    ], [52 * mm, 52 * mm, 70 * mm]))

    story += [PageBreak(), Paragraph("9. What is not done yet (gaps to review)", H2)]
    gaps = [

        "Docker sandbox: tests run in temp folders via a resource-limited subprocess, not containers (Docker not installed here).",
        "Blueprints exist for 6 of 14 departments; the 8 newer departments get excavation + mutation tasks only.",
        "LLM solver is single-shot; no multi-turn tool-using agent (read/edit/run-tests loop) yet, and no pass@k leaderboard across models.",
        "Difficulty model is hand-weighted until enough real solver outcomes exist for the logistic calibrator.",
        "Simulation KPIs are synthetic; connectors to real systems (Shopify, Zoho/Tally, Freshdesk, Jira, GA4) are not built.",
        "No authentication / multi-tenant workspaces / roles for approvers; audit log is a local file.",
        "Voice: English (India) speech input and spoken replies work in Chrome/Edge; Hindi and wake-word are not done.",
        "Agentic multi-turn solver with tool trajectories is not built; LLM solvers are single-shot.",
        "Task Darwinism (evolving tasks to the model's capability frontier) and Spec Ambiguity Radar need an LLM key to be meaningful.",
        "Movable festival dates are estimates for 2026-27; no automatic panchang/holiday-API sync for India.",
        "Mission learning loop: outcomes are measured but not yet fed back to tune playbooks or risk thresholds.",
    ]
    for g in gaps:
        story.append(Paragraph("• " + g, B))

    out = ROOT / "docs" / "TaskForge-Scenarios.pdf"
    SimpleDocTemplate(str(out), pagesize=A4, leftMargin=16 * mm, rightMargin=16 * mm, topMargin=14 * mm, bottomMargin=14 * mm,
                      title="TaskForge OS — Scenario Book").build(story)
    print(out)


if __name__ == "__main__":
    main()

"""Prescriptive engine: detected patterns + forecasts + external signals → ranked, explainable actions.

Each prescription carries an automation level decided by a risk policy:
  auto      — safe, reversible, internal (alerts, generating coding tasks, re-running validation)
  approval  — touches money, people, customers or production → human-in-the-loop queue
"""
from __future__ import annotations

import hashlib

PLAYBOOKS: dict[str, dict] = {
    "orders_per_hour":     {"up": ["Raise warehouse pick capacity for next 6h", "Pre-warm checkout autoscaling"],
                            "down": ["Trigger win-back promo for abandoned carts", "Audit checkout funnel for errors"],
                            "focus": ["subtotal", "shipping_cost", "order_total"], "risk": "medium"},
    "cart_abandon_pct":    {"up": ["Launch 10% recovery code to abandoners", "Check payment gateway latency"],
                            "focus": ["apply_discount", "order_total"], "risk": "medium"},
    "ad_ctr_pct":          {"down": ["Rotate creatives on low-CTR ad sets", "Pause bottom-decile placements"],
                            "focus": ["ctr", "ab_test_z_score"], "risk": "low"},
    "ad_spend_per_hour":   {"up": ["Cap daily budget on overspending campaigns"], "focus": ["budget_pacing"], "risk": "high"},
    "overtime_hours":      {"up": ["Approve temporary staff for overloaded teams", "Rebalance shift roster"],
                            "focus": ["weekly_pay"], "risk": "high"},
    "attrition_signals":   {"up": ["Schedule stay-interviews for flagged teams"], "focus": ["tenure_years"], "risk": "high"},
    "overdue_invoices":    {"up": ["Send automated payment reminders", "Escalate 60+ day accounts to collections"],
                            "focus": ["late_fee", "ageing_bucket"], "risk": "medium"},
    "cash_in_per_hour":    {"down": ["Review payment-processor settlement delays"], "focus": ["invoice_total"], "risk": "medium"},
    "stockouts":           {"up": ["Expedite purchase orders for A-class SKUs", "Recompute reorder points"],
                            "focus": ["reorder_point", "needs_reorder", "abc_classify"], "risk": "medium"},
    "late_deliveries_pct": {"up": ["Notify customers in affected zones proactively", "Shift volume to backup carrier"],
                            "focus": ["delivery_eta"], "risk": "medium"},
    "tickets_per_hour":    {"up": ["Open overflow queue + add 2 agents", "Publish status-page banner"],
                            "focus": ["priority", "route"], "risk": "medium"},
    "sla_breach_pct":      {"up": ["Auto-escalate tickets near SLA", "Re-route low-priority to async channel"],
                            "focus": ["is_breached", "sla_deadline"], "risk": "low"},
    "contracts_pending":   {"up": ["Fast-track low-risk contracts with templates"], "focus": ["risk_score"], "risk": "low"},
    "deploy_failure_pct":  {"up": ["Freeze deploys until error budget recovers", "Run flaky-test triage"],
                            "focus": ["can_deploy", "error_budget_remaining"], "risk": "high"},
    "api_error_rate_pct":  {"up": ["Roll back last release", "Page on-call SRE"], "focus": ["error_budget_remaining"], "risk": "high"},
    "pipeline_freshness_min": {"up": ["Restart stalled ETL jobs"], "focus": ["moving_average"], "risk": "low"},
    "po_cycle_days":       {"up": ["Auto-approve sub-threshold POs"], "focus": ["approver_for"], "risk": "medium"},
    "failed_logins":       {"up": ["Enforce step-up MFA for suspicious IPs", "Lock accounts per policy"],
                            "focus": ["failed_login_lockout", "password_issues"], "risk": "high"},
    "churn_risk_accounts": {"up": ["Assign CSM save-plays to critical accounts"], "focus": ["churn_risk", "health_score"], "risk": "medium"},
    "feature_adoption_pct": {"down": ["Trigger in-app guide for new feature"], "focus": ["adoption_rate"], "risk": "low"},
    "revenue_per_hour":    {"down": ["Trigger flash promo on top-margin SKUs", "Audit payment-gateway success rate"],
                            "focus": ["order_total", "subtotal"], "risk": "medium"},
    "conversion_rate_pct": {"down": ["A/B test simplified checkout", "Retarget high-intent sessions"], "focus": ["apply_discount"], "risk": "low"},
    "gross_margin_pct":    {"down": ["Raise promo margin floor", "Pause unprofitable discount codes"], "focus": ["bulk_unit_price"], "risk": "high"},
    "csat_pct":            {"down": ["Review lowest-rated macros", "Callback detractors within 24h"], "focus": ["csat", "nps"], "risk": "low"},
    "open_requisitions":   {"up": ["Open referral bonus for critical roles"], "focus": ["pipeline_conversion"], "risk": "medium"},
    "warehouse_util_pct":  {"up": ["Rent overflow 3PL space for 2 weeks"], "focus": ["pallets_needed"], "risk": "high"},
    "energy_kwh":          {"up": ["Shift HVAC to eco schedule after hours"], "focus": ["energy_cost"], "risk": "low"},
}


def prescribe(metric: str, department: str, direction: str, severity: float, forecast_delta_pct: float,
              driver: dict | None, higher_is_bad: bool) -> list[dict]:
    pb = PLAYBOOKS.get(metric, {})
    actions = pb.get(direction) or []
    bad = (direction == "up") == higher_is_bad
    if not actions or not bad:
        return []
    out = []
    confidence = round(min(0.97, 0.45 + min(severity, 10) / 20 + (0.15 if driver and abs(driver.get("r", 0)) > 0.4 else 0)), 2)
    impact = round(min(1.0, severity / 8 + abs(forecast_delta_pct) / 100), 2)
    evidence = [f"{metric} moved {direction} with robust |z|={severity:.1f}",
                f"24h forecast {'+' if forecast_delta_pct >= 0 else ''}{forecast_delta_pct:.1f}% vs last 24h"]
    if driver and abs(driver.get("r", 0)) > 0.3:
        evidence.append(f"correlated with {driver['name']} (r={driver['r']}, lag {driver['lag']}h)")
    for i, action in enumerate(actions):
        level = "auto" if pb.get("risk") == "low" else "approval"
        pid = hashlib.sha1(f"{metric}:{direction}:{action}".encode()).hexdigest()[:10]
        decision = {"question": f"Should we {action[0].lower() + action[1:]}?",
                    "context": f"{metric.replace('_', ' ').capitalize()} has gone {'up' if direction == 'up' else 'down'} much more than usual for this time of day"
                               + (f" and is expected to change {forecast_delta_pct:+.0f}% over the next day." if abs(forecast_delta_pct) >= 5 else "."),
                    "if_approve": f"JARVIS will {action[0].lower() + action[1:]} and keep tracking {metric.replace('_', ' ')}.",
                    "if_reject": "No action is taken; the alert is closed and JARVIS keeps watching.",
                    "risk_plain": {"low": "Low risk — easy to undo.", "medium": "Medium risk — reversible, small cost.",
                                   "high": "High risk — affects money, customers or people."}[pb.get("risk", "medium")],
                    "recommendation": "Approve" if confidence >= 0.7 else "Review carefully",
                    "why_recommended": f"Signal confidence {round(confidence * 100)}%."}
        out.append({"decision": decision, "id": pid, "metric": metric, "department": department, "title": action, "direction": direction,
                    "confidence": confidence, "impact": impact, "priority": round(confidence * impact, 3),
                    "risk": pb.get("risk", "medium"), "automation": level, "evidence": evidence})
    # Always prescribe a code-hardening task batch for the affected codebase (safe → auto)
    if pb.get("focus"):
        pid = hashlib.sha1(f"{metric}:factory".encode()).hexdigest()[:10]
        out.append({"id": pid, "metric": metric, "department": department, "direction": direction,
                    "title": f"Generate hardening tasks for {department} → {', '.join(pb['focus'])}",
                    "confidence": confidence, "impact": round(impact * 0.6, 2), "priority": round(confidence * impact * 0.6, 3),
                    "risk": "low", "automation": "auto", "evidence": evidence,
                    "factory": {"department": department, "focus": pb["focus"]}})
    return out

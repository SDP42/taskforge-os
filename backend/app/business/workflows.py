"""Workflow engine (docs/16 §8.3): a workflow is a DAG of nodes — a trigger, TaskForge steps (existing endpoints called
in-process, the same way Story Mode calls them), conditions, and actions (GitHub check, Slack post, Jira issue, webhook,
e-mail preview). Runs execute in a background thread via the jobs system; every node lands in `step_runs`, the run in
`workflow_runs`, and both in the audit log and on the Evidence Bus.

Conditions are a tiny safe grammar — `<var> <op> <literal>` with ==, !=, <, <=, >, >= or `any_failed` — never eval().
A failed condition skips the nodes downstream of it (status "skipped").

Generating a brand-new task batch is deliberately not a Sandbox step: it would overwrite the committed batch and its
hash. "Fresh Private Benchmark" plans the batch (gap analysis + evidence health) and points at the Factory to run it.
"""
from __future__ import annotations

import json
import re
import time
from typing import Any, Callable

from app.business import connectors, store

# ---------------------------------------------------------------- TaskForge steps → in-process calls
def _call(method: str, path: str, body: dict | None = None) -> Any:
    from app.story.conductor import Call, call
    status, out = call(Call(method=method, path=path, body=body))
    if status >= 400:
        raise RuntimeError(f"{method} {path} → {status}: {str(out)[:200]}")
    return out


def _sample_pr(ctx: dict) -> dict:
    if ctx.get("new_source"):
        return {"department": ctx["department"], "module": ctx["module"], "new_source": ctx["new_source"]}
    smp = _call("GET", "/api/trust/samples"); s = next((x for x in smp if x["id"] == ctx.get("sample")), smp[0])
    return {"department": s["department"], "module": s["module"], "new_source": s["new_source"]}


def s_trust(ctx, p):
    v = _call("POST", "/api/trust/evaluate", _sample_pr(ctx))
    ctx.update(verdict=v["verdict"], balance=v["balance"], risk_inr=v.get("risk_inr_per_hour"), regressions=len(v.get("regressions", [])), _verdict=v)
    return {"verdict": v["verdict"], "balance": v["balance"], "regressions": ctx["regressions"], "risk_inr_per_hour": ctx["risk_inr"]}


def s_supply(ctx, p):
    text = ctx.get("diff")
    if not text:
        s = _call("GET", "/api/supply/samples")[0]; text, fn = s["text"], s["filename"]
    else:
        fn = ctx.get("filename", "diff")
    r = _call("POST", "/api/supply/scan", {"text": text, "filename": fn})
    ctx.update(supply=r["verdict"], risky=r["risky"])
    return {"verdict": r["verdict"], "risky": r["risky"], "dependencies": len(r["dependencies"])}


def s_vaccines(ctx, p):
    r = _call("GET", f"/api/vaccines/immunity?department={p.get('department', 'sales')}&module={p.get('module', 'storefront/pricing.py')}")
    ctx.update(immunity=r["immunity_after"])
    return {"immunity_before": r["immunity_before"], "immunity_after": r["immunity_after"], "antibodies": r["antibodies"]}


def s_vaccine_check(ctx, p):
    ab = _call("GET", "/api/vaccines")["antibodies"]; tid = ctx.get("task_id") or (ab[0]["task_id"] if ab else None)
    r = _call("GET", f"/api/vaccines/check/{tid}")
    ctx.update(immune=r["immune"], task_id=tid)
    return {"task_id": tid, "immune": r["immune"], "caught_by": len(r.get("caught_by", [])), "antibodies_in_bank": len(ab)}


def s_arena(ctx, p):
    runs = _call("GET", "/api/runs"); best: dict[str, dict] = {}
    for r in runs:
        if r["solver"] not in best or r["solved"] / r["total"] > best[r["solver"]]["solved"] / best[r["solver"]]["total"]:
            best[r["solver"]] = r
    board = sorted(({"solver": k, "rate": round(v["solved"] / v["total"], 3)} for k, v in best.items()), key=lambda x: -x["rate"])
    ctx.update(best_solver=board[0]["solver"] if board else None, score=board[0]["rate"] if board else 0)
    return {"leaderboard": board[:6], "runs": len(runs)}


def s_irt(ctx, p):
    r = _call("GET", "/api/eval/irt")
    return {"items": r["n_items"], "non_discriminating": r["non_discriminating"], "solvers": r["solvers"]}


def s_router(ctx, p):
    r = _call("GET", "/api/router/plan")
    good = [x for x in r["policies"] if x["quality"] >= 0.9] or r["policies"]
    best = min(good, key=lambda x: x["cost_per_task"])
    ctx.update(cost_per_task=best["cost_per_task"], human_cost=r["baseline"]["cost_per_task"])
    return {"policy": "→".join(best["tiers"]), "cost_per_task": best["cost_per_task"], "quality": best["quality"], "human_cost_per_task": r["baseline"]["cost_per_task"], "currency": r["currency"]}


def s_gaps(ctx, p):
    r = _call("GET", "/api/factory/gaps")
    return {"summary": _summ(r)}


def s_health(ctx, p):
    r = _call("GET", "/api/evidence/health")
    ctx.update(grade=r["grade"], score=r["score"])
    return {"grade": r["grade"], "score": r["score"], "tasks": r["tasks"], "merkle_root": r["merkle_root"]}


def s_track1(ctx, p):
    r = _call("GET", "/api/track1"); ok = sum(1 for t in r["tasks"] if (t.get("harbor") or {}).get("oracle", {}).get("passed", True))
    return {"tasks": len(r["tasks"]), "repo": r["repository"]["repo_url"], "baseline_passed": r["baseline"]["passed"], "oracle_ok": ok}


def s_passport(ctx, p):
    r = _call("POST", "/api/passport/issue", {"holder": p.get("holder", "New hire (demo)"), "role": p.get("role", "backend"), "demo_solver": "oracle"})
    return {"credential": r.get("id") or r.get("credential", {}).get("id"), "summary": _summ(r)}


def s_league(ctx, p):
    r = _call("GET", "/api/league")
    return {"season": r["season"]["name"], "week": r["week"], "teams": len(r["teams"])}


def s_mentor(ctx, p):
    r = _call("GET", "/api/mentor/tasks")
    return {"summary": _summ(r)}


def _summ(d):
    from app.story.conductor import summary
    return summary(d)


# ---------------------------------------------------------------- actions
def a_github(ctx, p, org):
    v = ctx.get("_verdict") or {"verdict": ctx.get("verdict", "?"), "balance": ctx.get("balance", 0), "reasons": [], "comment": ""}
    cfg = (connectors.integration(org, "github") or {}).get("config", {})
    payload = connectors.github_check_payload(ctx.get("repo") or cfg.get("repo", "acme/storefront"), ctx.get("sha", "0" * 40), v, float(cfg.get("threshold", 0)))
    ctx["conclusion"] = payload["conclusion"]
    return connectors.github_send(org, payload, ctx.get("pr"))


def a_slack(ctx, p, org):
    return connectors.slack_send(org, {"title": connectors_title(p.get("title", "Decision needed"), ctx), "why": connectors_title(p.get("why", ""), ctx), "risk": ctx.get("risk_inr"), "id": ctx.get("run_id")})


def a_teams(ctx, p, org):
    return connectors.teams_send(org, {"title": connectors_title(p.get("title", "Decision needed"), ctx), "why": connectors_title(p.get("why", ""), ctx), "risk": ctx.get("risk_inr"), "id": ctx.get("run_id")})


def a_jira(ctx, p, org):
    return connectors.jira_issue(org, ctx.get("task_id") if p.get("use_task") else None, send=True)


def a_webhook(ctx, p, org):
    safe = {k: v for k, v in ctx.items() if not k.startswith("_") and isinstance(v, (str, int, float, bool, type(None)))}
    d = connectors.deliver(org, p.get("event", "workflow.completed"), safe)
    return {"deliveries": [{k: x[k] for k in ("webhook", "status", "attempts", "code")} for x in d]}


def a_email(ctx, p, org):
    return {"mode": "sandbox", "sent": False, "would_send": {"to": p.get("to", "team@acme.example"), "subject": connectors_title(p.get("subject", "TaskForge report"), ctx),
                                                         "body": "\n".join(f"{k}: {v}" for k, v in ctx.items() if not k.startswith("_") and isinstance(v, (str, int, float)))}}


def connectors_title(t: str, ctx: dict) -> str:
    return re.sub(r"\{(\w+)\}", lambda m: str(ctx.get(m.group(1), "—")), t)


STEPS: dict[str, Callable] = {"tf.trust.evaluate": s_trust, "tf.supply.scan": s_supply, "tf.vaccines.immunity": s_vaccines, "tf.vaccines.check": s_vaccine_check,
                              "tf.arena.leaderboard": s_arena, "tf.eval.irt": s_irt, "tf.router.plan": s_router, "tf.factory.gaps": s_gaps,
                              "tf.evidence.health": s_health, "tf.track1.validate": s_track1, "tf.passport.issue": s_passport, "tf.league": s_league, "tf.mentor": s_mentor}
ACTIONS: dict[str, Callable] = {"github.check": a_github, "slack.post": a_slack, "teams.post": a_teams, "jira.create": a_jira, "webhook.emit": a_webhook, "email.preview": a_email}
TRIGGERS = ["webhook.pull_request", "schedule.cron", "incident.closed", "manual", "story.completed"]

COND = re.compile(r"^\s*(\w+)\s*(==|!=|<=|>=|<|>)\s*(.+?)\s*$")


def condition(expr: str, ctx: dict, failed: bool) -> bool:
    if expr.strip() == "any_failed":
        return failed
    m = COND.match(expr)
    if not m:
        raise ValueError(f"bad condition {expr!r}: use `<var> <op> <literal>` or any_failed")
    var, op, lit = m.groups(); lit = lit.strip("'\"")
    a = ctx.get(var)
    try:
        b: Any = float(lit); a = float(a) if a is not None else None
    except (TypeError, ValueError):
        b = lit; a = str(a)
    if a is None:
        return False
    return {"==": a == b, "!=": a != b, "<": a < b, "<=": a <= b, ">": a > b, ">=": a >= b}[op]


# ---------------------------------------------------------------- templates
def _dag(*nodes, edges=None):
    ns = [dict(id=n[0], type=n[1], params=n[2] if len(n) > 2 else {}) for n in nodes]
    return {"nodes": ns, "edges": edges if edges is not None else [[ns[i]["id"], ns[i + 1]["id"]] for i in range(len(ns) - 1)]}


TEMPLATES = {
    "ai-pr-gate": {"name": "AI PR Gate", "mode": "Gate", "story": "ai-pr-gate", "trigger": "webhook.pull_request",
                   "dag": _dag(("pr", "trigger.webhook.pull_request"), ("trust", "tf.trust.evaluate"), ("supply", "tf.supply.scan"), ("check", "github.check"),
                               ("bad", "condition", {"expr": "verdict == REJECT"}), ("slack", "slack.post", {"title": "AI PR blocked: {verdict}", "why": "{regressions} regressions · supply {supply}"}),
                               ("hook", "webhook.emit", {"event": "verdict.issued"}),
                               edges=[["pr", "trust"], ["trust", "supply"], ["supply", "check"], ["check", "bad"], ["bad", "slack"], ["check", "hook"]])},
    "agent-bakeoff": {"name": "Agent Bake-off", "mode": "Benchmark", "story": "agent-bakeoff", "trigger": "schedule.cron",
                      "dag": _dag(("cron", "trigger.schedule.cron", {"cron": "0 3 * * 1"}), ("arena", "tf.arena.leaderboard"), ("irt", "tf.eval.irt"), ("route", "tf.router.plan"),
                                  ("mail", "email.preview", {"subject": "Weekly bake-off: best {best_solver} at {score}"}))},
    "fresh-benchmark": {"name": "Fresh Private Benchmark", "mode": "Benchmark", "story": "track1-forge", "trigger": "schedule.cron",
                        "dag": _dag(("cron", "trigger.schedule.cron", {"cron": "0 2 1 * *"}), ("gaps", "tf.factory.gaps"), ("health", "tf.evidence.health"), ("t1", "tf.track1.validate"),
                                    ("ok", "condition", {"expr": "score >= 0.8"}), ("hook", "webhook.emit", {"event": "batch.completed"}))},
    "incident-vaccine": {"name": "Incident → Vaccine", "mode": "Operate", "story": "incident-immunity", "trigger": "incident.closed",
                         "dag": _dag(("inc", "trigger.incident.closed"), ("check", "tf.vaccines.check"), ("imm", "tf.vaccines.immunity"), ("jira", "jira.create", {"use_task": True}),
                                     ("hook", "webhook.emit", {"event": "workflow.completed"}))},
    "hiring-upskilling": {"name": "Hiring & Upskilling", "mode": "Grow", "story": None, "trigger": "manual",
                          "dag": _dag(("go", "trigger.manual"), ("mentor", "tf.mentor"), ("league", "tf.league"), ("pass", "tf.passport.issue", {"holder": "New hire (demo)"}),
                                      ("mail", "email.preview", {"subject": "Skill Passport issued", "to": "hiring@acme.example"}))},
}


def validate_dag(dag: dict) -> None:
    ids = [n["id"] for n in dag.get("nodes", [])]
    if not ids or len(set(ids)) != len(ids):
        raise ValueError("nodes must be non-empty with unique ids")
    for n in dag["nodes"]:
        t = n["type"]
        if not (t in STEPS or t in ACTIONS or t == "condition" or (t.startswith("trigger.") and t[8:] in TRIGGERS)):
            raise ValueError(f"unknown node type {t}")
        if t == "condition":
            condition(n.get("params", {}).get("expr", ""), {}, False)    # raises on bad grammar
    for a, b in dag.get("edges", []):
        if a not in ids or b not in ids:
            raise ValueError(f"edge {a}→{b} references a missing node")
    _order(dag)


def _order(dag: dict) -> list[dict]:
    ids = {n["id"]: n for n in dag["nodes"]}; indeg = {i: 0 for i in ids}
    for _, b in dag["edges"]:
        indeg[b] += 1
    ready = [i for i in ids if indeg[i] == 0]; out = []
    while ready:
        i = ready.pop(0); out.append(ids[i])
        for a, b in dag["edges"]:
            if a == i:
                indeg[b] -= 1
                if indeg[b] == 0:
                    ready.append(b)
    if len(out) != len(ids):
        raise ValueError("workflow has a cycle")
    return out


# ---------------------------------------------------------------- CRUD + run
def create(org: str, name: str, dag: dict, actor: str, template: str | None = None, schedule: str | None = None) -> dict:
    validate_dag(dag)
    wid = store.uid("wf")
    store.x("insert into workflows values (?,?,?,?,?,?,?,?)", (wid, org, name, template, json.dumps(dag), schedule, 1, time.time()))
    store.audit(org, actor, "workflow.create", wid, {"name": name, "template": template})
    return get(org, wid)


def from_template(org: str, key: str, actor: str) -> dict:
    t = TEMPLATES[key]
    return create(org, t["name"], t["dag"], actor, template=key, schedule=next((n["params"].get("cron") for n in t["dag"]["nodes"] if n["type"] == "trigger.schedule.cron"), None))


def get(org: str, wid: str) -> dict:
    r = store.q("select * from workflows where id=? and org=?", (wid, org))
    if not r:
        raise KeyError(wid)
    return store.as_json(r[0], "dag")


def run(org: str, wid: str, actor: str, payload: dict | None = None, background: bool = True) -> dict:
    wf = get(org, wid); rid = store.uid("run"); trig = next((n["type"][8:] for n in wf["dag"]["nodes"] if n["type"].startswith("trigger.")), "manual")
    store.x("insert into workflow_runs values (?,?,?,?,?,?,?)", (rid, wid, trig, "running", json.dumps(payload or {}), time.time(), None))
    store.audit(org, actor, "workflow.run", wid, {"run": rid, "trigger": trig})

    def work(log=lambda _: None):
        return _execute(org, wf, rid, dict(payload or {}, run_id=rid), log)
    if background:
        from app import jobs
        jobs.submit("workflow", work)
    else:
        work()
    return run_state(rid)


def _execute(org: str, wf: dict, rid: str, ctx: dict, log) -> dict:
    dag = wf["dag"]; order = _order(dag); skipped: set[str] = set(); failed = False
    children = lambda i: [b for a, b in dag["edges"] if a == i]   # noqa: E731

    def skip_down(i):
        for c in children(i):
            if c not in skipped:
                skipped.add(c); skip_down(c)
    for n in order:
        t0 = time.time(); sid = store.uid("st"); status, out, err = "done", None, None
        if n["id"] in skipped:
            status = "skipped"
        else:
            try:
                p = n.get("params", {}); t = n["type"]
                if t.startswith("trigger."):
                    out = {"trigger": t[8:], **{k: v for k, v in ctx.items() if k in ("pr", "repo", "sha", "action", "sample")}}
                elif t == "condition":
                    ok = condition(p["expr"], ctx, failed); out = {"expr": p["expr"], "result": ok}
                    if not ok:
                        skip_down(n["id"])
                elif t in STEPS:
                    out = STEPS[t](ctx, p)
                else:
                    out = ACTIONS[t](ctx, p, org)
            except connectors.VaultRefused as e:
                status, err = "refused", str(e); failed = True
            except Exception as e:  # noqa: BLE001
                status, err = "failed", str(e)[:300]; failed = True; skip_down(n["id"])
        log(f"{n['id']} {status}")
        store.x("insert into step_runs values (?,?,?,?,?,?,?,?,?)", (sid, rid, n["id"], n["type"], status, json.dumps(out, default=str) if out is not None else None, err, int((time.time() - t0) * 1000), time.time()))
    final = "failed" if failed else "done"
    clean = {k: v for k, v in ctx.items() if not k.startswith("_")}
    store.x("update workflow_runs set status=?, context=?, finished=? where id=?", (final, json.dumps(clean, default=str), time.time(), rid))
    store.audit(org, "workflow-engine", "workflow.completed", wf["id"], {"run": rid, "status": final, "name": wf["name"]})
    if not any(n["type"] == "webhook.emit" for n in dag["nodes"]):
        connectors.deliver(org, "workflow.completed", {"workflow": wf["id"], "run": rid, "status": final})
    return run_state(rid)


def run_state(rid: str) -> dict:
    r = store.q("select * from workflow_runs where id=?", (rid,))
    if not r:
        raise KeyError(rid)
    out = store.as_json(r[0], "context")
    out["steps"] = [store.as_json(s, "output") for s in store.q("select * from step_runs where run=? order by at", (rid,))]
    return out


def runs(org: str, wid: str | None = None, limit: int = 50) -> list[dict]:
    sql = "select r.* , w.name from workflow_runs r join workflows w on w.id=r.workflow where w.org=?"; args: list = [org]
    if wid:
        sql += " and r.workflow=?"; args.append(wid)
    return [store.as_json(x, "context") for x in store.q(sql + " order by r.started desc limit ?", (*args, limit))]


def from_story(org: str, run_id: str, actor: str) -> dict:
    """Turn a Story run into a workflow: each story step whose app maps to a workflow step becomes a node, in order."""
    from app.story import conductor
    r = conductor.RUNS.get(run_id)
    if not r:
        raise KeyError(run_id)
    APP = {"trust": "tf.trust.evaluate", "slopsquat": "tf.supply.scan", "vaccines": "tf.vaccines.immunity", "arena": "tf.arena.leaderboard", "evallab": "tf.eval.irt",
           "router": "tf.router.plan", "harbor": "tf.track1.validate", "monitor": "tf.evidence.health", "proof": "tf.evidence.health", "passport": "tf.passport.issue",
           "league": "tf.league", "mentor": "tf.mentor", "multiverse": "tf.vaccines.check", "factory": "tf.factory.gaps"}
    nodes = [("start", "trigger.story.completed", {"story": r.story.id})]; seen = set()
    for x in r.ledger:
        t = APP.get(x["app"])
        if t and t not in seen:
            seen.add(t); nodes.append((f"n{len(nodes)}", t, {}))
    nodes.append((f"n{len(nodes)}", "webhook.emit", {"event": "workflow.completed"}))
    return create(org, f"From story: {r.story.title}", _dag(*nodes), actor, template=f"story:{r.story.id}")

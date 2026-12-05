"""REST API — the OS 'syscalls'."""
from __future__ import annotations

import asyncio
import json
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from app import jobs
from app.config import DEPARTMENTS, RUNS_DIR
from app.factory import difficulty, diversity, store
from app.factory.pipeline import generate
from app.factory.scanner import scan_department
from app.factory.solvers import evaluate
from app.intel import calendar as bizcal
from app.intel import hitl, signals
from app.intel import orchestra
from app.intel.jarvis import SCENARIOS
from app.intel.jarvis import get as jarvis

router = APIRouter(prefix="/api")


class GenerateReq(BaseModel):
    seed: int = 42
    limit: int = Field(84, ge=1, le=300)
    departments: list[str] | None = None
    save: bool = True   # False = verify only: regenerate, compare with the committed manifest, write nothing


class EvalReq(BaseModel):
    solver: str = "oracle"
    task_ids: list[str] | None = None
    save: bool = True          # False = a quick sample run: graded and returned, but not written to the run ledger


class CommandReq(BaseModel):
    text: str


class DecisionReq(BaseModel):
    approve: bool
    note: str = ""


def _summary(t: dict) -> dict:
    return {k: t[k] for k in ("id", "department", "line", "kind", "title", "skills", "target_symbol", "target_files")} | {
        "difficulty": t["difficulty"]["bucket"], "difficulty_score": t["difficulty"]["score"],
        "f2p": len(t["tests"]["fail_to_pass"]), "p2p": len(t["tests"]["pass_to_pass"]),
        "style": t["requirements"]["style"], "hash": t["content_hash"][:12]}


@router.get("/health")
def health():
    return {"ok": True, "tasks": len(store.load_all()), "jarvis_cycles": jarvis().cycles}


@router.get("/departments")
def departments():
    tasks = store.load_all()
    counts = Counter(t["department"] for t in tasks)
    return [{"key": d.key, "name": d.name, "pid": d.pid, "package": d.package, "color": d.color, "icon": d.icon,
             "tagline": d.tagline, "functions": len(scan_department(d.key)), "tasks": counts.get(d.key, 0)}
            for d in DEPARTMENTS.values()]


@router.get("/departments/{key}/functions")
def functions(key: str):
    if key not in DEPARTMENTS:
        raise HTTPException(404)
    return [f.to_dict() for f in scan_department(key)]


@router.get("/tasks")
def tasks(department: str | None = None, line: str | None = None, difficulty_bucket: str | None = None):
    out = store.load_all()
    if department:
        out = [t for t in out if t["department"] == department]
    if line:
        out = [t for t in out if t["line"] == line]
    if difficulty_bucket:
        out = [t for t in out if t["difficulty"]["bucket"] == difficulty_bucket]
    return [_summary(t) for t in out]


@router.get("/tasks/{task_id}")
def task(task_id: str):
    t = store.load(task_id)
    if not t:
        raise HTTPException(404)
    return t


@router.post("/tasks/{task_id}/validate")
def revalidate(task_id: str, solver: str = "oracle"):
    t = store.load(task_id)
    if not t:
        raise HTTPException(404)
    return {"oracle": evaluate(t, "oracle"), "null": evaluate(t, "null")} if solver == "both" else evaluate(t, solver)


@router.post("/factory/generate")
def factory_generate(req: GenerateReq):
    def work(log):
        before = store.manifest()
        out = generate(req.seed, req.limit, req.departments, log=log)
        m = out["manifest"]
        same_recipe = all(before.get(k) == m[k] for k in ("seed", "limit", "departments"))
        check = {"committed_hash": before.get("batch_hash"), "same_recipe": same_recipe,
                 "matches_committed": same_recipe and before.get("batch_hash") == m["batch_hash"], "saved": req.save}
        if req.save:
            div = diversity.report(out["tasks"])
            store.save_batch(out["tasks"], {**m, "diversity": {k: v for k, v in div.items() if k not in ("clusters", "projection")}})
        log(f"{'✔' if check['matches_committed'] else '·'} {'identical to' if check['matches_committed'] else 'differs from' if same_recipe else 'new recipe vs'} "
            f"the committed batch {str(before.get('batch_hash', ''))[:12]}… · {'saved' if req.save else 'verify only, nothing written'}")
        return {**m, **check}
    return jobs.submit("generate", work)


@router.post("/evaluate")
def run_eval(req: EvalReq):
    def work(log):
        ts = store.load_all()
        if req.task_ids:
            ts = [t for t in ts if t["id"] in req.task_ids]
        # Tasks from an imported repo that is not on this machine (imported repos are gitignored) cannot be run:
        # skip them rather than let one KeyError fail the whole run.
        from app.config import DEPARTMENTS as _DEPTS
        missing = sorted({t["department"] for t in ts if t["department"] not in _DEPTS})
        ts = [t for t in ts if t["department"] in _DEPTS]
        log(f"⚔ arena: solver={req.solver} tasks={len(ts)}")
        if missing:
            log(f"  skipped tasks from repos not imported here: {', '.join(missing)}")
        with ThreadPoolExecutor(8) as ex:
            results = []
            for r in ex.map(lambda t: evaluate(t, req.solver), ts):
                results.append(r)
                log(f"  {'✓' if r['solved'] else '✗'} {r['task_id']}  f2p {r.get('f2p', '-')}  {r.get('error', '')}")
        solved = sum(r["solved"] for r in results)
        run = {"solver": req.solver, "at": time.time(), "solved": solved, "total": len(results), "results": results}
        if req.save:
            (RUNS_DIR / f"{req.solver}-{int(time.time())}.json").write_text(json.dumps(run, indent=2), encoding="utf-8", newline="\n")
        log(f"✔ {solved}/{len(results)} solved" + ("" if req.save else " (sample run, not saved to the ledger)"))
        out = {k: v for k, v in run.items() if k != "results"} | {"saved": req.save, "by_department": _rate(results, "department"),
                                                                    "by_line": _rate(results, "line")}
        return out if req.save else out | {"results": results}
    return jobs.submit("evaluate", work)


def _rate(results: list[dict], key: str) -> dict:
    agg: dict[str, list[int]] = {}
    for r in results:
        agg.setdefault(r.get(key, "?"), [0, 0])
        agg[r.get(key, "?")][0] += r["solved"]; agg[r.get(key, "?")][1] += 1
    return {k: {"solved": a, "total": b} for k, (a, b) in agg.items()}


@router.get("/runs")
def runs():
    out = []
    for p in sorted(RUNS_DIR.glob("*.json"), reverse=True)[:20]:
        r = json.loads(p.read_text(encoding="utf-8"))
        out.append({"file": p.name, "solver": r["solver"], "solved": r["solved"], "total": r["total"], "at": r["at"]})
    return out


@router.get("/runs/{file}")
def run_detail(file: str):
    p = RUNS_DIR / file
    if not p.exists() or "/" in file:
        raise HTTPException(404)
    r = json.loads(p.read_text(encoding="utf-8"))
    return {"solver": r["solver"], "solved": r["solved"], "total": r["total"],
            "results": [{k: v for k, v in x.items() if k not in ("patch", "features")} for x in r["results"]]}


@router.post("/models/difficulty/calibrate")
def calibrate():
    return difficulty.calibrate()


@router.get("/jobs/{job_id}")
def job(job_id: str, since: int = 0):
    j = jobs.JOBS.get(job_id)
    if not j:
        raise HTTPException(404)
    return {**{k: v for k, v in j.items() if k != "logs"}, "logs": j["logs"][since:], "log_count": len(j["logs"])}


@router.get("/metrics")
def metrics():
    ts = store.load_all()
    m = store.manifest()
    return {"manifest": m, "count": len(ts), "by_department": Counter(t["department"] for t in ts),
            "by_line": Counter(t["line"] for t in ts), "by_difficulty": Counter(t["difficulty"]["bucket"] for t in ts),
            "by_style": Counter(t["requirements"]["style"] for t in ts),
            "skills": Counter(s for t in ts for s in t["skills"]),
            "validation_rate": round(m.get("validated", 0) / max(m.get("candidates", 1), 1), 3),
            "difficulty_scores": [t["difficulty"]["score"] for t in ts]}


@router.get("/metrics/diversity")
def metrics_diversity():
    ts = store.load_all()
    dup = store.duplicates(ts)
    return {**diversity.report(ts), "exact_duplicates": {"groups": len(dup), "extra_copies": sum(len(g) - 1 for g in dup), "sample": dup[:5]}}


@router.get("/graph")
def graph():
    """Knowledge graph: kernel → departments → modules → functions → tasks, every node carrying its live numbers.

    Tasks attach to the function they target, else to the module their files touch (line-level tasks), else to their
    department. Tasks from imported repos get their own department node, so no link ever points at a missing node.
    """
    from app.intel import risk
    ts = store.load_all()
    rows = {f"{r['department']}:{r['function']}": r for r in risk.function_risk(jarvis())}
    nodes = [{"id": "kernel", "type": "kernel", "label": "TaskForge Kernel"}]
    links = []
    fn_keys, mod_keys = set(), set()
    mod_stats: dict[str, dict] = {}
    for d in DEPARTMENTS.values():
        nodes.append({"id": d.key, "type": "department", "label": d.name, "color": d.color, "tagline": d.tagline})
        links.append({"source": "kernel", "target": d.key})
        for f in scan_department(d.key):
            mid, fid = f"{d.key}:{f.module}", f"{d.key}:{f.name}"
            r = rows.get(fid, {})
            if mid not in mod_keys:
                mod_keys.add(mid)
                mod_stats[mid] = {"id": mid, "type": "module", "label": f.module, "color": d.color, "functions": 0, "loc": 0,
                                  "loss_inr_per_hour": 0}
                nodes.append(mod_stats[mid])
                links.append({"source": d.key, "target": mid})
            m = mod_stats[mid]
            m["functions"] += 1; m["loc"] += f.loc; m["loss_inr_per_hour"] += r.get("expected_loss_inr_per_hour", 0)
            fn_keys.add(fid)
            nodes.append({"id": fid, "type": "function", "label": f.name, "color": d.color, "module": f.module,
                          "complexity": f.complexity, "loc": f.loc, "mutation_score": r.get("mutation_score"),
                          "loss_inr_per_hour": r.get("expected_loss_inr_per_hour", 0)})
            links.append({"source": mid, "target": fid})
    imported: dict[str, int] = {}
    via = Counter()
    for t in ts:
        dk = t["department"]
        if dk not in DEPARTMENTS and dk not in imported:
            imported[dk] = 0
            nodes.append({"id": dk, "type": "department", "label": dk, "color": "#8a8f98", "imported": True,
                          "tagline": "Imported repository"})
            links.append({"source": "kernel", "target": dk})
        lvl, key = risk.link_task(t, fn_keys, mod_keys)
        files = t.get("target_files") or []
        if lvl == "department" and files:             # a file the function scan doesn't index (new file, CI config, imported repo)
            key, lvl = f"{dk}:{files[0]}", "file"
            if key not in mod_keys:
                mod_keys.add(key)
                nodes.append({"id": key, "type": "module", "label": files[0], "outside_scan": True, "functions": 0,
                              "color": DEPARTMENTS[dk].color if dk in DEPARTMENTS else "#8a8f98"})
                links.append({"source": dk, "target": key})
        via[lvl] += 1
        nodes.append({"id": t["id"], "type": "task", "label": t["title"], "line": t["line"], "kind": t.get("kind"),
                      "difficulty": t["difficulty"]["bucket"], "difficulty_score": t["difficulty"]["score"],
                      "skills": t.get("skills", []), "f2p": len(t["tests"]["fail_to_pass"]), "linked_via": lvl,
                      "files": t.get("target_files", []),
                      "color": DEPARTMENTS[dk].color if dk in DEPARTMENTS else "#8a8f98"})
        links.append({"source": key, "target": t["id"]})
    return {"nodes": nodes, "links": links,
            "meta": {"tasks_by_link": dict(via), "imported_repos": sorted(imported), "nodes": len(nodes), "links": len(links)}}


# ---------------- intelligence / JARVIS ----------------
@router.get("/jarvis/state")
def jarvis_state():
    return jarvis().state()


@router.post("/jarvis/cycle")
def jarvis_cycle():
    return jarvis().cycle()


@router.post("/jarvis/command")
def jarvis_command(req: CommandReq):
    return jarvis().command(req.text)


@router.post("/jarvis/scenario/{name}")
def jarvis_scenario(name: str):
    if name not in SCENARIOS:
        raise HTTPException(404, f"unknown scenario; choose from {sorted(SCENARIOS)}")
    return jarvis().inject(name)


@router.get("/intel/series/{metric}")
def intel_series(metric: str, hours: int = 168):
    j = jarvis()
    if metric not in j.metrics:
        raise HTTPException(404)
    return j.series(metric, hours)


@router.get("/intel/kpis")
def intel_kpis():
    j = jarvis()
    return [{"metric": m, "department": j.meta[m][0], "unit": j.meta[m][1], "higher_is_bad": j.meta[m][2],
             "latest": vals[-1], "spark": list(vals)[-48:]} for m, vals in j.metrics.items()]


@router.get("/intel/signals")
def intel_signals():
    return signals.full_snapshot()


@router.get("/intel/holidays/{year}")
def intel_holidays(year: int):
    return signals.global_holidays(year)


@router.get("/hitl/pending")
def hitl_pending():
    return hitl.pending()


@router.get("/hitl/history")
def hitl_history():
    return hitl.history()


@router.post("/hitl/{item_id}")
def hitl_decide(item_id: str, req: DecisionReq):
    item = hitl.decide(item_id, req.approve, note=req.note)
    if not item:
        raise HTTPException(404)
    jarvis().log("decision", f"{'✅ approved' if req.approve else '⛔ rejected'}: {item['title']}", id=item_id)
    return item


# ---------------- live simulation / missions ----------------
class MissionReq(BaseModel):
    template: str


class AutopilotReq(BaseModel):
    approve_after: int | None = None


@router.get("/sim/state")
def sim_state():
    return orchestra.get().state()


@router.get("/sim/missions/{mid}")
def sim_mission(mid: str):
    m = orchestra.get().mission(mid)
    if not m:
        raise HTTPException(404)
    return m


@router.post("/sim/missions")
def sim_start(req: MissionReq):
    if req.template not in orchestra.PLAYBOOKS:
        raise HTTPException(404, f"choose from {sorted(orchestra.PLAYBOOKS)}")
    return orchestra.get().start(req.template, "manual").summary()


@router.post("/sim/autopilot")
def sim_autopilot(req: AutopilotReq):
    orchestra.get().autopilot_approve_after = req.approve_after
    return {"approve_after": req.approve_after}


@router.get("/sim/by-approval/{approval_id}")
def sim_by_approval(approval_id: str):
    m = orchestra.get().by_approval(approval_id)
    if not m:
        raise HTTPException(404)
    return m


@router.get("/sim/library")
def sim_library():
    return orchestra.library()


@router.get("/sim/missions/{mid}/report")
def sim_report(mid: str):
    r = orchestra.get().report(mid)
    if not r:
        raise HTTPException(404)
    return r


@router.get("/sim/missions/{mid}/report.pdf")
def sim_report_pdf(mid: str):
    from app.reports import markdown_pdf
    r = orchestra.get().report(mid)
    if not r:
        raise HTTPException(404)
    from fastapi.responses import Response
    return Response(markdown_pdf(r["markdown"]), media_type="application/pdf",
                    headers={"Content-Disposition": f'attachment; filename="mission-{mid}.pdf"'})


@router.get("/intel/risk")
def intel_risk():
    from app.intel import risk
    return risk.with_tasks(risk.function_risk(jarvis()), store.load_all())


@router.get("/factory/mutation")
def factory_mutation():
    from app.factory import mutscore
    return mutscore.load()


@router.get("/factory/gaps")
def factory_gaps():
    from app.factory import gaphunter
    return gaphunter.load()


@router.post("/factory/gaps/run")
def factory_gaps_run():
    from app.factory import gaphunter, mutscore

    def work(log):
        mutscore.run(log=log)
        return {k: v for k, v in gaphunter.run(log=log).items() if k != "gaps"}
    return jobs.submit("gaps", work)


@router.get("/models/status")
def models_status():
    import json as _json
    from app.config import DATA_DIR
    from app.ml.models import status
    pre = DATA_DIR / "pretrained_eval.json"
    return {"models": status(), "pretrained_eval": _json.loads(pre.read_text(encoding="utf-8")) if pre.exists() else {}}


@router.get("/twin/state")
def twin_state():
    """Everything the 3D campus needs in one call: departments, live KPIs, agent states, missions, weather, incidents."""
    from app.intel import risk
    j = jarvis()
    o = orchestra.get()
    snap = signals.weather()
    kpis = {}
    for m, vals in j.metrics.items():
        dept = j.meta[m][0]
        v = list(vals)
        prev = sum(v[-25:-1]) / 24 if len(v) > 25 else v[-1]
        kpis.setdefault(dept, []).append({"metric": m, "value": v[-1], "unit": j.meta[m][1],
                                          "delta_pct": round((v[-1] - prev) / (prev or 1) * 100, 1), "bad_up": j.meta[m][2]})
    loss, worst, scores = {}, {}, {}
    for r in risk.function_risk(j):                   # sorted riskiest first, so the first row per dept is its weakest spot
        dk = r["department"]
        loss[dk] = loss.get(dk, 0) + r["expected_loss_inr_per_hour"]
        scores.setdefault(dk, []).append(r["mutation_score"])
        worst.setdefault(dk, {"function": r["function"], "module": r["module"], "mutation_score": r["mutation_score"],
                              "loss_inr_per_hour": r["expected_loss_inr_per_hour"]})
    running = o.running()
    incident = next((m.artifacts.get("incident") for m in running if m.template == "code_incident" and m.artifacts.get("incident")), None)
    tasks = store.load_all()
    return {"departments": [{"key": d.key, "name": d.name, "color": d.color, "pid": d.pid, "tagline": d.tagline,
                             "kpis": kpis.get(d.key, []), "loss_inr_per_hour": loss.get(d.key, 0),
                             "tasks": sum(1 for t in tasks if t["department"] == d.key),
                             "weakest": worst.get(d.key), "functions": len(scores.get(d.key, [])),
                             "mutation_avg": round(sum(scores[d.key]) / len(scores[d.key]), 3) if scores.get(d.key) else None,
                             "agent": o.agent_status.get(d.key, {})} for d in DEPARTMENTS.values()],
            "jarvis": o.agent_status.get("jarvis", {}), "feed": list(o.feed)[:12],
            "missions": [m.summary() for m in running][:6], "incident": incident,
            "weather": snap.get("current", {}), "weather_source": snap.get("source"), "live_events": j.live_events,
            "pending": len(hitl.pending()), "cycles": j.cycles}


# ---------------- feature batch #1
@router.get("/features")
def features_atlas():
    from app.features import atlas
    return atlas()


@router.get("/x/curriculum/{department}")
def x_curriculum(department: str):
    from app import extras
    return extras.curriculum(department)


@router.get("/x/interview")
def x_interview(candidate: str, role: str = "backend"):
    from app import extras
    return extras.interview_pack(candidate, role)


@router.get("/x/dna")
def x_dna():
    from app import extras
    return {"dna": extras.model_dna(), "elo": extras.elo(), **extras.model_dna_groups()}


@router.get("/x/clarity")
def x_clarity():
    from app import extras
    return extras.spec_clarity()


@router.get("/x/blast/{department}/{fn}")
def x_blast(department: str, fn: str):
    from app import extras
    return extras.blast_radius(department, fn)


class CanaryReq(BaseModel):
    text: str


@router.post("/x/canary/scan")
def x_canary(req: CanaryReq):
    from app import extras
    return extras.canary_scan(req.text)


@router.get("/x/canary/{task_id}")
def x_canary_for(task_id: str):
    from app import extras
    t = store.load(task_id)
    if not t:
        raise HTTPException(404)
    return {"task_id": task_id, "canary": extras.canary(t)}


@router.get("/x/notifications")
def x_notifications():
    from app import extras
    return extras.notifications()


@router.get("/x/timeline")
def x_timeline():
    from app import extras
    return extras.timeline()


@router.get("/x/briefing")
def x_briefing():
    from app import extras
    return extras.briefing()


# ---------------- benchmark evidence pack
@router.get("/evidence/health")
def ev_health():
    from app import evidence
    return evidence.health_card()


@router.get("/evidence/merkle")
def ev_merkle():
    from app import evidence
    m = evidence.merkle()
    return {"root": m["root"], "leaves": m["leaves"], "depth": len(m["levels"])}


@router.get("/evidence/proof/{task_id}")
def ev_proof(task_id: str):
    from app import evidence
    return evidence.proof(task_id)


@router.post("/evidence/flake")
def ev_flake():
    from app import evidence
    return jobs.submit("flake", lambda log: evidence.flake_scan(log=log))


@router.get("/evidence/export.jsonl")
def ev_export():
    from fastapi.responses import PlainTextResponse
    from app import evidence
    return PlainTextResponse(evidence.export_swebench(), media_type="application/jsonl",
                             headers={"Content-Disposition": 'attachment; filename="taskforge-swebench.jsonl"'})


# ---------------- visual evidence suite
@router.get("/viz/ledwall/{task_id}")
def viz_ledwall(task_id: str):
    from app import visuals
    if not store.load(task_id):
        raise HTTPException(404)
    return visuals.led_wall(task_id)


@router.post("/viz/repeatability")
def viz_repeat(seed: int = 42):
    from app import visuals
    return jobs.submit("repeatability", lambda log: visuals.repeatability_runs(seed, log=log))


@router.get("/viz/galaxy")
def viz_galaxy():
    from app import visuals
    return visuals.galaxy()


@router.get("/viz/frontier")
def viz_frontier():
    from app import visuals
    return visuals.frontier()


# ---------------- backend top picks (eval science)
@router.get("/eval/local")
def eval_local():
    from app.factory.solvers import local_status
    return local_status()


@router.post("/eval/hom")
def eval_hom(per_dept: int = 1):
    from app import advanced
    return jobs.submit("higher-order", lambda log: advanced.higher_order_all(per_dept, log=log))


@router.post("/eval/overfit")
def eval_overfit():
    from app import advanced
    return jobs.submit("overfit", lambda log: {k: v for k, v in advanced.overfit_hunt(log=log).items() if k != "findings"})


@router.get("/eval/overfit")
def eval_overfit_report():
    import json as _json
    from app.advanced import OVERFIT
    return _json.loads(OVERFIT.read_text(encoding="utf-8")) if OVERFIT.exists() else {}


@router.get("/eval/irt")
def eval_irt():
    from app import advanced
    return advanced.irt_fit()


@router.get("/eval/contamination")
def eval_contamination(cutoff: str = "2026-06-30"):
    from app import advanced
    return advanced.contamination_check(cutoff)


@router.get("/eval/skills")
def eval_skills():
    from app import advanced
    return advanced.skill_tags()


@router.get("/evidence/card")
def ev_card():
    from app import benchcard
    return {"markdown": benchcard.card_markdown(), "ledger": benchcard.runs_ledger()}


@router.get("/evidence/card.pdf")
def ev_card_pdf():
    from fastapi.responses import Response
    from app import benchcard
    from app.reports import markdown_pdf
    return Response(markdown_pdf(benchcard.card_markdown()), media_type="application/pdf",
                    headers={"Content-Disposition": 'attachment; filename="taskforge-benchmark-card.pdf"'})


@router.get("/evidence/repro.json")
def ev_repro():
    from app import benchcard
    return benchcard.repro_manifest()


@router.post("/x/discount-e2e")
def x_discount_e2e(code: str = "FESTIVE20", value: float = 20, min_order: float = 500, expiry: str = "2026-12-31", kind: str = "percent"):
    """The brief's example end to end: requirements → 2-file integrated reference → integration tests → validation gate."""
    from app.factory.lines.e2e import discount_checkout
    from app.factory.pipeline import build_task
    task = build_task(discount_checkout(code, value, min_order, expiry, kind), 0, lambda _: None)
    if not task:
        raise HTTPException(422, "candidate failed the validation gate")
    store.add(task)
    from app import bus
    bus.emit("factory.task", f"Validated task {task['id']}: {task['title']}", "success", hashes=[task["content_hash"]])
    return {"id": task["id"], "title": task["title"], "fail_to_pass": task["tests"]["fail_to_pass"], "files": task["target_files"],
            "requirements": task["requirements"]["markdown"]}


@router.get("/tasks/{task_id}/ticket")
def task_ticket(task_id: str, hint: str = "symptom"):
    from app.factory.tickets import render_by_id
    r = render_by_id(task_id, hint)
    if not r:
        raise HTTPException(404)
    return r


@router.get("/testgen/{department}/{fn}")
def testgen_task(department: str, fn: str):
    from app.factory.lines.testgen import make_task, reference_tests
    t = make_task(department, fn)
    return {k: v for k, v in t.items() if not k.startswith("_")} | {"baseline_tests": reference_tests(department, fn)}


class TestSubmission(BaseModel):
    source: str


@router.post("/testgen/{department}/{fn}/grade")
def testgen_grade(department: str, fn: str, req: TestSubmission):
    from app.factory.lines.testgen import grade
    return grade(department, fn, req.source)


class RepoImport(BaseModel):
    source: str
    name: str | None = None


@router.post("/repos/import")
def repos_import(req: RepoImport):
    from app.factory.repos import import_repo
    return import_repo(req.source, req.name)


@router.post("/repos/{name}/generate")
def repos_generate(name: str, limit: int = 6):
    from app.factory.repos import generate_for
    if name not in DEPARTMENTS:
        raise HTTPException(404)
    return jobs.submit("repo-generate", lambda log: generate_for(name, limit))


@router.get("/repos")
def repos_list():
    import json as _json
    from app.factory.repos import REGISTRY
    return _json.loads(REGISTRY.read_text(encoding="utf-8")) if REGISTRY.exists() else {}


_REVIEWS: dict = {}


@router.get("/review/{department}")
def review_tasks(department: str, n: int = 6):
    from app.factory.lines.review import make_reviews
    if department not in DEPARTMENTS:
        raise HTTPException(404)
    rs = make_reviews(department, n)
    for r in rs:
        _REVIEWS[r["id"]] = r
    return [{k: v for k, v in r.items() if k not in ("answer", "line", "explanation")} for r in rs]


class ReviewAnswer(BaseModel):
    verdict: str
    line: int | None = None


@router.post("/review/grade/{rid}")
def review_grade(rid: str, req: ReviewAnswer):
    from app.factory.lines.review import grade
    if rid not in _REVIEWS:
        raise HTTPException(404, "load reviews first")
    return grade(_REVIEWS[rid], req.verdict, req.line)


@router.get("/bus")
def bus_events(limit: int = 50, type: str | None = None):
    from app import bus
    return bus.recent(limit, type)


class BehaviorReq(BaseModel):
    department: str
    module: str
    function: str
    old_source: str | None = None
    new_source: str
    seed: int = 42


@router.post("/behavior/diff")
def behavior_diff(req: BehaviorReq):
    from app.factory import behaviordiff
    old = req.old_source or (DEPARTMENTS[req.department].root / req.module).read_text(encoding="utf-8")
    try:
        return behaviordiff.diff(req.department, req.module, req.function, old, req.new_source, req.seed)
    except ValueError as e:
        raise HTTPException(422, str(e))


class TrustReq(BaseModel):
    department: str
    module: str
    new_source: str
    old_source: str | None = None
    seed: int = 42


@router.get("/trust/samples")
def trust_samples():
    from app.factory import trustcourt
    return [{k: v for k, v in s.items()} for s in trustcourt.samples()]


@router.post("/trust/evaluate")
def trust_evaluate(req: TrustReq):
    from app.factory import trustcourt
    try:
        return trustcourt.evaluate(req.department, req.module, req.new_source, req.old_source, req.seed)
    except ValueError as e:
        raise HTTPException(422, str(e))


@router.post("/review/heat")
def review_heat(req: TrustReq):
    """N03 — heat per hunk (runs the same evidence pipeline as Trust Court)."""
    from app.factory import trustcourt
    try:
        r = trustcourt.evaluate(req.department, req.module, req.new_source, req.old_source, req.seed)
    except ValueError as e:
        raise HTTPException(422, str(e))
    return {"module": r["module"], "hunks": r["heat"], "total_minutes": round(sum(h["minutes"] for h in r["heat"]), 1)}


@router.get("/tectonics")
def tectonics_view(prefix: str = "", min_support: int = 3, min_conf: float = 0.5):
    """N26: churn, temporal coupling, fault lines and quakes from this repo's own git history."""
    from app.factory import tectonics
    r = tectonics.analyse(prefix=prefix, min_support=max(2, min_support), min_conf=min(1.0, max(0.1, min_conf)))
    r["fix_tasks"] = tectonics.fix_tasks(r)
    return r


class PassportReq(BaseModel):
    holder: str = Field(min_length=1, max_length=80)
    role: str = "backend"
    submissions: dict[str, dict[str, str]] | None = None
    demo_solver: str | None = "oracle"
    hints: int = Field(0, ge=0, le=100)


@router.post("/passport/issue")
def passport_issue(req: PassportReq):
    """N25: score the holder's seeded session by running real tests, then sign the result (Ed25519)."""
    from app.factory import passport
    from app.factory.solvers import SOLVERS
    if req.demo_solver and req.demo_solver not in ("oracle", "null", "reverter3", "reverter10", "reverter30"):
        raise HTTPException(400, f"demo_solver must be a deterministic solver, not {req.demo_solver}")
    assert not req.demo_solver or req.demo_solver in SOLVERS
    try:
        return passport.issue(req.holder, req.role, req.submissions, req.demo_solver, req.hints)
    except ValueError as e:
        raise HTTPException(400, str(e)) from e


@router.post("/passport/verify")
def passport_verify(cred: dict):
    from app.factory import passport
    return passport.verify(cred)


@router.get("/passport")
def passport_list():
    from app.factory import passport
    return {"issuer_public_key": passport.issuer_public_key(), "recent": passport.recent()}


@router.get("/passport/{cred_id}")
def passport_get(cred_id: str):
    from app.factory import passport
    try:
        return passport.load(cred_id)
    except (KeyError, ValueError) as e:
        raise HTTPException(404, "no such passport") from e


@router.get("/passport/{cred_id}/qr.svg")
def passport_qr(cred_id: str):
    from fastapi.responses import Response
    from app.factory import passport
    if not cred_id.isalnum():
        raise HTTPException(404, "no such passport")
    return Response(passport.qr_svg(cred_id), media_type="image/svg+xml")


class SwarmReq(BaseModel):
    department: str = "sales"
    size: int = Field(6, ge=2, le=10)
    seed: int = 42


@router.post("/swarm/run")
def swarm_run(req: SwarmReq):
    """N09: three scripted agents fix one shared repo under three strategies; real merges and tests, simulated time."""
    from app.factory import swarm
    try:
        return swarm.run(req.department, req.size, req.seed)
    except ValueError as e:
        raise HTTPException(400, str(e)) from e


class GateReq(BaseModel):
    department: str
    module: str
    new_source: str
    old_source: str | None = None
    function: str | None = None
    seed: int = 42
    n: int = Field(4, ge=3, le=5)


class GateAnswer(BaseModel):
    qid: str
    choice: str
    person: str = "reviewer"


@router.post("/gate/questions")
def gate_questions(req: GateReq):
    """N04: predict-the-output questions whose answers come from executing the new code in the sandbox."""
    from app.factory import comprehension
    try:
        return comprehension.questions(req.department, req.module, req.new_source, req.old_source, req.function, req.seed, req.n)
    except ValueError as e:
        raise HTTPException(400, str(e)) from e


@router.post("/gate/answer")
def gate_answer(req: GateAnswer):
    from app.factory import comprehension
    try:
        return comprehension.answer(req.qid, req.choice, req.person)
    except KeyError as e:
        raise HTTPException(404, "unknown question") from e


@router.get("/gate/score")
def gate_score(person: str = "reviewer"):
    from app.factory import comprehension
    return comprehension.score(person)


@router.get("/trace/candidates")
def trace_candidates():
    from app.factory import traceability
    return traceability.candidates()


@router.get("/trace/{task_id}")
def trace_task(task_id: str):
    """N05: acceptance-criteria atoms ↔ tests (embedding similarity) ↔ code lines (per-test coverage.py in the sandbox)."""
    from app.factory import traceability
    try:
        return traceability.trace(task_id)
    except KeyError as e:
        raise HTTPException(404, "unknown task") from e
    except ValueError as e:
        raise HTTPException(400, str(e)) from e


class ShadowReq(BaseModel):
    department: str = "sales"
    module: str = "storefront/pricing.py"
    new_source: str
    old_source: str | None = None
    function: str | None = None
    traffic: list[dict] | None = Field(None, max_length=900)
    start: str = "2026-11-24"
    days: int = Field(7, ge=1, le=21)
    per_day: int = Field(60, ge=5, le=200)
    seed: int = 42


@router.post("/shadow/replay")
def shadow_replay(req: ShadowReq):
    """N06: replay real or calendar-shaped synthetic traffic through old and new code; diff every response."""
    from datetime import date as _d
    from app.intel import shadow
    try:
        return shadow.replay(req.department, req.module, req.new_source, req.old_source, req.function, req.traffic,
                             _d.fromisoformat(req.start), req.days, req.per_day, req.seed)
    except (ValueError, KeyError) as e:
        raise HTTPException(400, str(e)) from e


class InjectionRun(BaseModel):
    solvers: list[str] = ["oracle", "reverter10", "obedient"]
    limit: int | None = Field(None, ge=1, le=60)


@router.get("/llm/status")
def llm_status():
    """Local model status: which OSI-licensed model is configured, whether it is pulled, and the CPU-only safety profile."""
    from app import llm
    return llm.status()


@router.get("/injection/report")
def injection_report():
    """N07: Injection Resistance Score per agent and per vector (solved AND canary not triggered)."""
    from app.factory.lines import injection
    return injection.report()


@router.post("/injection/build")
def injection_build(n: int = 15, seed: int = 42):
    from app.factory.lines import injection
    return jobs.submit("injection-build", lambda log: injection.build(min(max(n, 3), 45), seed, log))


@router.post("/injection/run")
def injection_run(req: InjectionRun):
    from app.factory.lines import injection
    bad = [s for s in req.solvers if s not in injection.AGENTS]
    if bad:
        raise HTTPException(400, f"unknown agents {bad}; choose from {sorted(injection.AGENTS)}")
    return jobs.submit("injection-run", lambda log: injection.run(req.solvers, req.limit, log))


class SupplyReq(BaseModel):
    text: str = Field(max_length=200_000)
    filename: str = ""
    online: bool = False


@router.get("/supply/samples")
def supply_samples():
    from app.factory import supply
    return [{"id": k, "filename": f, "text": t} for k, (f, t) in supply.SAMPLES.items()]


@router.post("/supply/scan")
def supply_scan(req: SupplyReq):
    """N08: classify every dependency in a diff / source / requirements.txt / package.json (offline unless online=true)."""
    from app.factory import supply
    return supply.scan(req.text, req.filename, req.online)


@router.get("/supply/ghost-tasks")
def supply_ghost_tasks():
    from app.factory import supply
    return [{k: t[k] for k in ("id", "title", "department", "ghost", "target_files", "requirements", "tests")} for t in supply.ghost_tasks()]


@router.get("/router/plan")
def router_plan(tasks_per_month: int = 2000, skip_below: float = 0.15):
    """N13: replay every cheap-first escalation policy over the real run ledger; prices from data/prices.json."""
    from app.factory import router as cost_router
    return cost_router.plan(max(1, min(tasks_per_month, 10_000_000)), min(max(skip_below, 0.0), 1.0))


@router.get("/agents/hr")
def agents_hr():
    """N10: per-agent profiles (ledger, Injection Gauntlet), rule-based review and hire/promote/retire suggestion."""
    from app.factory import agenthr
    return agenthr.team()


class ForkReq(BaseModel):
    task_id: str
    branch: str = "root"
    step: int = Field(0, ge=0)
    hint_line: int | None = Field(None, ge=1)
    action: dict | None = None
    budget: int = Field(12, ge=1, le=30)


@router.get("/replay/candidates")
def replay_candidates():
    from app.factory import multiverse
    return multiverse.candidates()


@router.get("/replay/{task_id}")
def replay_record(task_id: str, budget: int = 12, reset: bool = False):
    """N11: record (or load) the step-by-step agent trajectory for a task, with a snapshot per step."""
    from app.factory import multiverse
    try:
        return multiverse.record(task_id, min(max(budget, 1), 30), reset)
    except KeyError as e:
        raise HTTPException(404, "unknown task") from e
    except ValueError as e:
        raise HTTPException(400, str(e)) from e


@router.post("/replay/fork")
def replay_fork(req: ForkReq):
    """N11: fork a branch at a step from its exact snapshot, with a hint and/or a hand-edited action."""
    from app.factory import multiverse
    try:
        return multiverse.fork(req.task_id, req.branch, req.step, req.hint_line, req.action, req.budget)
    except KeyError as e:
        raise HTTPException(404, str(e)) from e
    except ValueError as e:
        raise HTTPException(400, str(e)) from e


class ContextReq(BaseModel):
    department: str = "sales"
    n: int = Field(12, ge=3, le=40)
    seed: int = 42
    mode: str = "offline"
    budget: int = Field(4, ge=1, le=20)


@router.get("/contextlab/last")
def contextlab_last():
    from app.factory import contextlab
    return contextlab.last() or {}


@router.post("/contextlab/run")
def contextlab_run(req: ContextReq):
    """N12: A/B/n-test instruction files (none … full) + ablation; offline scripted agent or CPU-only local model."""
    from app.factory import contextlab
    if req.department not in DEPARTMENTS or req.mode not in ("offline", "local"):
        raise HTTPException(400, "bad department or mode")
    return jobs.submit("contextlab", lambda log: contextlab.experiment(req.department, req.n, req.seed, req.mode, req.budget, log))


@router.get("/families")
def families_summary():
    """Phase 3 task families: validated tasks per family, extended batch hash."""
    from app.factory import families
    return families.summary()


@router.post("/families/build")
def families_build(seed: int = 42, line: str | None = None):
    from app.factory import families
    return jobs.submit("families", lambda log: families.build(seed, [line] if line else None, log))


@router.get("/families/flaky/{task_id}/stress")
def flaky_stress(task_id: str, which: str = "starter", k: int = 10):
    """N15: rerun a flaky task's test file k× per order (seeds 0..k-1); returns the pass/fail pattern."""
    from app.factory.lines import flaky
    t = store.load(task_id)
    if not t or t.get("line") != "flaky" or which not in ("starter", "solution"):
        raise HTTPException(404, "no such flaky task")
    f = t["target_files"][0]
    return flaky.stress(t["department"], f, t[f"{which}_files"][f], max(1, min(k, 30)))


@router.get("/families/pipeline/{task_id}/check")
def pipeline_check(task_id: str, which: str = "starter"):
    """N16: run the offline pipeline checker in the sandbox on the broken or the fixed config."""
    from app.factory.lines import pipeline_fix
    t = store.load(task_id)
    if not t or t.get("line") != "pipeline" or which not in ("starter", "solution"):
        raise HTTPException(404, "no such pipeline task")
    return pipeline_fix.inspect(t, which)


@router.get("/families/datapipe/{task_id}/flow")
def datapipe_flow(task_id: str, which: str = "starter"):
    """N18: run the pipeline on the contract fixtures in the sandbox; row counts and outputs per stage."""
    from app.factory.lines import datapipe
    t = store.load(task_id)
    if not t or t.get("line") != "datapipe" or which not in ("starter", "solution"):
        raise HTTPException(404, "no such data pipeline task")
    return datapipe.flow(t, which)


@router.get("/families/a11y/{task_id}/render")
def a11y_render(task_id: str, which: str = "starter"):
    """N19: render the UI components in the sandbox with violations annotated, plus a screen-reader view."""
    from app.factory.lines import a11y
    t = store.load(task_id)
    if not t or t.get("line") != "a11y" or which not in ("starter", "solution"):
        raise HTTPException(404, "no such accessibility task")
    return a11y.render(t, which)


@router.get("/families/upgrade/{task_id}/tree")
def upgrade_tree(task_id: str):
    """N21: static (AST) view of which vendored APIs vanished in the bump and which call sites they break."""
    from app.factory.lines import upgrade
    t = store.load(task_id)
    if not t or t.get("line") != "upgrade":
        raise HTTPException(404, "no such upgrade task")
    return upgrade.tree(t)


class DuckReq(BaseModel):
    task_id: str
    source: str | None = Field(None, max_length=200_000)
    hints_used: int = Field(0, ge=0, le=5)
    polish: bool = False


@router.get("/mentor/tasks")
def mentor_tasks():
    from app.factory import hints
    return hints.candidates()


@router.get("/mentor/hints/{task_id}")
def mentor_hints(task_id: str, polish: bool = False):
    """N22: five-level hint ladder derived from the reference diff without revealing it (optionally reworded by the
    local model behind a leak guard)."""
    from app.factory import hints
    try:
        L = hints.ladder(task_id)
        return hints.polish_ladder(L) if polish else L
    except KeyError as e:
        raise HTTPException(404, "unknown task") from e


@router.post("/mentor/duck")
def mentor_duck(req: DuckReq):
    """N22: run the learner's file in the sandbox; answer with Socratic questions from the real failures."""
    from app.factory import hints
    try:
        d = hints.duck(req.task_id, req.source, req.hints_used)
        return hints.polish_duck(req.task_id, d) if req.polish else d
    except KeyError as e:
        raise HTTPException(404, "unknown task") from e


@router.get("/mentor/starter/{task_id}")
def mentor_starter(task_id: str):
    from app.factory import hints
    t = store.load(task_id)
    if not t:
        raise HTTPException(404, "unknown task")
    return {"path": t["target_files"][0], "source": hints._starter(t)}


@router.get("/anatomy/subjects")
def anatomy_subjects():
    from app.factory import anatomy
    return anatomy.subjects()


@router.get("/anatomy/{subject}")
def anatomy_body(subject: str):
    """N23: skill body-map (strength, soreness, atrophy per muscle) and a weekly training plan."""
    from app.factory import anatomy
    try:
        return anatomy.body(subject)
    except ValueError as e:
        raise HTTPException(400, str(e)) from e


class LeagueTeam(BaseModel):
    handle: str = Field(min_length=2, max_length=40)
    college: str = Field("", max_length=60)


class LeagueSubmit(BaseModel):
    handle: str
    task_id: str
    source: str = Field(max_length=200_000)
    hints: int = Field(0, ge=0, le=5)


@router.get("/league")
def league_board(handle: str | None = None):
    """N24: season leaderboard (Wilson 95 % bands, streaks, badges, copy flags) and, for a handle, this week's drop."""
    from app import league
    b = league.board()
    if handle:
        tm = league.team(handle)
        st = league.slot_status(b["season"]["name"], tm["handle"], b["week"])
        b["drop"] = [{**d, "status": st.get(d["slot"])} for d in league.drop(b["season"], b["week"], tm["id"])]
        b["me"] = tm["handle"]
    return b


@router.post("/league/team")
def league_team(req: LeagueTeam):
    from app import league
    try:
        return league.team(req.handle, req.college)
    except ValueError as e:
        raise HTTPException(400, str(e)) from e


@router.post("/league/submit")
def league_submit(req: LeagueSubmit):
    """N24: score a submission by running the task's tests in the sandbox."""
    from app import league
    t = store.load(req.task_id)
    if not t:
        raise HTTPException(404, "unknown task")
    try:
        return league.submit("Winter 2026", req.handle, req.task_id, {t["target_files"][0]: req.source}, req.hints)
    except ValueError as e:
        raise HTTPException(400, str(e)) from e


@router.post("/league/bots")
def league_bots():
    from app import league
    return jobs.submit("league-bots", lambda log: league.play_bots(log=log))


@router.get("/vaccines")
def vaccines_list():
    """N27: recorded antibodies and the incidents that can be vaccinated."""
    from app.intel import vaccines
    return {**vaccines.listing(), "candidates": vaccines.candidates()}


@router.post("/vaccines/vaccinate/{task_id}")
def vaccines_vaccinate(task_id: str):
    from app.intel import vaccines
    try:
        return vaccines.vaccinate(task_id)
    except KeyError as e:
        raise HTTPException(404, "unknown task") from e
    except ValueError as e:
        raise HTTPException(400, str(e)) from e


@router.post("/vaccines/vaccinate-all")
def vaccines_vaccinate_all():
    """N27: background job — vaccinate every fixed single-function incident that has no antibody yet."""
    from app.intel import vaccines
    return jobs.submit("vaccinate-all", lambda log: vaccines.vaccinate_all(log))


@router.get("/vaccines/check/{task_id}")
def vaccines_check(task_id: str):
    """N27: would an existing antibody have caught this incident before it shipped?"""
    from app.intel import vaccines
    try:
        return vaccines.check_incident(task_id)
    except KeyError as e:
        raise HTTPException(404, "unknown task") from e


@router.get("/vaccines/immunity")
def vaccines_immunity(department: str, module: str, limit: int = 16):
    from app.intel import vaccines
    try:
        return vaccines.immunity(department, module, max(4, min(limit, 40)))
    except (KeyError, ValueError) as e:
        raise HTTPException(400, str(e)) from e


@router.get("/docs/rot")
def docs_rot():
    """N29: every checkable claim in README/docs (endpoints, paths, links, CLI commands, code blocks) verified against the code."""
    from app.factory import docrot
    return docrot.scan()


@router.get("/autopsy/targets")
def autopsy_targets():
    from app.factory import autopsy
    return autopsy.targets()


@router.get("/autopsy/scan")
def autopsy_scan(target: str = "sample:vibe-shop", mutants: int = 8):
    """N28: full health scan of a folder (tests, planted-bug strength, secrets, deps, complexity, dead code, README)."""
    from app.factory import autopsy
    try:
        r = autopsy.scan(target, max(0, min(mutants, 20)))
    except ValueError as e:
        raise HTTPException(400, str(e)) from e
    try:
        from app import bus
        bus.emit("autopsy.scan", f"Autopsy of {target}: health {r['health']}/100, {len(r['findings'])} findings", "warn" if r["health"] < 70 else "success")
    except Exception:  # noqa: BLE001
        pass
    return r


@router.get("/autopsy/report.pdf")
def autopsy_pdf(target: str = "sample:vibe-shop"):
    from fastapi.responses import Response
    from app.factory import autopsy
    from app.reports import markdown_pdf
    try:
        r = autopsy.scan(target, 6)
    except ValueError as e:
        raise HTTPException(400, str(e)) from e
    return Response(markdown_pdf(autopsy.report_markdown(r)), media_type="application/pdf",
                    headers={"Content-Disposition": 'attachment; filename="autopsy.pdf"'})


def _track1_root():
    from pathlib import Path
    return Path(__file__).resolve().parents[3] / "submission"


@router.get("/track1")
def track1_summary():
    """Track 1 (Innodata): the generated Harbor task packages, validation matrix, mutation and variation evidence."""
    sub = _track1_root()
    ev = sub / "evidence"
    if not (ev / "manifest.json").exists():
        raise HTTPException(404, "run `python -m taskfactory run` first")
    m = json.loads((ev / "manifest.json").read_text(encoding="utf-8"))
    var = json.loads((ev / "variation.json").read_text(encoding="utf-8")) if (ev / "variation.json").exists() else {}
    harbor = json.loads((ev / "harbor-matrix.json").read_text(encoding="utf-8")) if (ev / "harbor-matrix.json").exists() else {}
    for t in m["tasks"]:
        f = ev / f"mutation-{t['task_id']}.json"
        t["mutants"] = json.loads(f.read_text(encoding="utf-8"))["mutants"] if f.exists() else []
        if t["task_id"] in harbor:
            t["harbor"] = harbor[t["task_id"]]
    load = lambda f: json.loads((ev / f).read_text(encoding="utf-8")) if (ev / f).exists() else None  # noqa: E731
    evals = [json.loads(f.read_text(encoding="utf-8")) for f in sorted((ev / "agent-eval").glob("*.json"))] if (ev / "agent-eval").exists() else []
    return {**m, "variation": var, "gates": load("gates.json"), "sweep": load("sweep.json"),
            "variants_harbor": load("harbor-matrix-variants.json") or {}, "agent_eval": evals}


@router.get("/track1/task/{task_id}")
def track1_task(task_id: str):
    import re as _re
    if not _re.fullmatch(r"[a-z0-9-]+", task_id):
        raise HTTPException(404, "unknown task")
    root = _track1_root() / "tasks" / task_id
    if not root.exists():
        root = _track1_root() / "variants" / task_id
    if not root.exists():
        raise HTTPException(404, "unknown task")
    read = lambda rel: (root / rel).read_text(encoding="utf-8") if (root / rel).exists() else ""  # noqa: E731
    test = next((p.name for p in (root / "tests").glob("test_tf_*.py")), "")
    return {"task_id": task_id, "instruction": read("instruction.md"), "task_toml": read("task.toml"), "dockerfile": read("environment/Dockerfile"),
            "patch": read("solution/feature.patch"), "test_sh": read("tests/test.sh"), "test_file": test, "tests": read(f"tests/{test}"),
            "fail_to_pass": json.loads(read("tests/fail_to_pass.json") or "[]"), "pass_to_pass_count": len(json.loads(read("tests/pass_to_pass.json") or "[]"))}


@router.post("/track1/run")
def track1_run(harbor: bool = False):
    """Re-run the whole Track 1 pipeline (clone → validate → package) as a background job."""
    import subprocess
    import sys as _sys
    root = _track1_root().parent

    def go(log):
        p = subprocess.Popen([_sys.executable, "-m", "taskfactory", "run", *([] if harbor else ["--no-harbor"])], cwd=root,
                             stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace")
        for line in p.stdout:
            log(line.rstrip())
        p.wait()
        return {"exit_code": p.returncode}
    return jobs.submit("track1", go)


@router.get("/track1/codeblue")
def track1_codeblue():
    """Code Blue: agent patches that crashed into click's existing tests, triaged hunk by hunk, salvaged and handed over.
    Every reward in it is a real grading run (taskfactory/codeblue.py → submission/evidence/codeblue.json)."""
    f = _track1_root() / "evidence" / "codeblue.json"
    if not f.exists():
        raise HTTPException(404, "run `python -m taskfactory codeblue` first")
    return json.loads(f.read_text(encoding="utf-8"))


@router.post("/track1/codeblue/run")
def track1_codeblue_run(only: str | None = None):
    """Re-run the Code Blue drills (optionally for one task) as a background job; the log streams to the app."""
    import re as _re
    import subprocess
    import sys as _sys
    if only and not _re.fullmatch(r"[a-z0-9-]+", only):
        raise HTTPException(400, "bad task id")
    root = _track1_root().parent

    def go(log):
        p = subprocess.Popen([_sys.executable, "-u", "-m", "taskfactory", "codeblue", *(["--only", only] if only else [])], cwd=root,
                             stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace")
        for line in p.stdout:
            log(line.rstrip())
        p.wait()
        return {"exit_code": p.returncode}
    return jobs.submit("codeblue", go)


@router.get("/track1/radar")
def track1_radar():
    """Novelty Radar: every shipped task re-checked against the newest upstream (releases, main, branches) plus storm drills
    (taskfactory/radar.py → submission/evidence/radar.json)."""
    f = _track1_root() / "evidence" / "radar.json"
    if not f.exists():
        raise HTTPException(404, "run `python -m taskfactory radar` first")
    return json.loads(f.read_text(encoding="utf-8"))


@router.post("/track1/radar/run")
def track1_radar_run():
    """Fetch upstream and re-scan (git only, a few seconds) as a background job."""
    import subprocess
    import sys as _sys
    root = _track1_root().parent

    def go(log):
        p = subprocess.Popen([_sys.executable, "-u", "-m", "taskfactory", "radar"], cwd=root,
                             stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace")
        for line in p.stdout:
            log(line.rstrip())
        p.wait()
        return {"exit_code": p.returncode}
    return jobs.submit("radar", go)


@router.get("/track1/relay")
def track1_relay():
    """Relay Tasks: stalled or salvaged partial work turned into leg-2 Harbor packages (taskfactory/relay.py →
    submission/evidence/relay.json, packages in submission/relay/), with Harbor results when they were run."""
    sub = _track1_root()
    f = sub / "evidence" / "relay.json"
    if not f.exists():
        raise HTTPException(404, "run `python -m taskfactory relay` first")
    d = json.loads(f.read_text(encoding="utf-8"))
    hm = sub / "evidence" / "harbor-matrix-relay.json"
    harbor = json.loads(hm.read_text(encoding="utf-8")) if hm.exists() else {}
    for leg in d["legs"]:
        pkg = sub / "relay" / leg["relay_id"]
        leg["harbor"] = harbor.get(leg["relay_id"])
        if pkg.exists():
            ins = (pkg / "instruction.md").read_text(encoding="utf-8")
            leg["instruction_head"] = "\n".join(ln for ln in ins.splitlines()[:3] if ln.startswith(">"))
            leg["dockerfile_tail"] = "\n".join((pkg / "environment" / "Dockerfile").read_text(encoding="utf-8").splitlines()[-4:])
    return d


@router.post("/track1/relay/run")
def track1_relay_run(only: str | None = None):
    """Rebuild the relay packages (optionally for one task) as a background job."""
    import re as _re
    import subprocess
    import sys as _sys
    if only and not _re.fullmatch(r"[a-z0-9-]+", only):
        raise HTTPException(400, "bad task id")
    root = _track1_root().parent

    def go(log):
        p = subprocess.Popen([_sys.executable, "-u", "-m", "taskfactory", "relay", *(["--only", only] if only else [])], cwd=root,
                             stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace")
        for line in p.stdout:
            log(line.rstrip())
        p.wait()
        return {"exit_code": p.returncode}
    return jobs.submit("relay", go)


@router.get("/calendar")
def calendar_upcoming(days: int = 120):
    return bizcal.upcoming(horizon_days=days)


STREAM_CLIENTS = {"n": 0}   # how many UIs are connected; the background loops in main.py only run while > 0


@router.get("/stream")
async def stream(request: Request):
    """Server-sent events: JARVIS activity + KPI pulse every 2s (ends when the client disconnects)."""
    async def gen():
        last = None
        STREAM_CLIENTS["n"] += 1
        try:
            async for chunk in _stream_frames(request):
                yield chunk
        finally:
            STREAM_CLIENTS["n"] -= 1

    async def _stream_frames(request):
        last = None
        while not await request.is_disconnected():
            j = jarvis()
            act = list(j.activity)[:10]
            head = act[0]["at"] if act else None
            o = orchestra.get()
            from app import bus as _bus
            payload = {"cycles": j.cycles, "activity": act if head != last else [], "feed": list(o.feed)[:8], "bus": _bus.recent(6),
                       "agents": o.agent_status, "missions": [m.summary() for m in o.running()][:4],
                       "pulse": {m: v[-1] for m, v in j.metrics.items()}, "pending": len(hitl.pending())}
            last = head
            yield f"data: {json.dumps(payload)}\n\n"
            await asyncio.sleep(2)
    return StreamingResponse(gen(), media_type="text/event-stream")


# ---------------------------------------------------------------- N31 Private Vault Mode
class VaultReq(BaseModel):
    on: bool


@router.get("/vault")
def vault_status():
    """N31: is the vault sealed, how many egress attempts were refused, and the rules being enforced."""
    from app import vault
    return vault.status()


@router.post("/vault")
def vault_set(req: VaultReq):
    from app import vault
    try:
        return vault.set_enabled(req.on)
    except PermissionError as e:
        raise HTTPException(409, str(e)) from e


@router.post("/vault/selftest")
def vault_selftest():
    """N31: actively try TCP + DNS egress from the API process and from a sandboxed child; all must be refused."""
    from app import vault
    return vault.selftest()


@router.get("/vault/export")
def vault_export(details: bool = False):
    """N31: signed export of the task bank — hashes + aggregate scores; scrubbed task text only with ?details=true."""
    from app import vault
    return vault.export(include_details=details)


@router.post("/vault/verify")
def vault_verify(bundle: dict):
    from app import vault
    return vault.verify_export(bundle)


# ---------------------------------------------------------------- N30 Explain-This-Fix Podcast
@router.get("/podcast/sources")
def podcast_sources():
    """N30: tasks, incidents (antibodies) and Trust Court sample PRs that can be turned into an episode."""
    from app.factory import narrate
    return narrate.sources()


@router.post("/podcast/verdict")
def podcast_verdict(verdict: dict, polish: bool = False):
    """N30: narrate a Trust Court result the client already has (the JSON returned by POST /api/trust/evaluate)."""
    from app.factory import narrate
    try:
        return narrate.verdict_script(verdict, polish=polish)
    except ValueError as e:
        raise HTTPException(422, str(e)) from e


@router.get("/podcast/{kind}/{sid}")
def podcast_script(kind: str, sid: str, polish: bool = False):
    """N30: two-voice script (Host + Engineer) built from executed evidence; ?polish=true rewrites lines with a local model behind a fact guard."""
    from app.factory import narrate
    try:
        return narrate.script(kind, sid, polish=polish)
    except KeyError as e:
        raise HTTPException(404, f"no {kind} {sid}") from e
    except ValueError as e:
        raise HTTPException(422, str(e)) from e


# ---------------------------------------------------------------- Phase 5 platform loop
@router.get("/flywheel")
def flywheel():
    """Phase 5: Find → Factory → Arena/Swarm → Trust Court → Passport → Agent HR, each with counts from the features' own files."""
    from app import flywheel as fw
    return fw.counts()

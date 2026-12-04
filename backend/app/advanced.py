"""Backend top picks: B7 Higher-Order Mutants, B5 Overfit Hunter, B2 Ambiguity Radar, B17 IRT 2PL, B3 Freshness Ledger, B16 Skill Tagger."""
from __future__ import annotations

import json
import random
import time
from collections import defaultdict

import numpy as np

from app.config import DATA_DIR, DEPARTMENTS
from app.factory import mutscore, store
from app.factory.candidate import Candidate
from app.factory.lines import mutation
from app.factory.sandbox import run_tests

LEDGER = DATA_DIR / "freshness_ledger.json"
IRT = DATA_DIR / "irt_2pl.json"
OVERFIT = DATA_DIR / "overfit_report.json"


# ---------------------------------------------------------------- B7 Higher-order mutant line
def higher_order(department: str, seed: int = 42, n: int = 2, order: int = 2, log=print) -> list[dict]:
    """Combine `order` killed mutants from *different* functions into one multi-hunk bug. Keep it only if its failing
    tests ⊇ the union of each single mutant's failing tests (it is at least as detectable — and harder to localise)."""
    from app.factory.pipeline import build_task
    matrix = mutscore.load().get("functions", {})
    cands = [c for c in mutation.candidates(department)
             if (c.context["line"], c.kind) not in {(s["line"], s["operator"]) for s in matrix.get(f"{department}:{c.target_symbol}", {}).get("survivors", [])}]
    rng = random.Random(f"{seed}:hom:{department}")
    rng.shuffle(cands)
    made, tries = [], 0
    while len(made) < n and tries < 40:
        tries += 1
        pick, used = [], set()
        for c in cands:
            if c.target_symbol not in used and len(pick) < order:
                if pick and any(p.target_files[0] == c.target_files[0] and abs(p.context["line"] - c.context["line"]) < 2 for p in pick):
                    continue
                pick.append(c); used.add(c.target_symbol)
        rng.shuffle(cands)
        if len(pick) < order:
            break
        files: dict[str, str] = {}
        for c in pick:   # apply edits per file in descending column order so offsets stay valid
            f = c.target_files[0]
            src = files.get(f) or (DEPARTMENTS[department].root / f).read_text(encoding="utf-8")
            from app.factory.lines.mutation import apply_edit, find_edits
            e = next(x for x in find_edits(src, c.context["line"], c.context["line"]) if x.operator == c.kind)
            files[f] = apply_edit(src, e)
        singles = set()
        for c in pick:
            r = run_tests(department, c.starter_files)
            singles |= set(r.failed) | set(r.errors)
        combo = run_tests(department, files)
        if not (set(combo.failed) | set(combo.errors)) >= singles:
            continue
        cand = Candidate(department=department, line="higher-order", kind="+".join(c.kind for c in pick),
                         target_symbol="+".join(c.target_symbol for c in pick),
                         title=f"Bug hunt: {order} interacting defects across {', '.join('`' + c.target_symbol + '`' for c in pick)}",
                         target_files=sorted(files), starter_files=files,
                         solution_files={f: (DEPARTMENTS[department].root / f).read_text(encoding="utf-8") for f in files},
                         skills=sorted({s for c in pick for s in c.skills} | {"multi-fault localisation"}),
                         context={"symptom": "Several behaviours regressed after one release", "docstring": " / ".join(c.context["docstring"] for c in pick),
                                  "operator": "+".join(c.kind for c in pick), "signature": "", "module": ", ".join(sorted(files)),
                                  "complexity": sum(c.context["complexity"] for c in pick), "loc": sum(c.context["loc"] for c in pick),
                                  "line": pick[0].context["line"], "original": "", "mutated": ""},
                         params={"hom": [c.key for c in pick]})
        task = build_task(cand, seed, log)
        if task:
            task["difficulty"]["score"] = round(min(0.99, task["difficulty"]["score"] + 0.25 * (order - 1)), 3)
            task["difficulty"]["bucket"] = "hard" if task["difficulty"]["score"] >= 0.66 else "medium"
            store.add(task)
            made.append(task)
    return made


def higher_order_all(per_dept: int = 1, log=print) -> dict:
    out = []
    for d in DEPARTMENTS:
        out += higher_order(d, n=per_dept, log=log)
    return {"created": len(out), "ids": [t["id"] for t in out]}


# ---------------------------------------------------------------- B5 Overfit Hunter + B2 Ambiguity Radar
def _behaviour(module_src: str, mod_name: str, func: str, inputs: list[tuple]):
    from app.factory.gaphunter import _call, _load_module
    fn = getattr(_load_module(mod_name, module_src), func)
    return [_call(fn, a) for a in inputs]


def overfit_hunt(log=print) -> dict:
    """For every *passing* non-oracle patch in the arena runs, compare its behaviour with the reference on 50–300
    fuzzed inputs (EvalPlus-style). Divergence = the hidden tests are too weak (overfit patch). If two different
    passing patches disagree with each other, the spec itself is ambiguous (Ambiguity Radar)."""
    from app.extras import _runs
    from app.factory.gaphunter import candidate_inputs, harvest_args
    tasks = {t["id"]: t for t in store.load_all()}
    patches: dict[str, list[tuple[str, dict]]] = defaultdict(list)
    for run in _runs():
        for r in run["results"]:
            if r.get("solved") and r.get("patch") and r["task_id"] in tasks:
                patches[r["task_id"]].append((run["solver"], r["patch"]))
    findings = []
    for tid, plist in patches.items():
        t = tasks[tid]
        func = t["target_symbol"].split("+")[0]
        if "." in func:
            continue
        target = t["target_files"][0]
        seeds = harvest_args(t["department"], func)
        inputs = candidate_inputs(seeds)[:300]
        if not inputs:
            continue
        try:
            ref = _behaviour(t["solution_files"][target], f"_ov_ref_{tid}", func, inputs)
        except Exception:  # noqa: BLE001
            continue
        seen = {}
        for solver, patch in plist:
            src = patch.get(target)
            if not src or src in seen:
                continue
            try:
                beh = _behaviour(src, f"_ov_{solver}_{tid}", func, inputs)
            except Exception:  # noqa: BLE001
                continue
            seen[src] = (solver, beh)
            diffs = [i for i, (a, b) in enumerate(zip(ref, beh)) if a != b]
            findings.append({"task_id": tid, "solver": solver, "function": func, "inputs": len(inputs),
                             "divergent": len(diffs), "overfit": bool(diffs),
                             "example": {"input": repr(inputs[diffs[0]]), "reference": repr(ref[diffs[0]]), "patch": repr(beh[diffs[0]])} if diffs else None})
            log(f"  {'OVERFIT' if diffs else 'ok':>7} {tid} by {solver}: {len(diffs)}/{len(inputs)} inputs diverge")
        if len(seen) >= 2:   # ambiguity: two distinct passing patches disagree with each other
            vals = list(seen.values())
            dis = sum(1 for x, y in zip(vals[0][1], vals[1][1]) if x != y)
            findings.append({"task_id": tid, "kind": "ambiguity", "solvers": [vals[0][0], vals[1][0]], "disagree_on": dis, "inputs": len(inputs)})
    out = {"at": time.time(), "patches_checked": sum(1 for f in findings if "solver" in f),
           "overfit": sum(1 for f in findings if f.get("overfit")),
           "ambiguous": sum(1 for f in findings if f.get("kind") == "ambiguity" and f["disagree_on"] > 0), "findings": findings}
    OVERFIT.write_text(json.dumps(out, indent=2), encoding="utf-8", newline="\n")
    return out


# ---------------------------------------------------------------- B17 IRT two-parameter logistic
def irt_fit(iters: int = 3000, lr: float = 0.02) -> dict:
    """Fit P(solve) = σ(a_j (θ_i − b_j)) over the solver × task matrix by gradient ascent with weak priors."""
    from app.extras import _runs
    latest: dict[str, dict[str, int]] = {}
    for run in _runs():
        latest[run["solver"]] = {r["task_id"]: int(r["solved"]) for r in run["results"]}
    solvers = sorted(latest)
    tasks = sorted({t for v in latest.values() for t in v})
    if len(solvers) < 3:
        return {"fitted": False, "reason": "need ≥3 solvers in the arena"}
    Y = np.full((len(solvers), len(tasks)), np.nan)
    for i, s in enumerate(solvers):
        for j, t in enumerate(tasks):
            if t in latest[s]:
                Y[i, j] = latest[s][t]
    M = ~np.isnan(Y); Yz = np.nan_to_num(Y)
    th = np.zeros(len(solvers)); b = np.zeros(len(tasks)); la = np.zeros(len(tasks))  # a = exp(la)
    for _ in range(iters):
        a = np.exp(la)
        z = a[None, :] * (th[:, None] - b[None, :])
        p = 1 / (1 + np.exp(-np.clip(z, -30, 30)))
        g = (Yz - p) * M
        th += lr * ((g * a[None, :]).sum(1) - 0.1 * th)
        b += lr * (-(g * a[None, :]).sum(0) - 0.1 * b)
        la += lr * ((g * (th[:, None] - b[None, :])).sum(0) * a - 0.5 * la)
        th = np.clip(th, -8, 8); b = np.clip(b, -8, 8); la = np.clip(la, -3, 1.5)
    a = np.exp(la)
    solved_by = (Yz * M).sum(0); seen = M.sum(0)
    items = [{"task_id": t, "b": round(float(b[j]), 3), "a": round(float(a[j]), 3), "p_value": round(float(solved_by[j] / max(seen[j], 1)), 3),
              "discriminating": bool(0 < solved_by[j] < seen[j])} for j, t in enumerate(tasks)]
    out = {"fitted": True, "solvers": {s: round(float(th[i]), 3) for i, s in enumerate(solvers)}, "items": items,
           "non_discriminating": sum(1 for x in items if not x["discriminating"]), "n_items": len(items)}
    IRT.write_text(json.dumps(out, indent=2), encoding="utf-8", newline="\n")
    return out


# ---------------------------------------------------------------- B3 Freshness ledger
def ledger() -> dict:
    led = json.loads(LEDGER.read_text(encoding="utf-8")) if LEDGER.exists() else {}
    now = time.strftime("%Y-%m-%d")
    changed = False
    for t in store.load_all():
        if t["id"] not in led:
            led[t["id"]] = {"released_at": now, "content_hash": t["content_hash"]}; changed = True
    if changed:
        LEDGER.write_text(json.dumps(led, indent=2, sort_keys=True), encoding="utf-8", newline="\n")
    return led


def contamination_check(model_cutoff: str) -> dict:
    """LiveCodeBench-style: compare each solver's pass rate on tasks released before vs after a model's cutoff."""
    from app.extras import _runs
    led = ledger()
    out = {}
    for run in _runs():
        pre = [r["solved"] for r in run["results"] if led.get(r["task_id"], {}).get("released_at", "9999") <= model_cutoff]
        post = [r["solved"] for r in run["results"] if led.get(r["task_id"], {}).get("released_at", "0000") > model_cutoff]
        out[run["solver"]] = {"pre_cutoff": round(sum(pre) / len(pre), 3) if pre else None, "n_pre": len(pre),
                              "post_cutoff": round(sum(post) / len(post), 3) if post else None, "n_post": len(post)}
    return {"cutoff": model_cutoff, "by_solver": out,
            "note": "A large pre>post gap suggests the model memorised older tasks. All current tasks are post-cutoff for any model trained before today."}


# ---------------------------------------------------------------- B16 Skill ontology tagger
SKILL_PROTOTYPES = {
    "boundary conditions": "inclusive exclusive threshold at least at most edge case off by one boundary",
    "money & rounding": "price tax discount invoice rupee amount round two decimals currency fee margin",
    "dates & time": "date day month year deadline expiry overdue tenure probation hours schedule",
    "text parsing": "string lowercase strip url parameters keywords subject version parse",
    "statistics": "average percentile z score variance outlier moving average rate percentage",
    "collections & ranking": "sort rank top list dict merge dedupe classify group",
    "validation & errors": "raise ValueError invalid negative must be positive reject",
    "business policy": "policy tier rule approval escalation sla priority eligibility",
}


_SKILL_CACHE: dict[tuple, list[dict]] = {}


def skill_tags(top: int = 2) -> list[dict]:
    """Embedding-based skill tags per task. Embedding every task costs ~30 s on a CPU, so the result is cached against a
    fingerprint of the task set (ids + content hashes) and recomputed only when the tasks change."""
    tasks = store.load_all()
    key = (top, tuple((t["id"], t.get("content_hash", "")) for t in tasks))
    if key not in _SKILL_CACHE:
        _SKILL_CACHE.clear()
        _SKILL_CACHE[key] = _skill_tags(tasks, top)
    return _SKILL_CACHE[key]


def _skill_tags(tasks: list[dict], top: int) -> list[dict]:
    from app.ml.models import embed
    names = list(SKILL_PROTOTYPES)
    P = embed(list(SKILL_PROTOTYPES.values()))
    T = embed([f"{t['title']} {t['requirements']['markdown'][:400]}" for t in tasks])
    out = []
    for t, v in zip(tasks, T if T is not None else [None] * len(tasks)):
        if v is None or P is None:
            out.append({"id": t["id"], "skills": t["skills"][:top]}); continue
        sims = P @ v
        order = np.argsort(-sims)[:top]
        out.append({"id": t["id"], "department": t["department"], "skills": [names[i] for i in order],
                    "scores": [round(float(sims[i]), 3) for i in order]})
    return out

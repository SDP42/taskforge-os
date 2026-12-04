"""N01 Trust Court — "should I merge this AI PR?"  ·  N03 Reviewer Heat-Vision — "where should a human look?"

Evidence (all execution-verified):
  1. existing tests run against the PR (regressions = tests that passed before and fail now)
  2. Behaviour Diff Lens (N02) on every changed function (behaviour changes the tests did not notice)
  3. targeted mutants on ONLY the changed lines of the new code (surviving mutant = the PR's area is under-tested)
  4. revenue-at-risk of the touched functions (intel/risk)
Verdict: REJECT (regressions) · NEEDS WORK (untested behaviour change or weak tests on changed lines) · APPROVE.
"""
from __future__ import annotations

import ast
import difflib
import hashlib
import random

from app.config import DEPARTMENTS
from app.factory import behaviordiff
from app.factory.lines.mutation import apply_edit, find_edits
from app.factory.sandbox import run_tests
from app.factory.scanner import cyclomatic


def _functions(src: str) -> dict[str, tuple[int, int, str]]:
    out = {}
    try:
        tree = ast.parse(src)
    except SyntaxError:
        return out
    lines = src.splitlines()
    for node in tree.body:
        if isinstance(node, ast.FunctionDef):
            out[node.name] = (node.lineno, node.end_lineno or node.lineno, "\n".join(lines[node.lineno - 1:node.end_lineno]))
    return out


def changed_functions(old: str, new: str) -> list[dict]:
    fo, fn = _functions(old), _functions(new)
    out = []
    for name, (s, e, body) in fn.items():
        if name not in fo or fo[name][2] != body:
            cx_old = cyclomatic(ast.parse(fo[name][2])) if name in fo else 0
            out.append({"name": name, "start": s, "end": e, "new": name not in fo,
                        "complexity_delta": cyclomatic(ast.parse(body)) - cx_old})
    return out


def changed_lines(old: str, new: str) -> set[int]:
    sm = difflib.SequenceMatcher(None, old.splitlines(), new.splitlines())
    out: set[int] = set()
    for tag, _, _, j1, j2 in sm.get_opcodes():
        if tag in ("replace", "insert"):
            out.update(range(j1 + 1, j2 + 1))
    return out


def hunks(path: str, old: str, new: str) -> list[dict]:
    """Unified-diff hunks with the new-file line span each one covers."""
    out, cur = [], None
    for line in difflib.unified_diff(old.splitlines(), new.splitlines(), f"a/{path}", f"b/{path}", lineterm="", n=2):
        if line.startswith("@@"):
            parts = line.split()
            start = int(parts[2].split(",")[0][1:])
            cur = {"header": line, "lines": [], "new_start": start}
            out.append(cur)
        elif cur is not None and not line.startswith(("---", "+++")):
            cur["lines"].append(line)
    for h in out:
        n_new = sum(1 for ln in h["lines"] if not ln.startswith("-"))
        h["new_end"] = h["new_start"] + max(n_new - 1, 0)
        h["added"] = sum(1 for ln in h["lines"] if ln.startswith("+"))
        h["removed"] = sum(1 for ln in h["lines"] if ln.startswith("-"))
    return out


def evaluate(department: str, module: str, new_source: str, old_source: str | None = None, seed: int = 42,
             max_mutants: int = 12) -> dict:
    if department not in DEPARTMENTS:
        raise ValueError(f"unknown department {department}")
    root = DEPARTMENTS[department].root
    old = old_source if old_source is not None else (root / module).read_text(encoding="utf-8")
    if old == new_source:
        raise ValueError("the PR does not change this file")
    funcs = changed_functions(old, new_source)
    # 1) regressions
    base = run_tests(department)
    after = run_tests(department, {module: new_source})
    regressions = sorted(set(base.passed) - set(after.passed))
    # 2) behaviour diff per changed function
    behaviour = []
    for f in funcs:
        if f["new"]:
            continue
        bd = behaviordiff.diff(department, module, f["name"], old, new_source, seed)
        behaviour.append({"function": f["name"], "inputs": bd.get("inputs", 0), "changed": bd.get("changed_count", 0),
                          "clusters": bd.get("clusters", []), "examples": bd.get("changed", [])[:5], "points": bd.get("points", [])})
    # 3) targeted mutants on changed lines only
    lines = changed_lines(old, new_source)
    edits = [e for e in find_edits(new_source, 1, len(new_source.splitlines())) if e.line in lines]
    random.Random(f"{seed}:{module}").shuffle(edits)
    mutants = []
    for e in edits[:max_mutants]:
        r = run_tests(department, {module: apply_edit(new_source, e)})
        mutants.append({"line": e.line, "operator": e.operator, "original": e.original, "mutated": e.replacement,
                        "killed": bool(r.failed or r.errors or r.collection_error)})
    survivors = [m for m in mutants if not m["killed"]]
    # 4) business risk
    from app.intel import risk
    from app.intel.jarvis import get as jarvis
    fr = {r["function"]: r for r in risk.function_risk(jarvis()) if r["department"] == department}
    rupees = sum(fr.get(f["name"], {}).get("impact_inr_per_hour", 0) for f in funcs)
    # verdict + ranked reasons
    reasons = []
    for t in regressions:
        reasons.append({"weight": 1.0, "side": "against", "kind": "regression", "text": f"Existing test now fails: {t.split('::')[-1]}"})
    for b in behaviour:
        if b["changed"]:
            tested = not regressions
            reasons.append({"weight": 0.7 if tested else 0.4, "side": "against", "kind": "behaviour",
                            "text": f"`{b['function']}` behaves differently on {b['changed']}/{b['inputs']} probed inputs"
                                    + (" and no existing test noticed" if tested else "")})
    if mutants:
        ratio = len(survivors) / len(mutants)
        if survivors:
            reasons.append({"weight": 0.3 + 0.4 * ratio, "side": "against", "kind": "weak-tests",
                            "text": f"{len(survivors)}/{len(mutants)} bugs planted in the changed lines went unnoticed by the tests"})
        else:
            reasons.append({"weight": 0.5, "side": "for", "kind": "strong-tests", "text": f"All {len(mutants)} bugs planted in the changed lines were caught"})
    if not regressions:
        reasons.append({"weight": 0.6, "side": "for", "kind": "suite-green", "text": f"Full suite still green ({len(after.passed)} tests)"})
    if not any(b["changed"] for b in behaviour) and behaviour:
        reasons.append({"weight": 0.6, "side": "for", "kind": "no-behaviour-change", "text": "No behaviour change on any probed input (pure refactor)"})
    if rupees:
        reasons.append({"weight": min(0.5, rupees / 200000), "side": "context", "kind": "risk", "text": f"Touches code worth ₹{rupees:,.0f}/hour if it breaks"})
    reasons.sort(key=lambda r: -r["weight"])
    against = sum(r["weight"] for r in reasons if r["side"] == "against")
    favour = sum(r["weight"] for r in reasons if r["side"] == "for")
    if regressions:
        verdict = "REJECT"
    elif any(r["kind"] in ("behaviour", "weak-tests") and r["weight"] >= 0.45 for r in reasons):
        verdict = "NEEDS WORK"
    else:
        verdict = "APPROVE"
    diff_text = "".join(difflib.unified_diff(old.splitlines(True), new_source.splitlines(True), f"a/{module}", f"b/{module}"))
    result = {"department": department, "module": module, "seed": seed, "verdict": verdict, "balance": round(favour - against, 3),
              "for": round(favour, 3), "against": round(against, 3), "reasons": reasons, "changed_functions": funcs,
              "regressions": regressions, "tests_after": {"passed": len(after.passed), "failed": len(after.failed) + len(after.errors)},
              "behaviour": behaviour, "mutants": mutants, "risk_inr_per_hour": round(rupees), "diff": diff_text,
              "pr_hash": hashlib.sha256(new_source.encode()).hexdigest()}
    result["heat"] = heat(result, old, new_source)
    result["comment"] = comment(result)
    try:
        from app import bus
        bus.emit("trust.verdict", f"Trust Court: {verdict} for {module}", {"APPROVE": "success", "NEEDS WORK": "warn", "REJECT": "error"}[verdict],
                 seed=seed, hashes=[result["pr_hash"]], data={"department": department, "against": result["against"]})
    except Exception:  # noqa: BLE001
        pass
    return result


def heat(result: dict, old: str, new: str) -> list[dict]:
    """N03 — score every hunk 0..1 and estimate review minutes."""
    hs = hunks(result["module"], old, new)
    funcs = result["changed_functions"]
    bmap = {b["function"]: b for b in result["behaviour"]}
    out = []
    for h in hs:
        span = range(h["new_start"], h["new_end"] + 1)
        fn = next((f for f in funcs if any(f["start"] <= ln <= f["end"] for ln in span)), None)
        surv = sum(1 for m in result["mutants"] if not m["killed"] and m["line"] in span)
        b = bmap.get(fn["name"]) if fn else None
        beh = (b["changed"] / max(b["inputs"], 1)) if b else 0.0
        cx = max(fn["complexity_delta"], 0) if fn else 0
        smell = min(1.0, (h["added"] / 25) + (sum(1 for ln in h["lines"] if ln.startswith("+") and (" if " in ln or ln.strip("+ ").startswith(("if", "elif", "for", "while")))) / 6))
        risk_part = min(1.0, result["risk_inr_per_hour"] / 150000) if fn else 0
        score = min(1.0, 0.35 * min(surv, 2) / 2 + 0.25 * min(beh * 4, 1) + 0.15 * min(cx / 3, 1) + 0.15 * risk_part + 0.10 * smell
                    + (0.4 if any(t for t in result["regressions"]) and fn else 0))
        out.append({**h, "function": fn["name"] if fn else None, "score": round(score, 3), "surviving_mutants": surv,
                    "behaviour_ratio": round(beh, 3), "minutes": round(0.4 + (h["added"] + h["removed"]) * 0.15 + score * 4, 1),
                    "why": [w for w, c in (("surviving mutants", surv), ("behaviour change", beh > 0), ("complexity up", cx > 0),
                                          ("high ₹ risk", risk_part > 0.3), ("AI-smell (long / branchy)", smell > 0.5)) if c]})
    return sorted(out, key=lambda h: -h["score"])


def comment(r: dict) -> str:
    icon = {"APPROVE": "✅", "NEEDS WORK": "🟠", "REJECT": "⛔"}[r["verdict"]]
    lines = [f"## {icon} TaskForge Trust Court: **{r['verdict']}**", "",
             f"`{r['module']}` · seed {r['seed']} · tests after PR: {r['tests_after']['passed']} passed / {r['tests_after']['failed']} failed", "",
             "### Evidence (ranked)"]
    for x in r["reasons"]:
        lines.append(f"- {'❌' if x['side'] == 'against' else '✔️' if x['side'] == 'for' else 'ℹ️'} {x['text']} _(weight {x['weight']:.2f})_")
    if r["heat"]:
        lines += ["", "### Where to look first"]
        for h in r["heat"][:3]:
            lines.append(f"- `{h['header']}` — heat {h['score']:.2f}, ~{h['minutes']} min ({', '.join(h['why']) or 'routine'})")
    lines += ["", f"<sub>PR hash `{r['pr_hash'][:16]}` · every number above comes from executed tests, not model opinion.</sub>"]
    return "\n".join(lines)


def samples() -> list[dict]:
    """Three realistic 'AI-written PRs' on the storefront for demos: a sneaky bug, an under-tested feature, a safe refactor."""
    root = DEPARTMENTS["sales"].root
    pricing = (root / "storefront/pricing.py").read_text(encoding="utf-8")
    return [
        {"id": "pr-shipping", "title": "AI PR: 'tidy shipping threshold logic'", "department": "sales", "module": "storefront/pricing.py",
         "new_source": pricing.replace("0.0 if subtotal >= FREE_SHIPPING_THRESHOLD else FLAT_SHIPPING",
                                       "0.0 if subtotal > FREE_SHIPPING_THRESHOLD else FLAT_SHIPPING")},
        {"id": "pr-bulk", "title": "AI PR: 'add a 60+ unit wholesale tier'", "department": "sales", "module": "storefront/pricing.py",
         "new_source": pricing.replace("    if quantity >= 50:\n        return round(unit_price * 0.90, 2)",
                                       "    if quantity >= 60:\n        return round(unit_price * 0.88, 2)\n    if quantity >= 50:\n        return round(unit_price * 0.90, 2)")},
        {"id": "pr-refactor", "title": "AI PR: 'refactor sales_tax for readability'", "department": "sales", "module": "storefront/pricing.py",
         "new_source": pricing.replace("    return round(amount * rate_percent / 100, 2)",
                                       "    tax = amount * rate_percent / 100\n    return round(tax, 2)")},
    ]

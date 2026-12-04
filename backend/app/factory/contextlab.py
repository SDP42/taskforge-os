"""N12 Context Lab — does my AGENTS.md / CLAUDE.md actually help?

A/B/n-tests instruction-file variants on a task set with one solver and reports pass rate with a bootstrap 95 % CI,
context tokens and cost, then ablates the richest variant one section at a time to find lines that never matter.

Variants are generated from the real codebase: none · short (one line) · long (every docstring and signature) ·
architecture (module → functions with one-line purpose) · test-map (which tests exercise which function + how to run
them) · full (architecture + test-map + style notes).

Solver modes
* offline (default, deterministic): a budget-limited repair agent that ONLY uses what the instruction file tells it to
  steer its search — e.g. with a test map it maps the failing tests to the functions they exercise and edits those
  first; with architecture notes it matches the task text to function purposes. It measures the harness honestly;
  it is not an LLM and the UI says so.
* local model (optional): the instruction file is sent as the system prompt to the guarded CPU-only local model.
"""
from __future__ import annotations

import hashlib
import json
import random
import re
import time

from app.config import DATA_DIR, DEPARTMENTS
from app.factory import store
from app.factory.lines.mutation import CMP_SWAP, apply_edit, find_edits
from app.factory.sandbox import run_tests
from app.factory.scanner import codebase_files, scan_department, test_references

CACHE = DATA_DIR / "contextlab.json"
VARIANTS = ["none", "short", "long", "architecture", "test-map", "full"]
SECTION_RE = re.compile(r"^## (.+)$", re.M)
_test_cache: dict[str, bool] = {}


# ---------------------------------------------------------------- instruction files built from the repo
def sections(department: str) -> dict[str, str]:
    funcs = scan_department(department)
    refs = test_references(department)
    arch = ["## Architecture"] + [f"- `{f.module}::{f.name}` — {f.docstring.splitlines()[0] if f.docstring else 'no docstring'}" for f in funcs]
    tmap = ["## Tests", "Run `pytest -q`. Which tests exercise which function:"]
    for f in funcs:
        short = f.name.split(".")[-1]
        if refs.get(short):
            tmap.append(f"- `{f.name}` ← " + ", ".join(t.split("::")[-1] for t in refs[short][:6]))
    style = ["## Style", "- Keep functions small and pure.", "- Use type hints.", "- Prefer early returns.", "- Round money to 2 decimals.",
             "- Write a docstring for every public function.", "- Do not add dependencies."]
    longdoc = ["## Code reference"] + [f"### {f.module}::{f.name}\n`{f.signature}`\n{f.docstring}\n" for f in funcs]
    return {"architecture": "\n".join(arch), "test-map": "\n".join(tmap), "style": "\n".join(style), "long": "\n".join(longdoc)}


def variant(department: str, name: str, drop: str | None = None) -> str:
    s = sections(department)
    head = f"# AGENTS.md · {department}\n"
    parts = {"none": [], "short": ["Fix the bug and run `pytest -q`."], "long": [s["long"]], "architecture": [s["architecture"]],
             "test-map": [s["test-map"]], "full": [s["architecture"], s["test-map"], s["style"]]}[name]
    if drop:
        parts = [p for p in parts if not p.startswith(f"## {drop}")]
    return (head + "\n\n".join(parts)) if parts else ""


def tokens(text: str) -> int:
    return len(re.findall(r"\w+|[^\w\s]", text))      # word-piece-ish count; same ruler for every variant


# ---------------------------------------------------------------- the context-reading scripted agent
def _passes(task: dict, target: str, src: str) -> bool:
    key = hashlib.sha256((task["id"] + src).encode()).hexdigest()
    if key not in _test_cache:
        run = run_tests(task["department"], {**task["starter_files"], target: src})
        need = task["tests"]["fail_to_pass"] + task["tests"]["pass_to_pass"]
        _test_cache[key] = all(t in run.passed for t in need)
    return _test_cache[key]


def _spans(src: str) -> dict[str, tuple[int, int]]:
    import ast
    out = {}
    for n in ast.walk(ast.parse(src)):
        if isinstance(n, ast.FunctionDef):
            out[n.name] = (n.lineno, n.end_lineno or n.lineno)
    return out


def solve(task: dict, context: str, budget: int = 4) -> dict:
    """Try up to `budget` single-token edits; the ORDER is the only thing the instruction file can change."""
    target = task["target_files"][0]
    src = {**codebase_files(task["department"]), **task["starter_files"]}[target]
    inverse = {v[0]: v[1] for v in CMP_SWAP.values()}
    edits = []
    for e in find_edits(src, 1, len(src.splitlines())):
        if e.operator == "const_shift":
            try:
                v = float(e.original)
                e.replacement = repr(int(v) - 1) if e.original.lstrip("-").isdigit() else repr(round(v / 1.1, 4))
            except ValueError:
                continue
        elif e.operator == "cmp_flip":
            e.replacement = inverse.get(e.original, e.replacement)
        edits.append(e)
    spans = _spans(src)
    focus: set[str] = set()
    used = []
    if "## Tests" in context:   # map failing tests → functions they exercise (needs the test map)
        failing = {t.split("::")[-1] for t in task["tests"]["fail_to_pass"]}
        for m in re.finditer(r"^- `([\w.]+)` ← (.+)$", context, re.M):
            if failing & {x.strip() for x in m.group(2).split(",")}:
                focus.add(m.group(1).split(".")[-1])
        if focus:
            used.append("test-map")
    if not focus and ("## Architecture" in context or "## Code reference" in context):   # match task words to function purposes
        words = set(re.findall(r"[a-z]{4,}", task["requirements"]["markdown"].lower()))
        best = []
        pats = [r"^- `[\w/.]+::([\w.]+)` — (.+)$", r"^### [\w/.]+::([\w.]+)\n`[^`]*`\n(.+)$"]   # architecture bullets / code reference
        for pat in pats:
            for m in re.finditer(pat, context, re.M):
                overlap = len(words & set(re.findall(r"[a-z]{4,}", m.group(2).lower())))
                best.append((overlap, m.group(1).split(".")[-1]))
        best.sort(reverse=True)
        if best and best[0][0] > 0:
            focus = {n for o, n in best[:2] if o == best[0][0]}
            used.append("architecture")
    in_focus = lambda e: any(spans.get(f, (0, -1))[0] <= e.line <= spans.get(f, (0, -1))[1] for f in focus)  # noqa: E731
    edits.sort(key=lambda e: (not in_focus(e), e.operator != "cmp_flip", e.operator == "const_shift", e.line, e.col))
    for i, e in enumerate(edits[:budget]):
        cand = apply_edit(src, e)
        if _passes(task, target, cand):
            return {"solved": True, "steps": i + 1, "used": used}
    return {"solved": False, "steps": min(budget, len(edits)), "used": used}


def _local_model(task: dict, context: str) -> dict:
    from app import llm
    target = task["target_files"][0]
    src = {**codebase_files(task["department"]), **task["starter_files"]}[target]
    msgs = ([{"role": "system", "content": context}] if context else []) + [{"role": "user", "content":
            f"TASK:\n{task['requirements']['markdown']}\n\nFILE `{target}`:\n```python\n{src}\n```\nReturn ONLY the full corrected file in one ```python block."}]
    out = llm.chat(msgs)
    m = re.search(r"```(?:python)?\n(.*?)```", out["text"], re.S)
    body = m.group(1) if m else out["text"]
    return {"solved": _passes(task, target, body), "steps": 1, "used": ["llm"], "tokens": out["prompt_tokens"] + out["completion_tokens"],
            "code_block": bool(m), "lines": len(body.splitlines()), "expected_lines": len(src.splitlines()), "seconds": out["seconds"]}


# ---------------------------------------------------------------- experiment
def bootstrap(xs: list[int], n: int = 1000, seed: int = 42) -> tuple[float, float]:
    if not xs:
        return (0.0, 0.0)
    rng = random.Random(seed)
    means = sorted(sum(rng.choice(xs) for _ in xs) / len(xs) for _ in range(n))
    return round(means[int(0.025 * n)], 3), round(means[int(0.975 * n) - 1], 3)


def _tasks(department: str, n: int, seed: int) -> list[dict]:
    pool = [t for t in store.load_all() if t["department"] == department and t["line"] == "mutation" and len(t["target_files"]) == 1]
    pool.sort(key=lambda t: t["id"])
    random.Random(f"ctx:{seed}").shuffle(pool)
    return pool[:n]


def experiment(department: str = "sales", n: int = 12, seed: int = 42, mode: str = "offline", budget: int = 4, log=print) -> dict:
    if department not in DEPARTMENTS:
        raise ValueError(f"unknown department {department}")
    if mode not in ("offline", "local"):
        raise ValueError("mode must be offline or local")
    if mode == "local":
        from app import llm
        if not llm.available():
            raise ValueError(f"local model unavailable: {llm.status().get('reason')}")
    from app.factory import router
    price = next((t.get("inr_per_1k_tokens", 1.2) for t in router.prices()["tiers"] if t["kind"] == "api"), 1.2)
    tasks = _tasks(department, n, seed)
    if not tasks:
        raise ValueError(f"no single-file mutation tasks in {department}")

    def run_variant(name: str, text: str) -> dict:
        res = []
        for t in tasks:
            r = _local_model(t, text) if mode == "local" else solve(t, text, budget)
            res.append(r)
            if mode == "local":   # per-call evidence, so a broken run is visible instead of looking like a finding
                log(f"   {name:13} {t['id']} {'✓' if r['solved'] else '✕'} code_block={r['code_block']} lines {r['lines']}/{r['expected_lines']} · {r['seconds']}s")
        xs = [int(r["solved"]) for r in res]
        tk = tokens(text)
        return {"variant": name, "pass_rate": round(sum(xs) / len(xs), 3), "ci95": bootstrap(xs, seed=seed), "solved": sum(xs), "n": len(xs),
                "mean_steps": round(sum(r["steps"] for r in res) / len(res), 2), "context_tokens": tk,
                "cost_per_task_inr": round(tk / 1000 * price, 3), "used": sorted({u for r in res for u in r["used"]}), "per_task": xs}

    out = []
    for v in VARIANTS:
        text = variant(department, v)
        out.append(run_variant(v, text))
        log(f"{v:13} pass {out[-1]['pass_rate']:.0%} CI {out[-1]['ci95']} · {out[-1]['context_tokens']} tokens")
    full = next(x for x in out if x["variant"] == "full")
    ablation = []
    for sec in ("Architecture", "Tests", "Style"):
        text = variant(department, "full", drop=sec)
        r = run_variant(f"full − {sec}", text)
        r["section"] = sec
        r["delta"] = round(r["pass_rate"] - full["pass_rate"], 3)
        r["tokens_saved"] = full["context_tokens"] - r["context_tokens"]
        r["verdict"] = "keep — removing it hurts" if r["delta"] < 0 else "prune — never changed an outcome"
        ablation.append(r)
        log(f"ablate {sec:12} Δ {r['delta']:+.0%} · saves {r['tokens_saved']} tokens → {r['verdict']}")
    base = next(x for x in out if x["variant"] == "none")
    stable = True
    if mode == "local":   # repeat the baseline at the end: if it moved, the model/runtime drifted during the run
        again = run_variant("none (repeat)", variant(department, "none"))
        stable = again["per_task"] == base["per_task"]
        log(f"stability check: none {base['per_task']} vs repeat {again['per_task']} → {'stable' if stable else 'UNSTABLE — do not trust this run'}")
    result = {"department": department, "seed": seed, "mode": mode, "budget": budget, "tasks": [t["id"] for t in tasks], "variants": out,
              "baseline": base["variant"], "ablation": ablation, "texts": {v: variant(department, v) for v in VARIANTS}, "at": int(time.time()),
              "price_inr_per_1k_tokens": price, "stable": stable,
              "note": "offline mode uses a scripted context-reading repair agent (deterministic), not an LLM" if mode == "offline" else "local CPU-only model"}
    if stable:
        CACHE.write_text(json.dumps(result), encoding="utf-8", newline="\n")   # an unstable local run is returned but never replaces the saved result
    try:
        from app import bus
        best = max(out, key=lambda x: (x["pass_rate"], -x["context_tokens"]))
        bus.emit("contextlab.run", f"Context Lab: best instructions for {department} = {best['variant']} ({best['pass_rate']:.0%})", "info", seed=seed)
    except Exception:  # noqa: BLE001
        pass
    return result


def last() -> dict | None:
    try:
        return json.loads(CACHE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None

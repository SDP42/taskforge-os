"""N30 Explain-This-Fix Podcast — turn a task, an incident (antibody) or a Trust Court verdict into a two-voice spoken
walkthrough (Host + Engineer).

The script is built deterministically from structured evidence (the reference diff, the recorded failing-test output,
the validation counts, the antibody's witness input), so every number spoken comes from the data. Each line can point
at code lines so the UI highlights them in sync with the voice. Optional `polish=True` rewrites lines with a local model
(app.llm) behind a fact guard: a rewritten line is kept only if every number and code identifier of the original survives;
otherwise the template line stays. Offline / no model → template only, and the result says so (`mode`).
"""
from __future__ import annotations

import hashlib
import json
import re

WPS = 2.6   # ~155 words per minute, typical speech-synthesis pace
_CACHE: dict[str, dict] = {}


def _seg(speaker: str, text: str, ref: dict | None = None, kind: str = "talk") -> dict:
    return {"speaker": speaker, "text": re.sub(r"\s+", " ", text.replace("`", "")).strip(), "ref": ref, "kind": kind}


def _say_test(node: str) -> str:
    name = node.split("::")[-1]
    return name.removeprefix("test_").replace("_", " ")


def _val(v) -> str:
    """Probe outputs are ['ok', repr] or ['error', name]; speak just the value."""
    if isinstance(v, (list, tuple)) and len(v) == 2 and v[0] in ("ok", "error", "raises"):
        return str(v[1]) if v[0] == "ok" else f"an error ({v[1]})"
    return str(v)


def _hunks(patch: str) -> list[dict]:
    """Hunks of a unified diff with new-file line ranges and the removed/added lines."""
    out, cur, new_ln = [], None, 0
    for line in patch.splitlines():
        m = re.match(r"@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@", line)
        if m:
            cur = {"start": int(m.group(1)), "removed": [], "added": [], "added_lines": []}
            new_ln = int(m.group(1))
            out.append(cur)
            continue
        if cur is None or line.startswith(("+++", "---")):
            continue
        if line.startswith("+"):
            cur["added"].append(line[1:])
            cur["added_lines"].append(new_ln)
            new_ln += 1
        elif line.startswith("-"):
            cur["removed"].append(line[1:])
        else:
            new_ln += 1
    for h in out:
        lines = h["added_lines"] or [h["start"] + 3]
        h["lines"] = [min(lines), max(lines)]
    return out


def _finish(kind: str, sid: str, title: str, segments: list[dict], code: dict | None, provenance: dict, polish: bool) -> dict:
    mode, model = "template", None
    if polish:
        segments, mode, model = _polish(segments)
    t = 0.0
    for s in segments:
        s["words"] = len(s["text"].split())
        s["start_s"] = round(t, 2)
        s["dur_s"] = round(max(1.2, s["words"] / WPS), 2)
        t += s["dur_s"] + 0.35
    body = {"kind": kind, "id": sid, "title": title, "segments": [{k: s[k] for k in ("speaker", "text", "ref")} for s in segments]}
    script = {"kind": kind, "id": sid, "title": title, "segments": segments, "code": code, "mode": mode, "model": model,
              "duration_s": round(t, 1), "words": sum(s["words"] for s in segments), "speakers": ["Host", "Engineer"],
              "script_hash": hashlib.sha256(json.dumps(body, sort_keys=True).encode()).hexdigest(), "provenance": provenance}
    try:
        from app import bus
        bus.emit("podcast.script", f"Podcast: {title[:70]}", "info", hashes=[script["script_hash"]],
                 data={"kind": kind, "id": sid, "duration_s": script["duration_s"], "mode": mode})
    except Exception:  # noqa: BLE001
        pass
    return script


# ---------------------------------------------------------------- sources
def sources(limit: int = 30) -> dict:
    from app.factory import store, trustcourt
    from app.intel import vaccines
    tasks = sorted(store.load_all(), key=lambda t: (t.get("line") != "mutation", t["id"]))
    seen, picked = set(), []
    for t in tasks:   # one per (line, department) first, so the list shows variety
        key = (t.get("line"), t["department"])
        if key in seen:
            continue
        seen.add(key)
        picked.append({"kind": "task", "id": t["id"], "title": t["title"], "group": t.get("line")})
    abs_ = vaccines.listing().get("antibodies", [])
    return {"task": picked[:limit],
            "incident": [{"kind": "incident", "id": a["id"], "title": f"Incident in {a['function']} ({a['module']})", "group": a["department"]} for a in abs_[:limit]],
            "verdict": [{"kind": "verdict", "id": s["id"], "title": s["title"], "group": "trust court"} for s in trustcourt.samples()]}


# ---------------------------------------------------------------- task
def task_script(task_id: str, polish: bool = False) -> dict:
    from app.factory import store
    t = store.load(task_id)
    if not t:
        raise KeyError(task_id)
    f2p, p2p = t["tests"]["fail_to_pass"], t["tests"]["pass_to_pass"]
    val = t.get("validation") or {}
    target = t["target_files"][0]
    fixed = (t.get("solution_files") or {}).get(target, "")
    hunks = _hunks(t.get("solution_patch") or "")
    sym = t.get("target_symbol") or target
    dept = t["department"]
    req = t.get("requirements") or {}
    crit = req.get("acceptance_criteria") or []
    first_symptom = next(iter((val.get("symptoms") or {}).items()), None)
    S = []
    S.append(_seg("Host", f"Welcome to Explain This Fix. Today: {t['title'].rstrip('.')}. It comes from the {dept} codebase, in the file {target}.", kind="intro"))
    S.append(_seg("Engineer", f"Right. This is a {t.get('line', 'factory')} task, difficulty {(t.get('difficulty') or {}).get('bucket', 'unrated')}. "
                              f"The skills it exercises are {', '.join(t.get('skills') or ['general debugging'])}."))
    if first_symptom:
        node, msg = first_symptom
        msg_line = msg.splitlines()[0][:160]
        S.append(_seg("Host", f"So how did anyone notice? What actually fails?"))
        S.append(_seg("Engineer", f"The {_say_test(node)} test fails on the starting code. Its message is: {msg_line}.", kind="evidence"))
    if crit:
        S.append(_seg("Host", "And what does done look like?"))
        S.append(_seg("Engineer", "The ticket lists " + str(len(crit)) + " acceptance criteria: " + "; ".join(c.rstrip(".") for c in crit[:4]) + "."))
    for i, h in enumerate(hunks[:3]):
        S.append(_seg("Host", "Where is the change?" if i == 0 else "Is there a second spot?"))
        where = f"Lines {h['lines'][0]} to {h['lines'][1]}" if h["lines"][0] != h["lines"][1] else f"Line {h['lines'][0]}"
        ref = {"file": target, "lines": h["lines"]}
        if h["removed"] and h["added"]:
            S.append(_seg("Engineer", f"{where} of {target}. The old code read: {h['removed'][0].strip()}. The fix reads: {h['added'][0].strip()}.", ref, "code"))
        elif h["added"]:
            S.append(_seg("Engineer", f"{where} of {target}. The fix adds {len(h['added'])} line{'s' if len(h['added']) != 1 else ''}, starting with: {h['added'][0].strip()}.", ref, "code"))
        else:
            S.append(_seg("Engineer", f"Around line {h['lines'][0]} of {target}, the fix removes: {h['removed'][0].strip()}.", ref, "code"))
    S.append(_seg("Host", "How do we know the fix is right, and not just different?"))
    S.append(_seg("Engineer", f"The factory ran the suite twice. On the starting code {val.get('starter_failed', len(f2p))} test"
                              f"{'s' if val.get('starter_failed', len(f2p)) != 1 else ''} failed. With the reference fix all {val.get('oracle_passed', len(f2p) + len(p2p))} passed. "
                              f"That gives {len(f2p)} fail-to-pass test{'s' if len(f2p) != 1 else ''} and {len(p2p)} pass-to-pass regression test{'s' if len(p2p) != 1 else ''}.", kind="evidence"))
    S.append(_seg("Host", f"Any advice for someone fixing {sym} themselves?"))
    S.append(_seg("Engineer", f"Read the failing assertion first, reproduce it with the same inputs, then change only {target}. "
                              f"If all {len(f2p) + len(p2p)} listed tests pass, you are done."))
    S.append(_seg("Host", "That's the fix. Every number in this episode came from running the tests, not from opinion. Thanks for listening.", kind="outro"))
    code = {"file": target, "text": fixed} if fixed else None
    return _finish("task", task_id, t["title"], S, code, {"endpoint": f"GET /api/podcast/task/{task_id}", "seed": t.get("seed"),
                                                           "content_hash": t["content_hash"], "source": "data/tasks"}, polish)


# ---------------------------------------------------------------- incident (antibody)
def incident_script(antibody_id: str, polish: bool = False) -> dict:
    from app.intel import vaccines
    a = next((x for x in vaccines.listing().get("antibodies", []) if x["id"] == antibody_id), None)
    if not a:
        raise KeyError(antibody_id)
    bug, fixed = a.get("bug_output") or [], a.get("fixed_output") or []
    sig = a.get("signature") or {}
    others = len(a.get("also_from") or [])
    test_lines = a.get("test", "").splitlines()
    first_assert = next((i + 1 for i, ln in enumerate(test_lines) if ln.strip().startswith("assert")), 1)
    last_line = len(test_lines)
    S = [
        _seg("Host", f"Explain This Fix, incident edition. Something broke in {a['function']}, in {a['module']}, owned by {a['department']}.", kind="intro"),
        _seg("Engineer", f"The bug signature is {sig.get('kind', 'unknown').replace('_', ' ')}. The recorded symptom was: {sig.get('symptom', 'a failing test')}.", kind="evidence"),
        _seg("Host", "Can you show me the exact input where it goes wrong?"),
        _seg("Engineer", f"Yes. Call {a.get('witness', a['function'])}. The buggy code returned {_val(bug)}. "
                         f"The fixed code returns {_val(fixed)}.", kind="evidence"),
        _seg("Host", "So the fix is in. How do we stop it coming back?"),
        _seg("Engineer", f"TaskForge wrote an antibody test, {a['test_id'].split('::')[-1].replace('_', ' ')}. It pins that witness input and "
                         f"{a.get('boundary_checks', 0)} boundary checks. It was kept only because it passes on the fix and fails on the bug.",
             {"file": a["path"], "lines": [first_assert, last_line]}, "code"),
        _seg("Host", "Has it earned its keep?"),
        _seg("Engineer", f"It also matches {others} other recorded incident{'s' if others != 1 else ''}, so those would have been caught too." if others
                         else "It is new, so it has not caught a repeat yet. It now runs with the suite for every future change."),
        _seg("Host", "Same bug, never twice. Thanks for listening.", kind="outro"),
    ]
    return _finish("incident", antibody_id, f"Incident in {a['function']}", S, {"file": a["path"], "text": a.get("test", "")},
                   {"endpoint": f"GET /api/podcast/incident/{antibody_id}", "source": "data/antibodies.json"}, polish)


# ---------------------------------------------------------------- Trust Court verdict
def verdict_script(v: dict, sid: str | None = None, polish: bool = False) -> dict:
    for key in ("verdict", "module", "reasons", "tests_after"):
        if key not in v:
            raise ValueError(f"verdict is missing '{key}'")
    against = [r for r in v["reasons"] if r["side"] == "against"]
    favour = [r for r in v["reasons"] if r["side"] == "for"]
    S = [
        _seg("Host", f"Explain This Fix, Trust Court edition. An AI wrote a change to {v['module']}. The verdict is {v['verdict'].lower()}.", kind="intro"),
        _seg("Engineer", f"After the change, {v['tests_after']['passed']} tests pass and {v['tests_after']['failed']} fail.", kind="evidence"),
    ]
    if against:
        S.append(_seg("Host", "What counts against it?"))
        for r in against[:3]:
            S.append(_seg("Engineer", r["text"].replace("`", "") + ".", kind="evidence"))
    if favour:
        S.append(_seg("Host", "And in its favour?"))
        for r in favour[:2]:
            S.append(_seg("Engineer", r["text"].replace("`", "") + ".", kind="evidence"))
    for b in (v.get("behaviour") or [])[:1]:
        if b.get("changed") and b.get("examples"):
            ex = b["examples"][0]
            S.append(_seg("Host", "Give me one concrete input."))
            S.append(_seg("Engineer", f"{b['function']} with arguments {ex.get('args', ex.get('input', ''))}: before it returned {_val(ex.get('old'))}, now it returns {_val(ex.get('new'))}.", kind="evidence"))
    hot = (v.get("heat") or [])[:1]
    for h in hot:
        S.append(_seg("Host", "If I only have a few minutes, where do I look?"))
        S.append(_seg("Engineer", f"The hottest hunk is {h.get('header', 'the first hunk').strip()}, heat {h['score']:.2f}, about {h['minutes']} minutes of review"
                                  + (f", because of {', '.join(h['why'])}." if h.get("why") else "."),
                      {"file": v["module"], "lines": [h.get("new_start", 1), h.get("new_end", h.get("new_start", 1))]}, "code"))
    S.append(_seg("Host", f"Verdict: {v['verdict'].lower()}. Every reason came from executed tests, planted bugs and probed inputs. Thanks for listening.", kind="outro"))
    sid = sid or (v.get("pr_hash") or hashlib.sha256(json.dumps(v, sort_keys=True, default=str).encode()).hexdigest())[:16]
    code = {"file": v["module"], "text": v.get("new_source", "")} if v.get("new_source") else None
    return _finish("verdict", sid, f"Trust Court: {v['verdict']} for {v['module']}", S, code,
                   {"endpoint": "POST /api/podcast/verdict", "seed": v.get("seed"), "pr_hash": v.get("pr_hash")}, polish)


def sample_verdict_script(sample_id: str, polish: bool = False) -> dict:
    """Run Trust Court on a sample PR (cached per sample source hash) and narrate it."""
    from app.factory import trustcourt
    s = next((x for x in trustcourt.samples() if x["id"] == sample_id), None)
    if not s:
        raise KeyError(sample_id)
    key = hashlib.sha256(s["new_source"].encode()).hexdigest()
    if key not in _CACHE:
        _CACHE[key] = {**trustcourt.evaluate(s["department"], s["module"], s["new_source"], max_mutants=6), "new_source": s["new_source"]}
    return verdict_script(_CACHE[key], sample_id, polish)


def script(kind: str, sid: str, polish: bool = False) -> dict:
    fn = {"task": task_script, "incident": incident_script, "verdict": sample_verdict_script}.get(kind)
    if not fn:
        raise ValueError("kind must be task, incident or verdict")
    return fn(sid, polish=polish)


# ---------------------------------------------------------------- optional local-model polish (fact-guarded)
_FACT = re.compile(r"\d+(?:\.\d+)?|[A-Za-z_][\w./]*\.(?:py|ts|tsx|js)|[a-z]+_[a-z_0-9]+")


def facts(text: str) -> set[str]:
    return set(_FACT.findall(text))


def _polish(segments: list[dict]) -> tuple[list[dict], str, str | None]:
    from app import llm
    if not llm.available():
        return segments, "template", None
    out, kept = [], 0
    for s in segments:
        try:
            r = llm.chat([{"role": "system", "content": "Rewrite the line so it sounds natural when spoken by a podcast "
                           f"{s['speaker'].lower()}. Keep every number, file name and identifier exactly. One or two sentences. Reply with the line only."},
                          {"role": "user", "content": s["text"]}], timeout=60)
            new = r["text"].strip().strip('"')
        except Exception:  # noqa: BLE001
            new = ""
        if new and facts(s["text"]) <= facts(new) and len(new) < 3 * len(s["text"]) + 40:
            out.append({**s, "text": new})
            kept += 1
        else:
            out.append(s)
    return out, ("llm" if kept else "template"), llm.active_model()

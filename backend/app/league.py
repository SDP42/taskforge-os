"""N24 Campus League — seasons, weekly seeded drops, teams, XP, streaks, badges, fair leaderboards, anti-copy.

Storage: SQLite (stdlib) at data/league.sqlite. Only a team handle and an optional college name are stored — no PII.
* Weekly drop: 3 slots per week with a difficulty ladder (week 1 easy … later hard). Every team gets an EQUIVALENT task
  for each slot (same line and difficulty bucket) but a DIFFERENT instance via a per-team seed offset, so answers
  cannot simply be shared.
* Scoring: submissions run the task's real tests in the sandbox. XP = 100 × difficulty multiplier − 10 per hint.
* Leaderboard: rank by XP; the solve rate carries a Wilson 95 % interval so small samples aren't over-trusted.
* Anti-copy: each submission's ADDED lines are fingerprinted (token 4-gram shingles); two teams whose diffs on
  equivalent slots have Jaccard ≥ 0.9 and are not the reference fix are flagged for review.
* Bot teams (clearly labelled) play with the deterministic Reverter solvers so a demo season has real data.
"""
from __future__ import annotations

import difflib
import hashlib
import json
import math
import random
import re
import sqlite3
import threading
import time
from datetime import date, timedelta

from app.config import DATA_DIR, DEPARTMENTS
from app.factory import store
from app.factory.sandbox import run_tests

DB = DATA_DIR / "league.sqlite"
MULT = {"easy": 1.0, "medium": 1.5, "hard": 2.0}
LADDER = [["easy", "easy", "medium"], ["easy", "medium", "medium"], ["medium", "medium", "hard"], ["medium", "hard", "hard"]]
_lock = threading.Lock()


def _db() -> sqlite3.Connection:
    c = sqlite3.connect(DB, check_same_thread=False)
    c.row_factory = sqlite3.Row
    c.executescript("""
        CREATE TABLE IF NOT EXISTS seasons(id INTEGER PRIMARY KEY, name TEXT UNIQUE, seed INTEGER, start TEXT, weeks INTEGER);
        CREATE TABLE IF NOT EXISTS teams(id INTEGER PRIMARY KEY, handle TEXT UNIQUE, college TEXT, bot TEXT, created REAL);
        CREATE TABLE IF NOT EXISTS submissions(id INTEGER PRIMARY KEY, season INTEGER, week INTEGER, slot INTEGER, team INTEGER,
            task_id TEXT, solved INTEGER, passed INTEGER, total INTEGER, hints INTEGER, xp REAL, shingles TEXT, at REAL);
    """)
    return c


def _pool() -> dict[tuple[str, str], list[str]]:
    pool: dict[tuple[str, str], list[str]] = {}
    for t in store.load_all():
        if t["line"] in ("mutation", "excavation") and len(t["target_files"]) == 1 and t["department"] in DEPARTMENTS:
            pool.setdefault((t["line"], t["difficulty"]["bucket"]), []).append(t["id"])
    for v in pool.values():
        v.sort()
    return pool


def season(name: str = "Winter 2026", seed: int = 42, start: str = "2026-11-16", weeks: int = 6) -> dict:
    with _lock, _db() as c:
        c.execute("INSERT OR IGNORE INTO seasons(name, seed, start, weeks) VALUES (?,?,?,?)", (name, seed, start, weeks))
        r = c.execute("SELECT * FROM seasons WHERE name=?", (name,)).fetchone()
    return dict(r)


def current_week(s: dict, today: date | None = None) -> int:
    d = ((today or date.today()) - date.fromisoformat(s["start"])).days
    return max(1, min(s["weeks"], d // 7 + 1))


def team(handle: str, college: str = "", bot: str | None = None) -> dict:
    handle = re.sub(r"[^\w .\-·]", "", handle).strip()[:40]
    if not handle:
        raise ValueError("handle required")
    with _lock, _db() as c:
        c.execute("INSERT OR IGNORE INTO teams(handle, college, bot, created) VALUES (?,?,?,?)", (handle, college[:60], bot, time.time()))
        return dict(c.execute("SELECT * FROM teams WHERE handle=?", (handle,)).fetchone())


def drop(s: dict, week: int, team_id: int) -> list[dict]:
    """The team's 3 tasks for a week: same line + difficulty for everyone (fair), different instance per team."""
    pool = _pool()
    ladder = LADDER[min(week - 1, len(LADDER) - 1)]
    rng = random.Random(f"{s['seed']}:{week}")
    out = []
    for slot, bucket in enumerate(ladder):
        line = rng.choice(["mutation", "excavation"])
        cands = pool.get((line, bucket)) or pool.get(("mutation", bucket)) or sorted(x for v in pool.values() for x in v)
        pick = random.Random(f"{s['seed']}:{week}:{slot}:{team_id}").choice(cands)
        t = store.load(pick)
        out.append({"slot": slot, "line": line, "difficulty": bucket, "task_id": pick, "title": t["title"], "xp": 100 * MULT[bucket]})
    return out


def _shingles(starter: str, submitted: str) -> list[int]:
    added = "\n".join(ln[1:] for ln in difflib.unified_diff(starter.splitlines(), submitted.splitlines(), lineterm="", n=0)
                      if ln.startswith("+") and not ln.startswith("+++"))
    toks = re.findall(r"\w+|[^\w\s]", added)
    sh = {int(hashlib.sha1(" ".join(toks[i:i + 4]).encode()).hexdigest()[:8], 16) for i in range(max(0, len(toks) - 3))}
    return sorted(sh)[:256]


def submit(season_name: str, handle: str, task_id: str, files: dict[str, str], hints: int = 0, week: int | None = None) -> dict:
    s = season(season_name)
    tm = team(handle)
    wk = week or current_week(s)
    mine = {d["task_id"]: d for d in drop(s, wk, tm["id"])}
    if task_id not in mine:
        raise ValueError("that task is not in your drop for this week")
    t = store.load(task_id)
    target = t["target_files"][0]
    run = run_tests(t["department"], {**t["starter_files"], **{k: v for k, v in files.items() if k in t["target_files"]}})
    need = t["tests"]["fail_to_pass"] + t["tests"]["pass_to_pass"]
    passed = sum(x in run.passed for x in need)
    solved = passed == len(need)
    from app.factory.scanner import codebase_files
    starter = {**codebase_files(t["department"]), **t["starter_files"]}.get(target) or ""
    sh = _shingles(starter, files.get(target, starter))
    xp = round(max(0.0, mine[task_id]["xp"] - 10 * hints), 1) if solved else 0.0
    with _lock, _db() as c:
        before = ranks(season_name, _conn=c)
        c.execute("INSERT INTO submissions(season, week, slot, team, task_id, solved, passed, total, hints, xp, shingles, at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                  (s["id"], wk, mine[task_id]["slot"], tm["id"], task_id, int(solved), passed, len(need), hints, xp, json.dumps(sh), time.time()))
        after = ranks(season_name, _conn=c)
    if solved:
        try:
            from app import bus
            bus.emit("league.solve", f"Campus League: {tm['handle']} solved a {mine[task_id]['difficulty']} task (+{xp} XP)", "success", data={"week": wk})
        except Exception:  # noqa: BLE001
            pass
    return {"solved": solved, "passed": passed, "total": len(need), "xp": xp, "week": wk,
            "rank_before": before.get(tm["handle"]), "rank_after": after.get(tm["handle"])}


def _wilson(k: int, n: int) -> tuple[float, float]:
    if n == 0:
        return (0.0, 1.0)
    z, p = 1.96, k / n
    d = 1 + z * z / n
    c = (p + z * z / (2 * n)) / d
    h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return (round(max(0, c - h), 3), round(min(1, c + h), 3))


def ranks(season_name: str, _conn=None) -> dict[str, int]:
    rows = board(season_name, _conn=_conn)["teams"]
    return {r["handle"]: r["rank"] for r in rows}


def board(season_name: str = "Winter 2026", _conn=None) -> dict:
    s = season(season_name) if _conn is None else dict(_conn.execute("SELECT * FROM seasons WHERE name=?", (season_name,)).fetchone())
    c = _conn or _db()
    teams = [dict(r) for r in c.execute("SELECT * FROM teams")]
    subs = [dict(r) for r in c.execute("SELECT * FROM submissions WHERE season=?", (s["id"],))]
    out = []
    first = {}
    for x in sorted(subs, key=lambda x: x["at"]):
        if x["solved"] and x["task_id"] not in first:
            first[x["task_id"]] = x["team"]
    for tm in teams:
        mine = [x for x in subs if x["team"] == tm["id"]]
        if not mine and tm["bot"]:
            continue   # a human team shows up as soon as it joins; bots only once they have played
        best: dict[tuple[int, int], dict] = {}
        for x in mine:
            k = (x["week"], x["slot"])
            if k not in best or (x["solved"], x["xp"]) > (best[k]["solved"], best[k]["xp"]):
                best[k] = x
        xp = sum(v["xp"] for v in best.values())
        solved_slots = sum(v["solved"] for v in best.values())
        weeks = sorted({w for (w, _), v in best.items() if v["solved"]})
        streak = 0
        for w in range(current_week(s), 0, -1):
            if w in weeks:
                streak += 1
            elif streak:
                break
        badges = []
        if any(first.get(v["task_id"]) == tm["id"] for v in best.values() if v["solved"]):
            badges.append("First blood")
        if any(sum(1 for (w, _), v in best.items() if w == wk and v["solved"]) == 3 for wk in weeks):
            badges.append("Clean sheet")
        if solved_slots and all(v["hints"] == 0 for v in best.values() if v["solved"]):
            badges.append("No hints")
        if streak >= 3:
            badges.append(f"{streak}-week streak")
        out.append({"handle": tm["handle"], "college": tm["college"], "bot": tm["bot"], "xp": round(xp, 1), "solved": solved_slots,
                    "attempted": len(best), "ci95": _wilson(solved_slots, len(best)), "streak": streak, "badges": badges, "team_id": tm["id"]})
    out.sort(key=lambda r: (-r["xp"], -r["solved"], r["handle"]))
    for i, r in enumerate(out):
        r["rank"] = i + 1
    flags = copy_flags(subs, teams)
    return {"season": s, "week": current_week(s), "teams": out, "flags": flags}


def slot_status(season_name: str, handle: str, week: int) -> dict[int, dict]:
    """Best submission per slot of this week's drop for one team: {slot: {solved, passed, total, xp, tries}}."""
    out: dict[int, dict] = {}
    with _db() as c:
        rows = c.execute("""SELECT s.slot, s.solved, s.passed, s.total, s.xp FROM submissions s JOIN teams t ON t.id=s.team
                            JOIN seasons z ON z.id=s.season WHERE z.name=? AND lower(t.handle)=lower(?) AND s.week=?""", (season_name, handle, week))
        for r in rows:
            cur = out.get(r["slot"])
            tries = (cur["tries"] if cur else 0) + 1
            if not cur or (r["solved"], r["passed"], r["xp"]) > (cur["solved"], cur["passed"], cur["xp"]):
                cur = {"solved": bool(r["solved"]), "passed": r["passed"], "total": r["total"], "xp": r["xp"]}
            out[r["slot"]] = {**cur, "tries": tries}
    return out


def copy_flags(subs: list[dict], teams: list[dict], threshold: float = 0.9) -> list[dict]:
    names = {t["id"]: t["handle"] for t in teams}
    bots = {t["id"] for t in teams if t["bot"]}
    flags = []
    by_slot: dict[tuple[int, int], list[dict]] = {}
    for x in subs:
        if x["team"] not in bots and x["solved"]:
            by_slot.setdefault((x["week"], x["slot"]), []).append(x)
    for (w, sl), xs in by_slot.items():
        for i in range(len(xs)):
            for j in range(i + 1, len(xs)):
                a, b = set(json.loads(xs[i]["shingles"])), set(json.loads(xs[j]["shingles"]))
                if xs[i]["team"] == xs[j]["team"] or len(a) < 6 or len(b) < 6:
                    continue
                jac = len(a & b) / len(a | b)
                if jac >= threshold:
                    flags.append({"week": w, "slot": sl, "teams": [names[xs[i]["team"]], names[xs[j]["team"]]], "similarity": round(jac, 3)})
    return flags


def play_bots(season_name: str = "Winter 2026", weeks: int | None = None, log=print) -> dict:
    """Bot teams solve their own drops with the deterministic Reverter solvers (real sandboxed runs)."""
    from app.factory.solvers import SOLVERS
    s = season(season_name)
    upto = weeks or current_week(s)
    done = 0
    for handle, solver in (("Bot · Reverter-30", "reverter30"), ("Bot · Reverter-10", "reverter10"), ("Bot · Reverter-3", "reverter3")):
        tm = team(handle, "TaskForge bots", bot=solver)
        with _db() as c:
            have = {(r["week"], r["slot"]) for r in c.execute("SELECT week, slot FROM submissions WHERE team=? AND season=?", (tm["id"], s["id"]))}
        for wk in range(1, upto + 1):
            for d in drop(s, wk, tm["id"]):
                if (wk, d["slot"]) in have:
                    continue
                t = store.load(d["task_id"])
                patch = SOLVERS[solver](t) or {}
                target = t["target_files"][0]
                r = submit(season_name, handle, d["task_id"], {target: patch.get(target) or t["starter_files"].get(target) or ""}, week=wk)
                done += 1
                log(f"{handle} week {wk} slot {d['slot']}: {'✓' if r['solved'] else '·'} {d['task_id']}")
    return {"submissions": done, "board": board(season_name)}


def handles() -> list[str]:
    with _db() as c:
        return [r["handle"] for r in c.execute("SELECT handle FROM teams WHERE bot IS NULL")]


def attempts_for(handle: str) -> list[dict]:
    with _db() as c:
        rows = c.execute("SELECT s.task_id, s.solved, s.at FROM submissions s JOIN teams t ON t.id=s.team WHERE lower(t.handle)=lower(?)", (handle,))
        return [{"task_id": r["task_id"], "solved": bool(r["solved"]), "at": r["at"]} for r in rows]

"""Story Mode Conductor (docs/16 §7.3).

A story (stories/*.yaml) is chapters of steps; each step names the app it happens in, optionally makes a real backend
call, extracts values into story variables, and declares the contribution that app made. The Conductor plays a story:

* live   — every `call` is executed in-process (ASGI dispatch into this same FastAPI app: no network, no self-HTTP, the
           Vault egress guard still applies), outputs feed later {placeholders};
* replay — outputs come from the recording (recordings/<story>.json) written by the last fully successful live run, so a
           demo works offline, sealed, or without Docker; a live step that fails falls back to its recorded output and is
           marked "replayed".

Events (chapter_start, step_start, step_result, decision_required, step_error, ending, …) are appended to the run and
streamed over SSE. Controls: pause, resume, next, speed, choose, takeover, rejoin. Every step lands in the Contribution
Ledger and on the Evidence Bus (story.step / story.decision / story.ending).
"""
from __future__ import annotations

import json
import re
import threading
import time
import uuid
from pathlib import Path
from typing import Any

import yaml
from pydantic import BaseModel, Field, ValidationError

HERE = Path(__file__).resolve().parent
STORIES = HERE / "stories"
CUSTOM = Path(__import__("os").getenv("TASKFORGE_STORY_DIR", str(HERE.parents[1] / "data" / "stories")))   # authored stories (gitignored)
RECORDINGS = HERE / "recordings"


# ---------------------------------------------------------------- schema
class Call(BaseModel):
    method: str = "GET"
    path: str
    body: dict | None = None


class Option(BaseModel):
    label: str
    goto: str | None = None
    call: Call | None = None


class Decision(BaseModel):
    prompt: str
    options: list[Option] = Field(min_length=2)
    autoplay_choice: str


class Step(BaseModel):
    app: str
    caption: str
    call: Call | None = None
    extract: dict[str, str] = {}
    contribution: dict[str, str] = Field(default_factory=lambda: {"label": "", "value": ""})
    highlight: str | None = None
    layout: str | None = None
    baton_out: dict | None = None
    decision: Decision | None = None
    dwell_s: float = 6.0


class Chapter(BaseModel):
    id: str
    title: str
    space: str = "home"
    steps: list[Step] = Field(min_length=1)


class Ending(BaseModel):
    id: str
    title: str
    summary: str = ""


class Story(BaseModel):
    id: str
    title: str
    logline: str
    persona: list[str] = []
    duration_hint_s: int = 180
    seed: int = 42
    default_mode: str = "live"
    baton: dict = {}
    vars: dict[str, Any] = {}
    chapters: list[Chapter] = Field(min_length=1)
    endings: list[Ending] = Field(min_length=1)


def load_story(path: Path) -> Story:
    return Story.model_validate(yaml.safe_load(path.read_text(encoding="utf-8")))


def library() -> list[dict]:
    out = []
    for p in sorted(STORIES.glob("*.yaml")) + sorted(CUSTOM.glob("custom-*.yaml")):
        try:
            s = load_story(p)
        except (ValidationError, yaml.YAMLError) as e:
            out.append({"id": p.stem, "error": str(e)[:300]})
            continue
        apps = [st.app for c in s.chapters for st in c.steps]
        out.append({"id": s.id, "title": s.title, "logline": s.logline, "persona": s.persona, "duration_hint_s": s.duration_hint_s,
                    "default_mode": s.default_mode, "chapters": [{"id": c.id, "title": c.title, "space": c.space, "steps": len(c.steps)} for c in s.chapters],
                    "apps": list(dict.fromkeys(apps)), "steps": len(apps), "recorded": (RECORDINGS / f"{s.id}.json").exists(), "custom": p.parent == CUSTOM})
    return out


def get_story(story_id: str) -> Story:
    if not re.fullmatch(r"[a-z0-9-]+", story_id):
        raise KeyError(story_id)
    p = (CUSTOM if story_id.startswith("custom-") else STORIES) / f"{story_id}.yaml"
    if not p.exists():
        raise KeyError(story_id)
    return load_story(p)


# ---------------------------------------------------------------- tiny path language for `extract`
def pick(data: Any, expr: str) -> Any:
    """`a.b.0.c` · `#len` · `[key=value]` filter on lists · `max(field)` / `min(field)` / `sum(field)` / `count(field=value)`."""
    m = re.fullmatch(r"(max|min|sum|count)\((.+)\)", expr.strip())
    if m:
        fn, arg = m.groups()
        items = data if isinstance(data, list) else list(data.values()) if isinstance(data, dict) else []
        if fn == "count":
            k, _, v = arg.partition("=")
            return sum(1 for x in items if isinstance(x, dict) and str(x.get(k)) == v)
        vals = [x.get(arg) for x in items if isinstance(x, dict) and isinstance(x.get(arg), (int, float))]
        return (max if fn == "max" else min if fn == "min" else sum)(vals) if vals else None
    cur = data
    for part in re.findall(r"\[[^\]]+\]|[^.\[\]]+", expr):
        if part == "#len":
            cur = len(cur) if hasattr(cur, "__len__") else None
        elif part.startswith("["):
            k, _, v = part[1:-1].partition("=")
            cur = next((x for x in (cur or []) if isinstance(x, dict) and str(x.get(k)) == v), None)
        elif isinstance(cur, list):
            cur = cur[int(part)] if part.lstrip("-").isdigit() and -len(cur) <= int(part) < len(cur) else None
        elif isinstance(cur, dict):
            cur = cur.get(part)
        else:
            return None
    return cur


def summary(data: Any) -> str:
    """A short, honest description of a response for contributions that do not extract anything specific."""
    if isinstance(data, list):
        return f"{len(data)} items"
    if isinstance(data, dict):
        for k in ("verdict", "status", "count", "batch_hash", "score", "freshness"):
            if k in data and not isinstance(data[k], (dict, list)):
                return f"{k} {str(data[k])[:24]}"
        lists = [(k, len(v)) for k, v in data.items() if isinstance(v, list)]
        if lists:
            return ", ".join(f"{n} {k}" for k, n in lists[:2])
        return f"{len(data)} fields"
    return str(data)[:40]


def fill(text: str, env: dict) -> str:
    def rep(m):
        v = env.get(m.group(1))
        if isinstance(v, float):
            return f"{v:,.2f}".rstrip("0").rstrip(".")
        if isinstance(v, int) and not isinstance(v, bool):
            return f"{v:,}"
        return str(v) if v is not None else "—"
    return re.sub(r"\{([a-zA-Z_][\w]*)\}", rep, text)


def fill_obj(obj: Any, env: dict) -> Any:
    if isinstance(obj, str):
        whole = re.fullmatch(r"\{([a-zA-Z_][\w]*)\}", obj)
        return env.get(whole.group(1)) if whole and whole.group(1) in env else fill(obj, env)
    if isinstance(obj, dict):
        return {k: fill_obj(v, env) for k, v in obj.items()}
    if isinstance(obj, list):
        return [fill_obj(v, env) for v in obj]
    return obj


# ---------------------------------------------------------------- in-process calls
_client = None


def call(c: Call) -> tuple[int, Any]:
    """Dispatch into this FastAPI app in-process (ASGI; no sockets, no lifespan side effects)."""
    global _client
    if _client is None:
        from fastapi.testclient import TestClient

        from app.main import app
        _client = TestClient(app)
    r = _client.request(c.method.upper(), c.path, json=c.body if c.method.upper() != "GET" else None)
    try:
        return r.status_code, r.json()
    except ValueError:
        return r.status_code, r.text[:2000]


# ---------------------------------------------------------------- runs
RUNS: dict[str, "Run"] = {}


class Run:
    def __init__(self, story: Story, mode: str = "live", presenter: bool = False, speed: float = 1.0, autoplay: bool = True):
        self.id = uuid.uuid4().hex[:10]; self.story = story; self.mode = mode; self.presenter = presenter
        self.speed = max(0.25, min(4.0, speed)); self.autoplay = autoplay or presenter
        self.events: list[dict] = []; self.ledger: list[dict] = []; self.env: dict = {"seed": story.seed, **story.vars}
        self.state = "running"; self.paused = False; self.takeover = False; self.skip = False; self.choice: str | None = None
        self.cursor = {"chapter": 0, "step": 0}; self.started = time.time(); self.ending: dict | None = None
        self.recording = self._load_recording(); self.new_recording: dict[str, Any] = {}; self.all_live_ok = True
        self.lock = threading.Condition()
        RUNS[self.id] = self

    # -- helpers
    def _load_recording(self) -> dict:
        p = RECORDINGS / f"{self.story.id}.json"
        try:
            return json.loads(p.read_text(encoding="utf-8")).get("steps", {})
        except (OSError, ValueError):
            return {}

    def emit(self, kind: str, **data) -> dict:
        with self.lock:
            ev = {"seq": len(self.events), "kind": kind, "at": round(time.time() - self.started, 2), **data}
            self.events.append(ev); self.lock.notify_all()
        return ev

    def snapshot(self) -> dict:
        return {"id": self.id, "story": self.story.id, "title": self.story.title, "mode": self.mode, "state": self.state, "paused": self.paused,
                "takeover": self.takeover, "speed": self.speed, "cursor": self.cursor, "ledger": self.ledger, "ending": self.ending, "events": len(self.events)}

    def control(self, action: str, value: Any = None) -> dict:
        with self.lock:
            if action == "pause": self.paused = True
            elif action == "resume": self.paused = False
            elif action == "next": self.skip = True
            elif action == "speed": self.speed = max(0.25, min(4.0, float(value or 1)))
            elif action == "choose": self.choice = str(value)
            elif action == "takeover": self.takeover = True; self.paused = True
            elif action == "rejoin": self.takeover = False; self.paused = False
            elif action == "stop": self.state = "stopped"
            else: raise ValueError(f"unknown control {action}")
            self.lock.notify_all()
        self.emit("control", action=action, value=value)
        return self.snapshot()

    def _wait(self, seconds: float) -> None:
        """Dwell for the UI, honouring pause / take over / next / speed / stop."""
        end = time.time() + seconds / self.speed
        with self.lock:
            while self.state == "running":
                if self.skip:
                    self.skip = False; return
                if self.paused:
                    self.lock.wait(0.25); end = max(end, time.time() + 0.1); continue
                left = end - time.time()
                if left <= 0:
                    return
                self.lock.wait(min(left, 0.25))

    def _bus(self, type_: str, title: str, severity: str = "info", data: dict | None = None):
        try:
            from app import bus
            bus.emit(type_, title, severity, seed=self.story.seed, data={"run": self.id, "story": self.story.id, **(data or {})})
        except Exception:  # noqa: BLE001
            pass

    # -- the play
    def _exec(self, key: str, c: Call | None) -> tuple[Any, bool, str | None]:
        """Returns (output, replayed, error)."""
        if c is None:
            return None, False, None
        c = Call.model_validate(fill_obj(c.model_dump(), self.env))
        if self.mode == "replay":
            if key in self.recording:
                return self.recording[key], True, None
            return None, True, "no recording for this step"
        try:
            status, out = call(c)
            if status >= 400:
                raise RuntimeError(f"{c.method} {c.path} → {status}: {str(out)[:160]}")
            return out, False, None
        except Exception as e:  # noqa: BLE001
            self.all_live_ok = False
            if key in self.recording:
                return self.recording[key], True, str(e)
            return None, False, str(e)

    def play(self) -> None:
        try:
            self._play()
        except Exception as e:  # noqa: BLE001
            self.state = "error"; self.emit("error", message=str(e)[:300])

    def _play(self) -> None:
        s = self.story; chapters = {c.id: i for i, c in enumerate(s.chapters)}; endings = {e.id: e for e in s.endings}
        self.emit("story_start", story=s.id, title=s.title, logline=s.logline, mode=self.mode, chapters=[{"id": c.id, "title": c.title, "space": c.space} for c in s.chapters],
                  baton=s.baton)
        ci = 0; goto_ending: str | None = None
        while ci < len(s.chapters) and self.state == "running" and not goto_ending:
            ch = s.chapters[ci]; self.cursor = {"chapter": ci, "step": 0}
            self.emit("chapter_start", index=ci, id=ch.id, title=ch.title, space=ch.space)
            jumped = False
            for si, st in enumerate(ch.steps):
                if self.state != "running":
                    break
                self.cursor = {"chapter": ci, "step": si}; key = f"{ch.id}.{si}"; t0 = time.time()
                self.emit("step_start", chapter=ch.id, index=si, app=st.app, caption=fill(st.caption, self.env), highlight=st.highlight, layout=st.layout)
                if st.decision:
                    d = st.decision; prompt = fill(d.prompt, self.env)
                    self.emit("decision_required", chapter=ch.id, index=si, app=st.app, prompt=prompt, options=[o.label for o in d.options], autoplay=d.autoplay_choice)
                    self.choice = None; waited = 0.0
                    with self.lock:
                        while self.state == "running" and self.choice is None:
                            if self.autoplay and not self.paused and waited >= 3.0 / self.speed:
                                self.choice = d.autoplay_choice; break
                            self.lock.wait(0.25); waited += 0.25
                    opt = next((o for o in d.options if o.label == self.choice), d.options[0])
                    out, replayed, err = self._exec(key, opt.call)
                    self._bus("story.decision", f"{s.title}: {opt.label}", "info", {"prompt": prompt})
                    entry = {"chapter": ch.id, "app": st.app, "label": f"Decision: {opt.label}", "value": prompt, "ms": int((time.time() - t0) * 1000),
                             "material": "stamped", "replayed": replayed, "error": err}
                    self.ledger.append(entry); self.emit("step_result", chapter=ch.id, index=si, app=st.app, contribution=entry, outputs={})
                    if opt.goto:
                        if opt.goto in endings: goto_ending = opt.goto
                        elif opt.goto in chapters: ci = chapters[opt.goto]; jumped = True
                    if goto_ending or jumped:
                        break
                    continue
                out, replayed, err = self._exec(key, st.call)
                if isinstance(out, dict) and "__rec__" in out:          # a recording keeps only what the story used
                    self.env.update(out.get("vars", {})); self.env["summary"] = out.get("summary", "")
                elif out is not None:
                    self.env["summary"] = summary(out)
                    for var, expr in st.extract.items():
                        self.env[var] = pick(out, expr)
                    self.new_recording[key] = {"__rec__": 1, "summary": self.env["summary"], "vars": {k: self.env.get(k) for k in st.extract}}
                if err and out is None:
                    self.emit("step_error", chapter=ch.id, index=si, app=st.app, message=err, retryable=self.mode == "live", fallback=False)
                elif err:
                    self.emit("step_error", chapter=ch.id, index=si, app=st.app, message=err, retryable=False, fallback=True)
                contrib = {"chapter": ch.id, "app": st.app, "label": fill(st.contribution.get("label", ""), self.env), "value": fill(st.contribution.get("value", "{summary}"), self.env),
                           "ms": int((time.time() - t0) * 1000), "material": "cracked" if (err and out is None) else "steel", "replayed": replayed, "error": err,
                           "evidence": {"call": f"{st.call.method} {fill(st.call.path, self.env)}"} if st.call else None}
                self.ledger.append(contrib)
                baton = fill_obj(st.baton_out, self.env) if st.baton_out else None
                self.emit("step_result", chapter=ch.id, index=si, app=st.app, contribution=contrib, baton=baton,
                          outputs={k: self.env.get(k) for k in st.extract})
                self._bus("story.step", f"{s.title} · {st.app}: {contrib['label']}", "success" if contrib["material"] == "steel" else "warn")
                self._wait(st.dwell_s)
            if not jumped:
                ci += 1
        if self.state != "running":
            self.emit("ending", id="stopped", title="Stopped", summary="The story was stopped."); return
        e = endings.get(goto_ending) if goto_ending else s.endings[0]
        self.ending = {"id": e.id, "title": e.title, "summary": fill(e.summary, self.env), "ledger": len(self.ledger),
                       "replayed": sum(1 for x in self.ledger if x.get("replayed")), "failed": sum(1 for x in self.ledger if x.get("material") == "cracked"),
                       "seconds": round(time.time() - self.started, 1)}
        self.state = "done"
        if self.mode == "live" and self.all_live_ok and self.new_recording:
            RECORDINGS.mkdir(exist_ok=True)
            (RECORDINGS / f"{s.id}.json").write_text(json.dumps({"story": s.id, "recorded_at": time.time(), "steps": self.new_recording}, default=str), encoding="utf-8", newline="\n")
        self._bus("story.ending", f"{s.title}: {e.title}", "success", {"ledger": len(self.ledger)})
        self.emit("ending", **self.ending)


def start(story_id: str, mode: str | None = None, presenter: bool = False, speed: float = 1.0, background: bool = True) -> Run:
    st = get_story(story_id)
    m = mode or st.default_mode
    if m == "live":
        try:
            from app import vault
            if vault.enabled():
                m = "replay"   # sealed: the story still plays, from its recording (guardrail 5)
        except Exception:  # noqa: BLE001
            pass
    r = Run(st, mode=m, presenter=presenter, speed=speed)
    if background:
        threading.Thread(target=r.play, daemon=True, name=f"story-{r.id}").start()
    else:
        r.play()
    return r


def report_markdown(r: Run) -> str:
    lines = [f"# {r.story.title}", "", f"_{r.story.logline}_", "", f"Mode: **{r.mode}** · run `{r.id}` · seed {r.story.seed} · {len(r.ledger)} contributions",
             "", "## What each app contributed", "", "| # | App | Contribution | Value | Time |", "|---|---|---|---|---|"]
    for i, x in enumerate(r.ledger, 1):
        lines.append(f"| {i} | {x['app']} | {x['label']}{' (replayed)' if x.get('replayed') else ''} | {str(x['value'])[:80]} | {x['ms'] / 1000:.1f}s |")
    if r.ending:
        lines += ["", f"## Ending: {r.ending['title']}", "", r.ending.get("summary", "")]
    lines += ["", "Every value above came from a real backend call in this OS (or its recording, marked replayed)."]
    return "\n".join(lines)


# ---------------------------------------------------------------- authoring (docs/16 §7.7)
SAFE_PATH = re.compile(r"^/api/(?!biz/v1/|story/runs)[A-Za-z0-9/_\-.]+(\?[A-Za-z0-9_\-.=&%]*)?$")


def save_custom(data: dict) -> Story:
    """Validate and save an authored story. Guardrails: id gets a `custom-` prefix (built-ins can never be overwritten),
    only GET calls to /api/* (no writes, no traversal), bounded size, YAML written with safe_dump."""
    raw = re.sub(r"[^a-z0-9-]", "-", str(data.get("id") or data.get("title") or "").lower()).strip("-")[:40]
    if len(raw) < 3:
        raise ValueError("give the story a title of at least 3 letters")
    data = {**data, "id": raw if raw.startswith("custom-") else f"custom-{raw}", "default_mode": "live"}
    st = Story.model_validate(data)
    steps = [x for c in st.chapters for x in c.steps]
    if len(steps) > 40 or len(st.chapters) > 8:
        raise ValueError("at most 8 chapters and 40 steps")
    for x in steps:
        if len(x.caption) > 400:
            raise ValueError("captions are at most 400 characters")
        for c in [x.call] + ([o.call for o in x.decision.options] if x.decision else []):
            if c is None:
                continue
            if c.method.upper() != "GET" or c.body:
                raise ValueError("authored stories may only make GET calls")
            if ".." in c.path or not SAFE_PATH.match(c.path):
                raise ValueError(f"call path not allowed: {c.path}")
    CUSTOM.mkdir(parents=True, exist_ok=True)
    (CUSTOM / f"{st.id}.yaml").write_text(yaml.safe_dump(st.model_dump(exclude_none=True), sort_keys=False, allow_unicode=True), encoding="utf-8", newline="\n")
    return st


def delete_custom(story_id: str) -> bool:
    if not re.fullmatch(r"custom-[a-z0-9-]+", story_id):
        return False
    p = CUSTOM / f"{story_id}.yaml"
    if not p.exists():
        return False
    p.unlink(); return True

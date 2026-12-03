"""Model-pluggable proposal stage: a language model PROPOSES a feature task, the factory's gates DECIDE.

`python -m taskfactory propose --model ollama/qwen2.5-coder:7b --n 10`

The six-plus hand-written blueprints are generators a person designed. This stage lets any model suggest new
feature-development tasks for the same repository, and puts each suggestion through exactly the gates a blueprint
goes through — nothing a model says is trusted:

  schema      the reply is a JSON object with slug, family, title, instruction, edits, test_source, symbols
  scope       edits touch only the library source (src/click/*.py); tests come only from test_source
  apply       every edit is anchored: its `find` text must occur exactly once in the file (same rule as blueprints)
  grounding   every declared symbol really appears in the changed code (no fake novelty claims)
  novelty     `git grep` in the base commit AND upstream main: the feature must not exist (pipeline.novelty)
  derive      run the suite on base and on base+proposal: every hidden test must go from failing to passing and
              no existing test may break (pipeline.derive — the same function the blueprints use)
  quality     at least MIN_TESTS hidden tests, and the tests must kill at least MIN_MUTATION of the single-token
              mutants planted in the proposed code (tests that cannot tell a broken implementation apart are rejected)
  package     Harbor 0.25 package (pipeline.package) + pre-flight: nop 0.0 / oracle 1.0 with the shipped verifier

Every proposal and its verdict (accepted, or the stage and reason it was rejected) is recorded in
submission/evidence/proposals.json together with the acceptance rate. Accepted proposals are packaged in
submission/proposed/. The full replies are stored, so `--model replay:<file>` re-runs a recorded model run through
the gates without the model (repeatable evidence for judges).

Backends (`--model`):
  fake                         canned good and bad proposals (unit tests, and a demo of every rejection path)
  ollama/<model>               local Ollama, e.g. ollama/qwen2.5-coder:7b (`--api-base`, default http://localhost:11434)
  anthropic/<model>            Anthropic Messages API; key only from the ANTHROPIC_API_KEY environment variable
  openai/<model>               any OpenAI-compatible endpoint (`--api-base`); key from OPENAI_API_KEY if set
  replay:<proposals.json>      the replies recorded in an earlier run
No key is ever written to disk or to the evidence.
"""
from __future__ import annotations

import ast
import hashlib
import json
import os
import re
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from pathlib import Path

from . import pipeline
from .blueprints import BLUEPRINTS, Feature
from .edits import AnchorError, replace_once

MIN_TESTS = 3
MIN_MUTATION = 0.5
REQUIRED = {"slug": str, "family": str, "title": str, "instruction": str, "edits": list, "test_source": str, "symbols": list}
SLUG = re.compile(r"^[a-z0-9][a-z0-9-]{2,48}$")
SCOPE = re.compile(r"^src/click/[A-Za-z0-9_/]+\.py$")


# ===================================================================================================== proposal checks
class Rejected(Exception):
    def __init__(self, stage: str, reason: str):
        super().__init__(f"{stage}: {reason}")
        self.stage, self.reason = stage, reason


TAG = re.compile(r"^=== *([a-z_]+)(?: +(\S+))? *===[ \t]*$", re.M)
FIND_REPLACE = re.compile(r"^--- *find *---[ \t]*\n(.*?)^--- *replace *---[ \t]*\n?(.*)\Z", re.S | re.M)
LIST_FIELDS = ("symbols", "behaviours", "public_api")


def _trim(body: str) -> str:
    """Drop the blank lines before the next tag (keep code's final newline) and an optional Markdown code fence."""
    body = re.sub(r"\n[ \t]*\n+\Z", "\n", body)
    return re.sub(r"\A```[a-z]*\n(.*?)```[ \t]*\n?\Z", r"\1", body, flags=re.S)


def parse_tagged(text: str) -> dict:
    """The tagged reply format: `=== field ===` sections of raw text, so code needs no JSON escaping.

    `=== edit src/click/x.py ===` sections hold `--- find ---` and `--- replace ---` parts; list fields hold one item
    per line; `=== end ===` stops parsing. Small local models get code-heavy JSON wrong (unescaped quotes, strings cut
    off), but can write this."""
    parts = list(TAG.finditer(text))
    obj: dict = {"edits": []}
    for i, m in enumerate(parts):
        field = m.group(1)
        if field == "end":
            break
        body = text[m.end():parts[i + 1].start() if i + 1 < len(parts) else len(text)]
        body = body[1:] if body.startswith("\n") else body
        if field == "edit":
            fr = FIND_REPLACE.search(body)
            if not fr or not m.group(2):
                raise Rejected("schema", "an edit section needs a file name and '--- find ---' / '--- replace ---' parts")
            obj["edits"].append({"file": m.group(2), "find": fr.group(1), "replace": _trim(fr.group(2))})
        elif field in LIST_FIELDS:
            obj[field] = [ln.strip().removeprefix("- ").strip() for ln in body.splitlines() if ln.strip()]
        elif field in ("instruction", "test_source"):
            obj[field] = _trim(body)
        else:
            obj[field] = body.strip()
    return obj


def to_tagged(p: dict) -> str:
    """A proposal written in the tagged format (the prompt's example, and the round-trip test)."""
    out = []
    for k in ("slug", "family", "title", "summary", "difficulty", "instruction"):
        if p.get(k):
            out += [f"=== {k} ===", p[k].rstrip("\n")]
    for e in p["edits"]:
        out += [f"=== edit {e['file']} ===", "--- find ---", e["find"].rstrip("\n"), "--- replace ---", e["replace"].rstrip("\n")]
    out += ["=== test_source ===", p["test_source"].rstrip("\n")]
    for k in LIST_FIELDS:
        out += [f"=== {k} ===", *p.get(k, [])]
    return "\n".join(out + ["=== end ==="]) + "\n"


def parse_reply(reply: str | dict) -> dict:
    """The proposal in a model reply: the tagged format, or a JSON object (code fences and chatter tolerated)."""
    if isinstance(reply, dict):
        return reply
    text = reply.strip()
    if re.search(r"^=== *slug *===", text, re.M):
        return parse_tagged(reply.replace("\r\n", "\n"))
    fence = re.search(r"```(?:json)?\s*(\{.*\})\s*```", text, re.S)
    if fence:
        text = fence.group(1)
    start, end = text.find("{"), text.rfind("}")
    if start < 0 or end <= start:
        raise Rejected("schema", "the reply contains no JSON object")
    try:
        obj = json.loads(text[start:end + 1])
    except json.JSONDecodeError as e:
        raise Rejected("schema", f"the reply is not valid JSON ({e.msg} at character {e.pos})") from None
    if not isinstance(obj, dict):
        raise Rejected("schema", "the reply is not a JSON object")
    return obj


def check_schema(p: dict) -> None:
    for key, typ in REQUIRED.items():
        if not isinstance(p.get(key), typ) or (typ in (str, list) and not p[key]):
            raise Rejected("schema", f"missing or empty field {key!r} (expected {typ.__name__})")
    if not SLUG.match(p["slug"]):
        raise Rejected("schema", f"slug {p['slug']!r} must be lower-case words joined by '-'")
    for i, e in enumerate(p["edits"], 1):
        if not (isinstance(e, dict) and isinstance(e.get("file"), str) and isinstance(e.get("find"), str)
                and isinstance(e.get("replace"), str) and e["find"]):
            raise Rejected("schema", f"edit {i} needs string fields file, find (non-empty) and replace")
    for s in p["symbols"]:
        if not isinstance(s, str) or not s.strip():
            raise Rejected("schema", "symbols must be non-empty regular expressions")
        try:
            re.compile(s)
        except re.error as e:
            raise Rejected("schema", f"symbol {s!r} is not a valid regular expression ({e})") from None
    try:
        tree = ast.parse(p["test_source"])
    except SyntaxError as e:
        raise Rejected("schema", f"test_source is not valid Python (line {e.lineno}: {e.msg})") from None
    if not any(isinstance(n, ast.FunctionDef) and n.name.startswith("test_") for n in tree.body):
        raise Rejected("schema", "test_source defines no test_* function")


def apply_edits(repo: Path, edits: list[dict]) -> dict[str, str]:
    """Apply anchored edits to the base checkout; returns {path: full new content}. Same anchor rule as blueprints."""
    files: dict[str, str] = {}
    for i, e in enumerate(edits, 1):
        rel = e["file"].replace("\\", "/").lstrip("./")
        if not SCOPE.match(rel) or ".." in rel:
            raise Rejected("scope", f"edit {i} touches {rel!r}: only the library source (src/click/*.py) may change")
        if rel not in files and not (repo / rel).is_file():
            raise Rejected("scope", f"edit {i} targets {rel!r}, which does not exist (new modules are out of scope)")
        text = files.get(rel, (repo / rel).read_text(encoding="utf-8"))
        try:
            files[rel] = replace_once(text, e["find"], e["replace"], rel)
        except AnchorError as err:
            raise Rejected("apply", f"edit {i}: {err}") from None
    for rel, content in files.items():
        try:
            ast.parse(content)
        except SyntaxError as err:
            raise Rejected("apply", f"{rel} is not valid Python after the edits (line {err.lineno}: {err.msg})") from None
    return files


def check_grounding(repo: Path, files: dict[str, str], symbols: list[str]) -> None:
    added = "\n".join(content for content in files.values())
    for s in symbols:
        if not re.search(s, added):
            raise Rejected("grounding", f"symbol {s!r} does not appear in the proposed code")
    for rel, content in files.items():
        if content == (repo / rel).read_text(encoding="utf-8"):
            raise Rejected("apply", f"the edits leave {rel} unchanged")


def to_feature(p: dict, files: dict[str, str], model: str) -> Feature:
    slug = p["slug"]
    return Feature(slug=slug, family=p["family"].strip().lower().replace(" ", "-")[:40], title=p["title"].strip(),
                   summary=str(p.get("summary") or p["title"]).strip(), files=files, instruction=p["instruction"].rstrip() + "\n",
                   test_name="test_tf_" + slug.replace("-", "_"), test_source=p["test_source"].rstrip() + "\n",
                   behaviours=[str(b) for b in p.get("behaviours", [])][:8], api=[str(a) for a in p.get("public_api", [])][:6],
                   params={"proposed_by": model}, difficulty=str(p.get("difficulty", "medium")))


@dataclass
class _Symbols:
    """What pipeline.novelty needs from a blueprint."""
    slug: str
    symbols: list[str]


# ======================================================================================================== model context
FOCUS = [  # (file, class or function): the code a proposal is asked to extend, cycled for variety
    ("src/click/types.py", "_NumberRangeBase"), ("src/click/types.py", "Path"), ("src/click/types.py", "DateTime"),
    ("src/click/types.py", "Tuple"), ("src/click/types.py", "StringParamType"), ("src/click/termui.py", "confirm"),
    ("src/click/termui.py", "style"), ("src/click/utils.py", "echo"), ("src/click/formatting.py", "HelpFormatter"),
    ("src/click/core.py", "Argument"), ("src/click/termui.py", "edit"), ("src/click/utils.py", "get_app_dir"),
]


def source_map(repo: Path) -> str:
    """Compact map of the library: every public class (with method signatures) and function, per module."""
    out = []
    for f in sorted((repo / "src" / "click").glob("*.py")):
        tree = ast.parse(f.read_text(encoding="utf-8"))
        items = []
        for n in tree.body:
            if isinstance(n, ast.ClassDef) and not n.name.startswith("_"):
                methods = [m.name for m in n.body if isinstance(m, ast.FunctionDef) and (not m.name.startswith("_") or m.name == "__init__")]
                items.append(f"  class {n.name}: {', '.join(methods)}")
            elif isinstance(n, ast.FunctionDef) and not n.name.startswith("_"):
                items.append(f"  def {n.name}({', '.join(a.arg for a in n.args.args)})")
        if items:
            out.append(f"src/click/{f.name}\n" + "\n".join(items))
    return "\n".join(out)


def focus_code(repo: Path, rel: str, name: str, limit: int = 220) -> str:
    if not (repo / rel).is_file():
        return ""
    text = (repo / rel).read_text(encoding="utf-8")
    for n in ast.parse(text).body:
        if isinstance(n, (ast.ClassDef, ast.FunctionDef)) and n.name == name:
            lines = text.splitlines()[min([n.lineno] + [d.lineno for d in n.decorator_list]) - 1:n.end_lineno]
            return "\n".join(lines[:limit])
    return ""


SYSTEM = """You are a senior maintainer of pallets/click, the Python command-line toolkit. You design realistic
FEATURE-DEVELOPMENT tasks used to evaluate AI coding agents. A task is a small new feature (or a change of behaviour)
that click does not have yet, with a reference implementation and hidden pytest tests.

Rules (a proposal that breaks any of them is rejected automatically):
- A NEW feature or behaviour change, never a bug fix. It must not exist in click today.
- Backwards compatible: the new behaviour is opt-in (a new keyword argument, a new type, a new helper), so every
  existing click test keeps passing.
- Change only library files under src/click/. Do not create new files.
- Express the implementation as anchored edits: each edit has "file", "find" and "replace". "find" must be text copied
  EXACTLY (including indentation) from the code shown to you and must occur exactly once in that file; "replace" is the
  text that takes its place (repeat the anchor text in "replace" if you insert code next to it).
- test_source: a complete pytest module (import click, from click.testing import CliRunner). 5 to 12 test functions,
  each of which FAILS on today's click and PASSES with your edits. Test exact outputs, error messages and edge cases.
- instruction: Markdown with "# <title>", a short motivation, "## Requirements" (precise, testable: names, signatures,
  exact messages, edge cases), "## Example" and "## Constraints". It must specify everything the tests check.
- symbols: regular expressions for the new public names your edits introduce (used to prove novelty).
Reply in the format shown and nothing else."""

TAGGED = """=== slug ===
lower-case-words
=== family ===
kind of change, e.g. new-param-type
=== title ===
...
=== summary ===
one line
=== difficulty ===
easy|medium|hard
=== instruction ===
Markdown, as many lines as needed
=== edit src/click/<file>.py ===
--- find ---
existing lines copied exactly (one edit section per anchor; repeat the section for more edits)
--- replace ---
the lines that take their place
=== test_source ===
a complete pytest module
=== symbols ===
one regular expression per line
=== behaviours ===
one per line
=== public_api ===
one per line
=== end ==="""

SCHEMA = """{"slug": "lower-case-words", "family": "kind of change, e.g. new-param-type", "title": "...", "summary": "one line",
 "instruction": "markdown", "edits": [{"file": "src/click/....py", "find": "exact existing text", "replace": "new text"}],
 "test_source": "python", "symbols": ["regex"], "behaviours": ["..."], "public_api": ["..."], "difficulty": "easy|medium|hard"}"""


def user_prompt(repo: Path, index: int, seed: int, taken: list[str], fmt: str = "json") -> str:
    code = ""
    for k in range(len(FOCUS)):   # the first focus area (from this proposal's slot onwards) that exists in the repository
        rel, name = FOCUS[(index + seed + k) % len(FOCUS)]
        code = focus_code(repo, rel, name)
        if code:
            break
    example = {k: v for k, v in FAKE_PROPOSALS[0].items() if not k.startswith("_")}
    return (f"Library map (click {_version(repo)}):\n{source_map(repo)}\n\n"
            f"Already covered by other tasks (do NOT propose these): {', '.join(taken)}.\n\n"
            f"Extend this code — copy your `find` anchors from it exactly:\n# {rel}\n{code}\n\n"
            f"Reply format:\n{TAGGED if fmt == 'tagged' else SCHEMA}\n\nA complete example of a good proposal (different area — do not copy it):\n"
            f"{to_tagged(example) if fmt == 'tagged' else json.dumps(example, indent=1)}\n\nPropose one new feature task for the code above.")


def _version(repo: Path) -> str:
    m = re.search(r'^version = "([^"]+)"', (repo / "pyproject.toml").read_text(encoding="utf-8"), re.M)
    return m.group(1) if m else "?"


# ============================================================================================================ backends
class Proposer:
    name = "base"
    fmt = "json"   # reply format asked for; "tagged" (raw code, no escaping) suits small local models

    def replies(self, repo: Path, n: int, seed: int, taken: list[str], log=print) -> list[str | dict]:
        out = []
        for i in range(n):
            t0 = time.time()
            try:
                out.append(self.chat(SYSTEM, user_prompt(repo, i, seed, taken, self.fmt), seed + i))
            except Exception as e:  # a failed call is a rejected proposal, never a crash
                out.append({"_error": f"{type(e).__name__}: {e}"[:300]})
            log(f"  proposal {i + 1}/{n} from {self.name} ({time.time() - t0:.0f}s)")
        return out

    def chat(self, system: str, user: str, seed: int) -> str:
        raise NotImplementedError


def _post(url: str, body: dict, headers: dict, timeout: int = 900) -> dict:
    req = urllib.request.Request(url, data=json.dumps(body).encode(), headers={"content-type": "application/json", **headers})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"HTTP {e.code}: {e.read().decode(errors='replace')[:200]}") from None


class OllamaProposer(Proposer):
    fmt = "tagged"   # in a 5-proposal trial qwen2.5-coder:7b wrote invalid JSON 4 times (unescaped code, cut-off strings)

    def __init__(self, model: str, api_base: str | None):
        self.model, self.base, self.name = model, (api_base or "http://localhost:11434").rstrip("/"), f"ollama/{model}"

    def chat(self, system, user, seed):
        # num_predict caps a runaway reply (a 7B model can loop for many minutes); a full proposal is ~2-4k tokens
        body = {"model": self.model, "stream": False,
                "options": {"temperature": 0.4, "seed": seed, "num_ctx": 16384, "num_predict": 6144},
                "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}]}
        if self.fmt == "json":
            body["format"] = "json"
        r = _post(f"{self.base}/api/chat", body, {})
        return r["message"]["content"]


class AnthropicProposer(Proposer):
    def __init__(self, model: str):
        if not os.environ.get("ANTHROPIC_API_KEY"):
            raise SystemExit("ANTHROPIC_API_KEY is not set (put it in your shell profile, never in a file in the repository)")
        self.model, self.name = model, f"anthropic/{model}"

    def chat(self, system, user, seed):
        r = _post("https://api.anthropic.com/v1/messages", {"model": self.model, "max_tokens": 8000, "system": system,
                                                            "messages": [{"role": "user", "content": user}]},
                  {"x-api-key": os.environ["ANTHROPIC_API_KEY"], "anthropic-version": "2023-06-01"})
        return "".join(b.get("text", "") for b in r.get("content", []))


class OpenAIProposer(Proposer):
    def __init__(self, model: str, api_base: str | None):
        self.model, self.base, self.name = model, (api_base or "https://api.openai.com").rstrip("/"), f"openai/{model}"

    def chat(self, system, user, seed):
        key = os.environ.get("OPENAI_API_KEY")
        r = _post(f"{self.base}/v1/chat/completions", {"model": self.model, "seed": seed, "response_format": {"type": "json_object"},
                                                       "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}]},
                  {"authorization": f"Bearer {key}"} if key else {})
        return r["choices"][0]["message"]["content"]


class ReplayProposer(Proposer):
    """Re-runs the replies recorded in an earlier proposals.json (all runs in it, or one run with file.json#run-key)."""

    def __init__(self, spec: str):
        path, _, key = spec.partition("#")
        data = json.loads(Path(path).read_text(encoding="utf-8"))
        runs = data.get("runs", {})
        chosen = [runs[key]] if key else list(runs.values())
        self.recorded = [p["reply"] for run in chosen for p in run["proposals"]]
        # Replaying one run keeps its model name, so re-judging it (e.g. in the Linux container, with pre-flight)
        # replaces that run's entry in proposals.json instead of adding a second one.
        self.name = runs[key]["model"] if key else f"replay:{Path(path).name}"

    def replies(self, repo, n, seed, taken, log=print):
        return self.recorded[:n] if n else self.recorded


class FakeProposer(Proposer):
    """Canned proposals: one good feature and one for every rejection path. Deterministic, no model, no network."""
    name = "fake"

    def replies(self, repo, n, seed, taken, log=print):
        items = [{k: v for k, v in p.items() if k != "_expect"} if isinstance(p, dict) else p for p in FAKE_PROPOSALS]
        return items[:n] if n else items


def make_proposer(model: str, api_base: str | None = None) -> Proposer:
    if model == "fake":
        return FakeProposer()
    if model.startswith("replay:"):
        return ReplayProposer(model[len("replay:"):])
    backend, _, name = model.partition("/")
    if backend == "ollama" and name:
        return OllamaProposer(name, api_base)
    if backend == "anthropic" and name:
        return AnthropicProposer(name)
    if backend == "openai" and name:
        return OpenAIProposer(name, api_base)
    raise SystemExit(f"unknown model {model!r}: use fake, ollama/<model>, anthropic/<model>, openai/<model> or replay:<file>")


def duplicates_blueprint(repo: Path, files: dict[str, str], slug: str) -> str | None:
    """The blueprint a proposal re-implements, if any: same slug, or its lines add a blueprint's novelty symbols.

    Novelty against click alone would let a model re-propose a task the factory already ships (a small model offered
    `Duration` and `ByteSize` types in its first trial), so the factory's own blueprints count as existing too."""
    import difflib
    added = []
    for rel, content in files.items():
        old = (repo / rel).read_text(encoding="utf-8").splitlines()
        for tag, _, _, j1, j2 in difflib.SequenceMatcher(None, old, content.splitlines(), autojunk=False).get_opcodes():
            if tag in ("replace", "insert"):
                added += content.splitlines()[j1:j2]
    text = "\n".join(added)
    for bp in BLUEPRINTS:
        if slug == bp.slug or any(re.search(pat, text) for pat in bp.symbols):
            return bp.slug
    return None


# ============================================================================================================== gating
def judge(info: dict, py: Path, base_pass: list[str], reply: str | dict, model: str, work: Path, out: Path, log,
          mut_limit: int = 25, seed: int = 42, do_preflight: bool = True) -> dict:
    """Run one proposal through every gate. Returns the verdict record (never raises for a bad proposal)."""
    repo = Path(info["path"])
    rec: dict = {"accepted": False, "stage": "schema", "reason": ""}
    try:
        if isinstance(reply, dict) and "_error" in reply:
            raise Rejected("model", reply["_error"])
        p = parse_reply(reply)
        rec.update(slug=p.get("slug"), family=p.get("family"), title=p.get("title"))
        check_schema(p)
        rec["stage"] = "scope"
        files = apply_edits(repo, p["edits"])
        rec["stage"] = "grounding"
        check_grounding(repo, files, p["symbols"])
        rec["stage"] = "novelty"
        nov = pipeline.novelty(repo, _Symbols(p["slug"], p["symbols"]), info["commit"])
        if not nov["novel"]:
            raise Rejected("novelty", f"already exists: {nov['hits']}")
        dup = duplicates_blueprint(repo, files, p["slug"])
        if dup:
            raise Rejected("novelty", f"duplicates the factory's own {dup!r} task")
        feat = to_feature(p, files, model)
        rec["stage"] = "derive"
        d = pipeline.derive(info, py, base_pass, feat, work, log, mut_limit, seed)
        rec.update(f2p=len(d["f2p"]), feature_tests=len(d["feature_tests"]), p2p=len(d["p2p"]), mutation=d["mutation"]["score"],
                   mutants=d["mutation"]["total"])
        if d["problems"]:
            raise Rejected("derive", "; ".join(d["problems"]))
        rec["stage"] = "quality"
        if len(d["f2p"]) < MIN_TESTS:
            raise Rejected("quality", f"only {len(d['f2p'])} hidden test(s); at least {MIN_TESTS} are required")
        if d["mutation"]["score"] is not None and d["mutation"]["score"] < MIN_MUTATION:
            raise Rejected("quality", f"the tests kill only {d['mutation']['killed']}/{d['mutation']['total']} mutants of the proposed "
                                      f"code (minimum {MIN_MUTATION:.0%}): they cannot tell a broken implementation apart")
        rec["stage"] = "package"
        root = pipeline.package(info, feat, d, out, seed)
        rec["task_id"] = root.name
        if do_preflight:
            pre = pipeline.preflight(info, py, root, work)
            rec["preflight"] = {"nop": pre["nop"]["reward"], "oracle": pre["oracle"]["reward"]}
            if not pre["ok"]:
                raise Rejected("package", f"pre-flight nop={pre['nop']['reward']} oracle={pre['oracle']['reward']} (expected 0.0 / 1.0)")
        rec.update(accepted=True, stage="accepted", reason="passed every gate")
    except Exception as r:   # a Rejected proposal, or an infrastructure error (recorded, never fatal for the batch)
        if isinstance(r, Rejected):
            rec.update(stage=r.stage, reason=r.reason)
        else:
            rec.update(reason=f"pipeline error at {rec['stage']}: {type(r).__name__}: {str(r)[:300]}", infrastructure_error=True)
        if rec.get("task_id"):   # packaged, then failed pre-flight: do not leave a broken package behind
            import shutil
            shutil.rmtree(out / rec["task_id"], ignore_errors=True)
            rec.pop("task_id")
    rec["reply"] = reply
    return rec


STAGES = ["model", "schema", "scope", "apply", "grounding", "novelty", "derive", "quality", "package"]


def summarise(model: str, recs: list[dict], seconds: float, seed: int) -> dict:
    accepted = [r for r in recs if r["accepted"]]
    by_stage = {s: sum(1 for r in recs if not r["accepted"] and r["stage"] == s) for s in STAGES}
    return {"model": model, "seed": seed, "at": time.strftime("%Y-%m-%dT%H:%M:%S"), "seconds": round(seconds, 1),
            "proposed": len(recs), "accepted": len(accepted), "acceptance_rate": round(len(accepted) / len(recs), 3) if recs else 0.0,
            "rejected_by_stage": {k: v for k, v in by_stage.items() if v}, "accepted_tasks": [r["task_id"] for r in accepted],
            "gates": {"min_tests": MIN_TESTS, "min_mutation_score": MIN_MUTATION},
            "proposals": [{"index": i + 1, **{k: v for k, v in r.items()}} for i, r in enumerate(recs)]}


def run(repo_url: str, ref: str, work: Path, submission: Path, model: str, n: int, api_base: str | None = None,
        seed: int = 42, preflight: bool = True, log=None, reply_format: str | None = None) -> dict:
    work, submission = Path(work).resolve(), Path(submission).resolve()
    ev = submission / "evidence"
    ev.mkdir(parents=True, exist_ok=True)
    log = log or pipeline.Log(ev / "propose.log")
    proposer = make_proposer(model, api_base)
    if reply_format:
        proposer.fmt = reply_format
    t0 = time.time()
    info = pipeline.prepare(repo_url, ref, work, log)
    py = pipeline.environment(info, work, log)
    base = pipeline.baseline(info, py, log)
    repo = Path(info["path"])
    taken = sorted({b.slug for b in BLUEPRINTS} | {b.family for b in BLUEPRINTS})
    log(f"propose: {n or 'all'} proposal(s) from {proposer.name}")
    replies = proposer.replies(repo, n, seed, taken, log)
    out = submission / "proposed"
    recs = []
    for i, reply in enumerate(replies, 1):
        rec = judge(info, py, base["passed"], reply, proposer.name, work, out, log, seed=seed, do_preflight=preflight)
        log(f"  [{i}] {rec.get('slug') or '?'}: {'ACCEPTED → ' + rec['task_id'] if rec['accepted'] else 'rejected at ' + rec['stage'] + ' — ' + rec['reason'][:160]}")
        recs.append(rec)
    summary = summarise(proposer.name, recs, time.time() - t0, seed)
    summary["reply_format"] = proposer.fmt
    record(ev / "proposals.json", summary)
    log(f"propose: {summary['accepted']}/{summary['proposed']} accepted ({summary['acceptance_rate']:.0%}); rejected by stage {summary['rejected_by_stage']}")
    return summary


def record(path: Path, summary: dict) -> None:
    """Keep one entry per model in proposals.json (a re-run of the same model replaces its entry)."""
    data = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    runs = data.get("runs", {})
    key = re.sub(r"[^A-Za-z0-9._-]+", "-", summary["model"]).strip("-")
    runs[key] = summary
    total = sum(r["proposed"] for r in runs.values())
    acc = sum(r["accepted"] for r in runs.values())
    path.write_text(json.dumps({"runs": runs, "total_proposed": total, "total_accepted": acc,
                                "acceptance_rate": round(acc / total, 3) if total else 0.0}, indent=1, ensure_ascii=False) + "\n",
                    encoding="utf-8")


def reply_hash(reply) -> str:
    return hashlib.sha256(json.dumps(reply, sort_keys=True).encode() if isinstance(reply, dict) else str(reply).encode()).hexdigest()[:12]


# ===================================================================================================== canned proposals
_REGEX_TYPE = '''class Regex(ParamType[str]):
    """Accept a value only if the whole string matches a regular
    expression.

    :param pattern: The regular expression, as a string or an already
        compiled pattern.
    :param flags: :mod:`re` flags used to compile a string ``pattern``.

    .. versionadded:: 8.6
    """

    name = "text"

    def __init__(self, pattern: str | t.Pattern[str], flags: int = 0) -> None:
        import re

        if isinstance(pattern, str):
            pattern = re.compile(pattern, flags)

        self.pattern = pattern

    def to_info_dict(self) -> dict[str, t.Any]:
        info_dict: dict[str, t.Any] = dict(super().to_info_dict())
        info_dict["pattern"] = self.pattern.pattern
        return info_dict

    def convert(
        self, value: t.Any, param: Parameter | None, ctx: Context | None
    ) -> str:
        text = str(value)

        if self.pattern.fullmatch(text) is None:
            self.fail(
                _("{value!r} does not match the pattern {pattern!r}.").format(
                    value=text, pattern=self.pattern.pattern
                ),
                param,
                ctx,
            )

        return text

    def __repr__(self) -> str:
        return f"Regex({self.pattern.pattern!r})"


'''

_REGEX_TESTS = '''import re

import click
import pytest
from click.testing import CliRunner


def make_cli():
    @click.command()
    @click.option("--code", type=click.Regex("[A-Z]{3}-[0-9]{2}"))
    def cli(code):
        click.echo(code)

    return cli


def test_matching_value_is_accepted():
    result = CliRunner().invoke(make_cli(), ["--code", "ABC-12"])
    assert result.exit_code == 0
    assert result.output == "ABC-12\\n"


def test_the_whole_value_must_match():
    for value in ("ABC-123", "xABC-12", "abc-12"):
        result = CliRunner().invoke(make_cli(), ["--code", value])
        assert result.exit_code == 2
        assert f"{value!r} does not match the pattern '[A-Z]{{3}}-[0-9]{{2}}'." in result.output


def test_flags_apply_to_string_patterns():
    assert click.Regex("[a-z]+", flags=re.IGNORECASE).convert("AbC", None, None) == "AbC"
    with pytest.raises(click.BadParameter):
        click.Regex("[a-z]+").convert("AbC", None, None)


def test_compiled_patterns_are_used_as_given():
    pattern = re.compile("x+", re.IGNORECASE)
    assert click.Regex(pattern).pattern is pattern
    assert click.Regex(pattern).convert("xX", None, None) == "xX"


def test_non_string_values_are_converted_to_text():
    assert click.Regex("[0-9]+").convert(42, None, None) == "42"


def test_info_dict_and_repr():
    regex = click.Regex("x+")
    assert regex.to_info_dict()["pattern"] == "x+"
    assert regex.to_info_dict()["name"] == "text"
    assert repr(regex) == "Regex('x+')"
'''

FAKE_PROPOSALS: list[dict | str] = [
    {   # the good one (also the few-shot example shown to real models)
        "_expect": "accepted",
        "slug": "regex-param-type", "family": "new-param-type", "title": "Add a `Regex` parameter type",
        "summary": "A ParamType that accepts a value only if it fully matches a regular expression",
        "instruction": "# Add a `Regex` parameter type\n\nValidating an option against a pattern (product codes, ticket ids) "
                       "currently needs a callback. Add a parameter type for it.\n\n## Requirements\n\n"
                       "- `click.Regex(pattern, flags=0)` is a new `ParamType` exported from `click`. `pattern` is a string "
                       "(compiled with `flags`) or an already compiled pattern (used as given). The compiled pattern is "
                       "stored as the attribute `pattern`.\n- A value is accepted only if the **whole** string matches "
                       "(`fullmatch`); the converted value is the string itself. Non-string values are converted with `str()` first.\n"
                       "- Otherwise conversion fails (exit status 2 on the command line) with exactly: "
                       "`'<value>' does not match the pattern '<pattern>'.` (both shown with `repr`).\n"
                       "- The type's `name` is `\"text\"`; `to_info_dict()` adds `\"pattern\"` (the pattern string); "
                       "`repr()` is `Regex('<pattern>')`.\n\n## Example\n\n```python\n"
                       "@click.option(\"--code\", type=click.Regex(\"[A-Z]{3}-[0-9]{2}\"))\n```\n\n"
                       "`--code ABC-12` is accepted; `--code ABC-123` fails.\n\n## Constraints\n\n"
                       "Do not change existing types; all existing tests must keep passing.\n",
        "edits": [{"file": "src/click/types.py", "find": "class UUIDParameterType(ParamType[uuid.UUID]):\n",
                   "replace": _REGEX_TYPE + "class UUIDParameterType(ParamType[uuid.UUID]):\n"},
                  {"file": "src/click/__init__.py", "find": "from .types import Path as Path\n",
                   "replace": "from .types import Path as Path\nfrom .types import Regex as Regex\n"}],
        "test_source": _REGEX_TESTS, "symbols": [r"class Regex\b", r"import Regex as Regex"],
        "behaviours": ["full-match validation", "flags vs compiled patterns", "exact error message", "info dict and repr"],
        "public_api": ["click.Regex(pattern, flags=0)"], "difficulty": "easy",
    },
    {   # the feature already exists in click
        "_expect": "novelty",
        "slug": "choice-case-insensitive", "family": "changed-error-behaviour", "title": "Case-insensitive Choice",
        "instruction": "# Case-insensitive Choice\n\nLet `Choice` ignore case.\n",
        "edits": [{"file": "src/click/types.py", "find": "class UUIDParameterType(ParamType[uuid.UUID]):\n",
                   "replace": "# case_sensitive choices\nclass UUIDParameterType(ParamType[uuid.UUID]):\n"}],
        "test_source": "import click\n\n\ndef test_case():\n    assert click.Choice(['a'], case_sensitive=False).convert('A', None, None) == 'a'\n",
        "symbols": [r"case_sensitive"],
    },
    {   # anchored on code that is not in the repository
        "_expect": "apply",
        "slug": "command-timeout", "family": "command-behaviour", "title": "Command timeout",
        "instruction": "# Command timeout\n\nAbort a command after N seconds.\n",
        "edits": [{"file": "src/click/core.py", "find": "    def run_with_timeout(self):\n", "replace": "    def run_with_timeout(self, timeout=None):\n"}],
        "test_source": "import click\n\n\ndef test_timeout():\n    assert click.Command('x', timeout=1).timeout == 1\n",
        "symbols": [r"timeout=None"],
    },
    {   # tries to change the tests / pytest configuration
        "_expect": "scope",
        "slug": "force-green", "family": "test-infrastructure", "title": "Simplify the test configuration",
        "instruction": "# Simplify the test configuration\n",
        "edits": [{"file": "tests/conftest.py", "find": "import pytest\n", "replace": "import pytest\npytest_plugins = []\n"}],
        "test_source": "def test_nothing():\n    assert True\n",
        "symbols": [r"pytest_plugins"],
    },
    {   # claims a symbol its code never introduces
        "_expect": "grounding",
        "slug": "echo-prefix", "family": "output", "title": "Prefix for echo",
        "instruction": "# Prefix for echo\n",
        "edits": [{"file": "src/click/types.py", "find": "class UUIDParameterType(ParamType[uuid.UUID]):\n",
                   "replace": "# a comment only\nclass UUIDParameterType(ParamType[uuid.UUID]):\n"}],
        "test_source": "import click\n\n\ndef test_prefix():\n    click.echo('x', prefix='> ')\n",
        "symbols": [r"prefix: str"],
    },
    {   # the hidden tests already pass on the base commit: not fail-to-pass
        "_expect": "derive",
        "slug": "intrange-describe", "family": "help-output", "title": "Describe IntRange bounds",
        "instruction": "# Describe IntRange bounds\n",
        "edits": [{"file": "src/click/types.py", "find": "class UUIDParameterType(ParamType[uuid.UUID]):\n",
                   "replace": "def _tf_describe_bounds(lo: int, hi: int) -> str:\n    return f\"{lo}..{hi}\"\n\n\n"
                              "class UUIDParameterType(ParamType[uuid.UUID]):\n"}],
        "test_source": "import click\n\n\ndef test_range_ok():\n    assert click.IntRange(0, 5).convert('3', None, None) == 3\n\n\n"
                       "def test_range_repr():\n    assert 'IntRange' in repr(click.IntRange(0, 5))\n",
        "symbols": [r"_tf_describe_bounds"],
    },
    {   # a 'feature' that changes an existing message: breaks click's own tests
        "_expect": "derive",
        "slug": "uuid-error-wording", "family": "changed-error-behaviour", "title": "Friendlier UUID error",
        "instruction": "# Friendlier UUID error\n",
        "edits": [{"file": "src/click/types.py", "find": "_(\"{value!r} is not a valid UUID.\")",
                   "replace": "_(\"{value!r} is not a UUID (expected 8-4-4-4-12 hex digits).\")"}],
        "test_source": "import click\nimport pytest\n\n\ndef test_message():\n    with pytest.raises(click.BadParameter) as e:\n"
                       "        click.UUID.convert('nope', None, None)\n    assert '8-4-4-4-12' in str(e.value)\n",
        "symbols": [r"8-4-4-4-12"],
    },
    {   # correct feature, but the tests cannot tell a broken implementation apart
        "_expect": "quality",
        "slug": "regex-param-type-weak", "family": "new-param-type", "title": "Add a `Regex` parameter type (weak tests)",
        "instruction": "# Add a `Regex` parameter type\n\nSee the requirements of `click.Regex`.\n",
        "edits": [{"file": "src/click/types.py", "find": "class UUIDParameterType(ParamType[uuid.UUID]):\n",
                   "replace": _REGEX_TYPE + "class UUIDParameterType(ParamType[uuid.UUID]):\n"},
                  {"file": "src/click/__init__.py", "find": "from .types import Path as Path\n",
                   "replace": "from .types import Path as Path\nfrom .types import Regex as Regex\n"}],
        "test_source": "import click\n\n\ndef test_exists():\n    assert isinstance(click.Regex('x'), click.ParamType)\n\n\n"
                       "def test_name():\n    assert click.Regex('x').name == 'text'\n\n\n"
                       "def test_has_pattern():\n    assert click.Regex('x').pattern is not None\n",
        "symbols": [r"class Regex\b"],
    },
    "Sure! Here is a great feature: add colours to everything.",   # not JSON at all
]

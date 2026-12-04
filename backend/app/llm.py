"""Safe local-LLM client (Ollama native API) — built so a laptop never freezes.

Why: an 8B model on an 8 GB Mac fills unified memory and the GPU, and the machine hangs. Defaults here:
  * small coding model, OSI-licensed: qwen2.5-coder 0.5b/1.5b (Apache-2.0). Non-OSI weights (Llama community licence,
    Gemma terms) are refused unless TASKFORGE_ALLOW_NON_OSI_MODELS=1.
  * CPU only (num_gpu=0), half the cores, 4k context, capped output, unloaded right after the call (keep_alive=0)
  * one call at a time across the whole process (a lock), and a hard request timeout
  * TASKFORGE_OFFLINE=1 or no Ollama → `available()` is False and callers use their deterministic path
Env: TASKFORGE_LOCAL_MODEL, TASKFORGE_LLM_GPU=1 (opt back into Metal), LOCAL_LLM_BASE_URL.
"""
from __future__ import annotations

import os
import threading

import httpx

BASE = os.getenv("LOCAL_LLM_BASE_URL", "http://localhost:11434/v1").removesuffix("/v1")
MODEL = os.getenv("TASKFORGE_LOCAL_MODEL", "qwen2.5-coder:1.5b")
OSI_MODELS = {   # family prefix → licence (weights)
    "qwen2.5-coder": "Apache-2.0", "qwen2.5": "Apache-2.0", "qwen3": "Apache-2.0", "deepseek-coder": "MIT (code) / DeepSeek licence (weights) — not OSI",
    "starcoder2": "BigCode OpenRAIL-M — not OSI", "granite-code": "Apache-2.0", "granite3": "Apache-2.0", "phi3": "MIT", "phi4": "MIT",
    "mistral": "Apache-2.0", "olmo2": "Apache-2.0", "smollm2": "Apache-2.0",
}
NOT_OSI = ("llama", "gemma", "codellama", "deepseek", "starcoder")
_lock = threading.Lock()


def licence(model: str) -> tuple[str, bool]:
    fam = model.split(":")[0]
    for k, v in sorted(OSI_MODELS.items(), key=lambda kv: -len(kv[0])):
        if fam.startswith(k):
            return v, "not OSI" not in v
    return ("non-OSI licence" if fam.startswith(NOT_OSI) else "unknown licence"), False


def _offline() -> bool:
    return os.getenv("TASKFORGE_OFFLINE", "0") == "1"


PREFER = ("qwen2.5-coder", "qwen3", "qwen2.5", "granite-code", "phi4", "phi3", "mistral", "granite3", "olmo2", "smollm2")
_resolved: dict[str, str] = {}


def _size(name: str) -> float:
    tag = name.split(":")[-1].lower().rstrip("b")
    try:
        return float(tag)
    except ValueError:
        return 99.0


def resolve(names: list[str]) -> str:
    """The model to use: TASKFORGE_LOCAL_MODEL if set or installed; otherwise the best installed OSI-licensed coding model
    (family order in PREFER, smallest size first so a laptop stays responsive). Falls back to MODEL when none fits."""
    if os.getenv("TASKFORGE_LOCAL_MODEL") or MODEL in names:
        return MODEL
    allow = os.getenv("TASKFORGE_ALLOW_NON_OSI_MODELS") == "1"
    for fam in PREFER:
        pick = sorted((n for n in names if n.split(":")[0] == fam and (allow or licence(n)[1])), key=_size)
        if pick:
            return pick[0]
    return MODEL


def active_model() -> str:
    """Resolved model for this process (cached after the first successful Ollama listing)."""
    if "m" not in _resolved:
        status()
    return _resolved.get("m", MODEL)


def status() -> dict:
    if _offline():
        return {"available": False, "reason": "TASKFORGE_OFFLINE=1", "model": MODEL}
    try:
        names = [m["name"] for m in httpx.get(f"{BASE}/api/tags", timeout=2).json().get("models", [])]
    except Exception:  # noqa: BLE001
        return {"available": False, "reason": "Ollama not running", "model": MODEL, "installed": []}
    model = resolve(names)
    _resolved["m"] = model
    lic, ok = licence(model)
    allowed = ok or os.getenv("TASKFORGE_ALLOW_NON_OSI_MODELS") == "1"
    return {"available": model in names and allowed, "model": model, "requested": MODEL, "fallback": model != MODEL,
            "licence": lic, "osi": ok, "installed": names,
            "reason": None if model in names and allowed else (f"{model} not pulled (ollama pull {model})" if model not in names else f"{model}: {lic}"),
            "profile": profile()}


def available() -> bool:
    return bool(status()["available"])


def profile() -> dict:
    gpu = os.getenv("TASKFORGE_LLM_GPU") == "1"
    return {"num_gpu": None if gpu else 0, "num_thread": max(1, (os.cpu_count() or 4) // 2), "num_ctx": 4096,
            "num_predict": 1200, "keep_alive": 0, "device": "gpu" if gpu else "cpu"}


def chat(messages: list[dict], model: str | None = None, temperature: float = 0.0, seed: int = 42, timeout: float = 240) -> dict:
    """One guarded chat call. Raises RuntimeError when the model is unavailable or not OSI-licensed."""
    model = model or active_model()
    lic, ok = licence(model)
    if not ok and os.getenv("TASKFORGE_ALLOW_NON_OSI_MODELS") != "1":
        raise RuntimeError(f"{model} has a {lic}; set TASKFORGE_ALLOW_NON_OSI_MODELS=1 to use it anyway")
    if _offline():
        raise RuntimeError("offline mode: no LLM calls")
    p = profile()
    options = {"temperature": temperature, "seed": seed, "num_thread": p["num_thread"], "num_ctx": p["num_ctx"], "num_predict": p["num_predict"]}
    if p["num_gpu"] is not None:
        options["num_gpu"] = p["num_gpu"]
    with _lock:   # never two models / two generations at once
        r = httpx.post(f"{BASE}/api/chat", timeout=timeout,
                       json={"model": model, "messages": messages, "stream": False, "keep_alive": p["keep_alive"], "options": options})
    r.raise_for_status()
    js = r.json()
    return {"text": js.get("message", {}).get("content", ""), "model": model, "prompt_tokens": js.get("prompt_eval_count", 0),
            "completion_tokens": js.get("eval_count", 0), "seconds": round(js.get("total_duration", 0) / 1e9, 2)}

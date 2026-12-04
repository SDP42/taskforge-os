"""TaskForge OS — FastAPI entrypoint."""
from __future__ import annotations

import asyncio
import contextlib
import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import vault  # noqa: F401  (N31: installs the egress guard; sealed when TASKFORGE_VAULT=1)
from app.api.routes import router
from app.intel import orchestra
from app.intel.jarvis import get as jarvis

# The company simulation and JARVIS only run while someone is looking (a UI connected to /api/stream), and at a
# laptop-friendly pace — with nothing connected the backend idles at ~0 % CPU. TASKFORGE_ALWAYS_ON=1 restores the old
# always-running behaviour (e.g. for a long unattended demo).
CYCLE_SECONDS = int(os.getenv("JARVIS_CYCLE_SECONDS", "30"))
SIM_SECONDS = float(os.getenv("SIM_TICK_SECONDS", "5"))
ALWAYS_ON = os.getenv("TASKFORGE_ALWAYS_ON", "0") == "1"


def _watched() -> bool:
    from app.api.routes import STREAM_CLIENTS
    return ALWAYS_ON or STREAM_CLIENTS["n"] > 0


# Sync endpoints run in AnyIO's thread pool (40 threads by default). Most of ours are CPU-bound Python, so 40 at once
# only fight over the GIL and peg every core when the OS opens and many windows load together. 6 keeps the UI
# responsive and leaves the laptop usable; TASKFORGE_THREADS overrides it.
THREADS = max(2, int(os.getenv("TASKFORGE_THREADS", "6")))


async def _every(seconds: float, fn, first_delay: float = 0.0):
    loop = asyncio.get_running_loop()
    was = False
    while True:
        if _watched():
            if not was and first_delay:      # a UI just connected: let its first page load finish before heavy work
                was = True
                await asyncio.sleep(first_delay)
                continue
            was = True
            with contextlib.suppress(Exception):
                await loop.run_in_executor(None, fn)
            await asyncio.sleep(seconds)
        else:
            was = False
            await asyncio.sleep(1)   # idle: check once a second whether a UI has connected


async def _autopilot():
    await _every(CYCLE_SECONDS, lambda: jarvis().cycle(), first_delay=12)


async def _simulation():
    await _every(SIM_SECONDS, lambda: orchestra.get().tick(jarvis()), first_delay=6)


@contextlib.asynccontextmanager
async def lifespan(_: FastAPI):
    with contextlib.suppress(Exception):
        from app.factory.repos import restore
        restore()
    with contextlib.suppress(Exception):
        import anyio.to_thread
        anyio.to_thread.current_default_thread_limiter().total_tokens = THREADS
    tasks = [asyncio.create_task(_autopilot()), asyncio.create_task(_simulation())]
    from app.business.mcp_server import http_lifespan
    async with http_lifespan():   # the MCP Streamable HTTP session manager lives as long as the app
        yield
    for t in tasks:
        t.cancel()


app = FastAPI(title="TaskForge OS", version="0.1.0", lifespan=lifespan,
              description="Coding Task Factory + autonomous company intelligence (JARVIS).")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


@app.middleware("http")
async def _vault_header(request, call_next):
    """N31: every response says whether the Private Vault is sealed."""
    from app import vault
    response = await call_next(request)
    response.headers["X-TaskForge-Vault"] = "sealed" if vault.enabled() else "open"
    return response
app.include_router(router)
from app.api.judge import router as judge_router  # noqa: E402  (Judge Mode: read-only submission/ files)
app.include_router(judge_router)
from app.story.api import router as story_router  # noqa: E402  (Story Mode Conductor)
app.include_router(story_router)
from app.voice.api import router as voice_router  # noqa: E402  (narration voice)
app.include_router(voice_router)
from app.business.api import router as biz_router, v1 as biz_v1  # noqa: E402  (Business Integration)
app.include_router(biz_router)
app.include_router(biz_v1)
from app.business import mcp_server as _mcp  # noqa: E402  (MCP, Streamable HTTP at /mcp)
app.mount("/mcp", _mcp.asgi)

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

CYCLE_SECONDS = int(os.getenv("JARVIS_CYCLE_SECONDS", "8"))


async def _autopilot():
    loop = asyncio.get_running_loop()
    while True:
        with contextlib.suppress(Exception):
            await loop.run_in_executor(None, jarvis().cycle)
        await asyncio.sleep(CYCLE_SECONDS)


SIM_SECONDS = float(os.getenv("SIM_TICK_SECONDS", "3"))


async def _simulation():
    loop = asyncio.get_running_loop()
    while True:
        with contextlib.suppress(Exception):
            await loop.run_in_executor(None, orchestra.get().tick, jarvis())
        await asyncio.sleep(SIM_SECONDS)


@contextlib.asynccontextmanager
async def lifespan(_: FastAPI):
    with contextlib.suppress(Exception):
        from app.factory.repos import restore
        restore()
    tasks = [asyncio.create_task(_autopilot()), asyncio.create_task(_simulation())]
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

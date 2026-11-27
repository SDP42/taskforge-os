"""TaskForge OS — FastAPI entrypoint."""
from __future__ import annotations

import asyncio
import contextlib
import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router
from app.intel.jarvis import get as jarvis

CYCLE_SECONDS = int(os.getenv("JARVIS_CYCLE_SECONDS", "8"))


async def _autopilot():
    loop = asyncio.get_running_loop()
    while True:
        with contextlib.suppress(Exception):
            await loop.run_in_executor(None, jarvis().cycle)
        await asyncio.sleep(CYCLE_SECONDS)


@contextlib.asynccontextmanager
async def lifespan(_: FastAPI):
    task = asyncio.create_task(_autopilot())
    yield
    task.cancel()


app = FastAPI(title="TaskForge OS", version="0.1.0", lifespan=lifespan,
              description="Coding Task Factory + autonomous company intelligence (JARVIS).")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
app.include_router(router)

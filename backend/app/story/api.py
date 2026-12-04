"""Story Mode API (docs/16 §7.3) — additive router under /api/story."""
from __future__ import annotations

import asyncio
import json

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import Response, StreamingResponse
from pydantic import BaseModel, ValidationError

from app.story import conductor

router = APIRouter(prefix="/api/story", tags=["story"])


class RunReq(BaseModel):
    story_id: str
    mode: str | None = None          # live | replay (default: the story's default_mode)
    presenter: bool = False
    speed: float = 1.0
    narrated: bool = False           # the client speaks each line; steps wait for it (with a cap)


class ControlReq(BaseModel):
    action: str
    value: str | float | None = None


@router.get("/library")
def story_library():
    return conductor.library()


@router.get("/library/{story_id}")
def story_detail(story_id: str):
    try:
        return conductor.get_story(story_id).model_dump()
    except KeyError as e:
        raise HTTPException(404, f"no story {story_id}") from e


@router.post("/library")
def story_save(story: dict):
    """Story Author: validate and save a story (GET calls only; saved as custom-<id>, never over a built-in)."""
    try:
        st = conductor.save_custom(story)
    except (ValueError, ValidationError) as e:
        raise HTTPException(422, str(e)[:500]) from e
    _bus_audit(st.id)
    return {"id": st.id, "steps": sum(len(c.steps) for c in st.chapters)}


@router.delete("/library/{story_id}")
def story_delete(story_id: str):
    if not conductor.delete_custom(story_id):
        raise HTTPException(404, "only authored (custom-) stories can be deleted")
    return {"ok": True}


def _bus_audit(sid: str):
    try:
        from app import bus
        bus.emit("story.authored", f"Story authored: {sid}", "info", data={"story": sid})
    except Exception:  # noqa: BLE001
        pass


@router.post("/runs")
def story_run(req: RunReq):
    if req.mode not in (None, "live", "replay"):
        raise HTTPException(422, "mode must be live or replay")
    try:
        r = conductor.start(req.story_id, req.mode, req.presenter, req.speed, narrated=req.narrated)
    except KeyError as e:
        raise HTTPException(404, f"no story {req.story_id}") from e
    return {"run_id": r.id, "mode": r.mode}


def _run(run_id: str) -> conductor.Run:
    r = conductor.RUNS.get(run_id)
    if not r:
        raise HTTPException(404, "no such run")
    return r


@router.get("/runs/{run_id}")
def story_state(run_id: str):
    return _run(run_id).snapshot()


@router.get("/runs/{run_id}/events")
def story_events(run_id: str, since: int = 0):
    r = _run(run_id)
    return {"events": r.events[since:], "next": len(r.events), "state": r.state}


@router.get("/runs/{run_id}/stream")
async def story_stream(run_id: str, request: Request, since: int = 0):
    r = _run(run_id)

    async def gen():
        i = since
        while not await request.is_disconnected():
            while i < len(r.events):
                yield f"data: {json.dumps(r.events[i], default=str)}\n\n"; i += 1
            if r.state != "running" and i >= len(r.events):
                break
            await asyncio.sleep(0.25)
    return StreamingResponse(gen(), media_type="text/event-stream")


@router.post("/runs/{run_id}/control")
def story_control(run_id: str, req: ControlReq):
    try:
        return _run(run_id).control(req.action, req.value)
    except ValueError as e:
        raise HTTPException(422, str(e)) from e


@router.get("/runs/{run_id}/ledger")
def story_ledger(run_id: str):
    r = _run(run_id)
    return {"story": r.story.id, "mode": r.mode, "state": r.state, "ledger": r.ledger, "ending": r.ending}


@router.get("/runs/{run_id}/report.pdf")
def story_report(run_id: str):
    from app.reports import markdown_pdf
    r = _run(run_id)
    return Response(markdown_pdf(conductor.report_markdown(r)), media_type="application/pdf",
                    headers={"Content-Disposition": f'attachment; filename="story-{r.story.id}-{r.id}.pdf"'})

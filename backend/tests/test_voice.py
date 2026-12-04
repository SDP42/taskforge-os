"""Narration voice: stable keys shared with the frontend, speech-friendly text, every fixed line rendered and committed,
and the conductor's narration hold (a step waits for its voice line, but never forever)."""
import json
import time

from app.story import conductor
from app.voice import build, tts


def test_key_is_stable_and_matches_the_frontend():
    # the same constants are asserted in frontend/src/voice/__tests__/narrator.test.ts
    assert tts.key("Hello from TaskForge") == "c33e915c"
    assert tts.key("Hello from TaskForge", "host") == "b267fa31"
    assert tts.key("  Hello   from TaskForge ") == tts.key("Hello from TaskForge")      # whitespace never changes the key


def test_spoken_text_reads_well():
    s = tts.spoken("Trust Court: verdict REJECT — 3 regressions, ₹1,234.5/hour at risk · see 0123456789abcdef")
    assert s.startswith("Trust Court. ") and "Reject" in s and "1,234.5 rupees per hour" in s
    assert "0123456789abcdef" not in s and "—" not in s and "·" not in s
    assert tts.spoken("Hire which agent for the sales tasks: local or cloud?").startswith("Hire which agent for the sales tasks:")
    assert "API" in tts.spoken("The API and MCP stay as acronyms")


def test_every_fixed_line_is_rendered_and_committed():
    man = tts.static_manifest()
    missing = [t for t in build.all_lines() if tts.key(t) not in man or not (tts.STATIC / f"{tts.key(t)}.mp3").exists()]
    assert not missing, f"run `python -m app.voice.build` — {len(missing)} lines have no audio, e.g. {missing[:3]}"
    for k, e in list(man.items())[:20]:
        assert e["d"] > 0.5 and all(0 <= w[2] <= 1 for w in e["w"]), k


def test_feature_lines_are_short_enough_to_feel_live():
    lines = json.loads(build.LINES.read_text(encoding="utf-8"))
    assert all(len(t.split()) <= 32 for t in lines.values())


def test_narrated_run_waits_for_its_voice_line_then_moves_on(monkeypatch):
    monkeypatch.setattr(conductor, "HOLD_MAX_S", 2.0)
    r = conductor.start("director-hero", mode="replay", narrated=True, speed=4.0)
    try:
        time.sleep(0.8)
        assert r.held == "intro" and not any(e["kind"] == "step_start" for e in r.events)   # still on the intro line
        r.control("release", "wrong-token")
        assert r.held == "intro"                                                            # a stale release is ignored
        r.control("release", "intro")
        deadline = time.time() + 5
        while time.time() < deadline and not any(e["kind"] == "step_start" for e in r.events):
            time.sleep(0.05)
        step = next(e for e in r.events if e["kind"] == "step_start")
        assert step["say"] and step["hold"] == "track1.0"
        deadline = time.time() + 6                                                          # nobody releases: the cap moves it on
        while time.time() < deadline and sum(e["kind"] == "step_start" for e in r.events) < 2:
            time.sleep(0.1)
        assert sum(e["kind"] == "step_start" for e in r.events) >= 2
    finally:
        r.control("stop")


def test_unnarrated_run_never_holds():
    r = conductor.start("director-hero", mode="replay", narrated=False, speed=4.0)
    try:
        time.sleep(0.5)
        assert r.held is None and any(e["kind"] == "step_start" for e in r.events)
    finally:
        r.control("stop")

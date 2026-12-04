# 21 · Narration and voice

Every story, tour and live feature in TaskForge OS can be narrated by a neural voice. The goal is that each feature
explains itself. A first-time viewer should hear what is happening, why it matters and what the number on screen means,
with no gaps, no robotic reading of symbols, and captions that follow the voice word by word.

## The voices

| Role | Voice | Rate | Used for |
|---|---|---|---|
| `narrator` | Microsoft **en-IN-PrabhatNeural** (Indian English, male) | −3 % | Stories, tours, live-feature lines, JARVIS, the Engineer in the podcast, people in Mission Theatre |
| `host` | Microsoft **en-IN-NeerjaNeural** (Indian English, female) | 0 % | The podcast host, and departments in Mission Theatre |

Audio is rendered with [edge-tts](https://github.com/rany2/edge-tts) (`edge-tts>=7.0` in `backend/requirements.txt`).
The script text is sent to Microsoft's speech service **when a line is rendered**:
- at build time for fixed lines;
- on first use for dynamic lines.

Playback never needs the network for a line that is already rendered.

## Where a line's audio comes from

The client resolves each line in this order (`frontend/src/voice/narrator.ts → resolve`):
1. **Static.** The line is in `frontend/public/voice/manifest.json`. It plays `/voice/<key>.mp3`. These files are
   committed: 180 lines, about 8.8 MB. They cover every story's intro, steps, decisions and endings, plus every
   live-feature line.
2. **Rendered on demand.** `GET /api/voice/line?text=…&voice=…` renders the line once and caches it in
   `backend/data/voice-cache/`. Later requests are served from `/api/voice/cache/<key>.mp3`. This covers podcast
   episodes, JARVIS replies and story values that differ from the recording.
3. **Browser voice.** If the service can't be reached, the browser's `speechSynthesis` is used, preferring an en-IN voice.
   This happens when the Vault is sealed, when the machine is offline, or when the render fails.

### Line keys

Both sides compute the same key: FNV-1a 32 over `"<voice>|<text with whitespace collapsed>"`, as 8 hex characters.

| Text | Voice | Key |
|---|---|---|
| `Hello from TaskForge` | narrator | `c33e915c` |
| `Hello from TaskForge` | host | `b267fa31` |

These constants are asserted in `backend/tests/test_voice.py` and in `frontend/src/voice/__tests__/narrator.test.ts`.
If you change the hash on one side only, both tests fail.

### Captions follow the voice

Each manifest entry is `{d: duration_s, w: [[t0, t1, fraction], …]}`. One entry per spoken word gives its start time,
its end time, and how far through the spoken text it ends. `Karaoke` (`src/voice/VoiceUI.tsx`) lights the caption up to
the current fraction. The spoken part is bright and the rest is dim.

## Speech-friendly text

Captions are written for the screen. `tts.spoken()` rewrites them for the ear before rendering:

| On screen | Spoken |
|---|---|
| `Trust Court: verdict…` | `Trust Court. Verdict…` (only for capitalised app titles) |
| `₹1,234/hour` | `1,234 rupees per hour` |
| `→  ·  —  ×  ≥  ≤` | `to`, a comma, a comma, `times`, `at least`, `at most` |
| `REJECT`, `APPROVE` | `Reject`, `Approve`. Real acronyms such as API, MCP, IRT, ROI, CI and PR stay as letters. |
| A git hash or batch hash | Dropped. Hashes are for the screen. |
| `Ed25519`, `a11y`, `⌘K` | `Ed 25519`, `accessibility`, `Command K` |

## How it sounds smooth

* **One audio graph.** Lines go through `master → warmth/air EQ → compressor → analyser`, so the loudness is even from
  line to line. The analyser drives the level bars on the voice chip.
* **Short fades.** A line fades in over 40 ms and out over 60 ms. There are no clicks, and a line that is interrupted
  doesn't cut mid-syllable.
* **Breaths, not silences.** Lines in a queue are separated by a gap (0.32 s by default; 0.26 s between podcast
  speakers). The next line is fetched while the current one plays.
* **Ambient bed.** A soft pad alternates between D add9 and B minor 9. It ducks under the voice (0.05 → 0.018) and comes
  back between lines. Chapter changes and endings play a short **swell**. You can switch the bed off.
* **Scenes.** A story, a tour or the podcast takes the voice as a *scene* (`beginScene` / `endScene`). While a scene is
  active, single live-feature lines stay quiet, so two voices never talk over each other.

## Stories wait for their line

A story step used to move on after a fixed time, so the voice was either cut off or followed by dead air. Now the
conductor and the player hand off to each other:

```
conductor                         player (frontend/src/kernel/story.ts)
─────────                         ────────────────────────────────────
step_start {say, hold: "ch.0"} ─▶ speak(say)
   …waits while held…              …audio plays; 1.1 s before the end, the `near` callback fires…
                              ◀── POST /control {action: "release", value: "ch.0"}
next step                         (the next line is already loading, so the speech is continuous)
```

* Narrated runs are started with `POST /api/story/runs {…, "narrated": true}`. Unnarrated runs never hold.
* Holds are `"intro"` for the story intro, `"<chapter>.<step>"` for a step and `"<chapter>.<step>.decide"` for a
  decision.
* A release with the wrong token is ignored, so a late release from an earlier step cannot skip the current one.
* **Nothing waits forever.** A hold is capped at `HOLD_MAX_S = 40` s, and *Next* clears it at once.
* While a decision is held, the autoplay countdown is paused. The viewer hears the question before the clock starts.
* When a live step takes longer than 4.5 s (a cold `/api/viz/frontier`, for example), the player says one of the
  `story.wait.*` lines ("Still working…") so the viewer knows nothing is stuck.
* The conductor pre-renders the next few lines in the background (`tts.prewarm`), so even dynamic lines are usually
  ready before they are needed.

## Writing narration in a story

Every story YAML can have these optional fields. If one is missing, the caption or prompt is spoken instead.

```yaml
intro: "Agent Bake-off. Four agents, one budget. Let's find out who we should hire."
chapters:
  - id: arena
    steps:
      - app: arena
        caption: "Arena: {solved}/{total} solved by the best agent"      # on screen
        say: "In the Arena, the best agent solved {solved} of {total}."  # spoken
        decision:
          prompt: "Hire {best}?"
          say: "Do we hire {best}, or keep a human on this work?"
endings:
  - {id: hired, title: Hired, summary: "…", say: "Hired. The cheapest agent that still meets the bar."}
```

Rules that keep it feeling live:
- Keep a live-feature line to **32 words or fewer**. A test enforces this for `lines.json`.
- Say what the number *means*, not only what it is.
- Use `{placeholders}` from earlier steps freely. The build fills them from the story's recording. A live run with
  different values renders the new line on demand.

## Live-feature lines

`frontend/src/voice/lines.json` holds about 55 short lines keyed by event, for example `trust.REJECT`,
`slopsquat.risky`, `vault.leak` and `passport.tampered`. An app calls `narrate("trust.REJECT")` from
`src/voice/lines.ts` when the event happens. `narrate` stays quiet in these cases:
- narration is off;
- **Live features** is switched off in the Control Center;
- a scene is active.

Apps with live lines: Trust Court, Swarm Arena, Injection Gauntlet, Slopsquat Shield, Skill Passport, Private Vault,
Harbor Factory, Production Shadow, Context Lab, Regression Vaccines, Campus League, Mentor, Risk & Test Gaps, Task
Families, Arena, Factory, Eval Lab, Mission Library, Task Explorer, Feature Lab, Workflows and JARVIS.

## Controls

| Where | What |
|---|---|
| Control Center → **Narration** | Master on/off (saved in `localStorage` as `tf-narr`) |
| Control Center → **Live features** | Short lines when a feature finishes (`tf-narr-live`) |
| Control Center → **Ambient bed** | The pad under the voice (`tf-narr-bed`) |
| Control Center → **Voice volume** | `tf-narr-vol` |
| Voice chip (Story Player, Podcast, Theatre) | Level meter; click to mute |
| `M` in the Story Player | Mute or unmute |
| Pause / Resume / Next in the Story Player | Also pause, resume or skip the voice |

## Rebuilding the audio

After you change a story's `say`, `intro` or captions, or `lines.json`:

```bash
cd backend
.venv/bin/python -m app.voice.build --dry     # list what would be rendered
.venv/bin/python -m app.voice.build           # render new lines, drop unused ones, rewrite manifest.json
```

The build renders 4 lines at a time, with 3 retries each. It keeps lines that are already rendered and deletes MP3s
that nothing references. `--force` re-renders everything. It needs network access and an open Vault.

> **Caution.** Live story runs, including the live runs in `pytest`, rewrite `backend/app/story/recordings/*.json`.
> The build fills placeholders from those recordings. Restore them with
> `git checkout -- backend/app/story/recordings` before you build and before you commit.
> Otherwise the manifest will not match the committed recordings.

`tests/test_voice.py::test_every_fixed_line_is_rendered_and_committed` fails if any fixed line has no audio, and tells
you to run the build.

## API (`/api/voice`)

| Route | What it does |
|---|---|
| `GET /line?text=&voice=narrator\|host` | `{key, url, d, w, source}`. `source` is one of `static`, `cache` or `rendered`. Returns 503 if the line can't be rendered. |
| `POST /prefetch {texts, voice}` | Renders up to 12 lines in the background. |
| `GET /cache/{key}.mp3` | Serves a cached dynamic line. |
| `GET /status` | `{voices, static_lines, renderer}`. `renderer` says whether edge-tts is installed. |

## Files

| File | Role |
|---|---|
| `backend/app/voice/tts.py` | Keys, spoken-text rules, render, static/cache lookup, prewarm |
| `backend/app/voice/build.py` | Collects every fixed line and renders it to `frontend/public/voice/` |
| `backend/app/voice/api.py` | `/api/voice` routes |
| `backend/app/story/conductor.py` | `say`/`intro` fields, holds, `release`, `HOLD_MAX_S` |
| `frontend/src/voice/narrator.ts` | Store, resolve, audio graph, bed, queue, scenes |
| `frontend/src/voice/VoiceUI.tsx` · `voice.css` | `Karaoke` captions and `VoiceChip` |
| `frontend/src/voice/lines.json` · `lines.ts` | Live-feature lines and `narrate()` |
| `frontend/src/kernel/story.ts` | Story client: speaks the lines, releases holds, plays the wait lines |

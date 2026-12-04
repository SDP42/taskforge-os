# Story Mode

A story passes one piece of work from app to app across TaskForge OS. Each step makes a real backend call, the next
app picks up its output, a human stamps the decisions, and a **Contribution Ledger** records what every app added.

## Play one
* Rail → **▶ Story**, Home → **Play a story**, Anvil → **Play a story** (opens the Stories app), ⌘K → type `▶`.
* Deep link: `/os?story=ai-pr-gate` (add `&mode=replay` for the recorded run).
* Player controls: Pause / Resume (⇧Space), Next (⇧→), speed 0.5× / 1× / 2×, **Take over** (pause and explore the OS
  yourself — the story keeps its place), **Rejoin**, Stop, and **M** to mute the narrator. The ending shows an Impact
  Summary and a PDF report.
* Every story is **narrated** (Microsoft en-IN Prabhat). The caption lights up word by word as it is spoken, and the
  run waits for each line, so there is no dead air and no cut-off voice. Details:
  [docs/21](21-narration-and-voice.md).

## Library
| Story | What happens | Apps |
|---|---|---|
| Diwali Wholesale Rush | Holiday calendar → JARVIS demand shock → festive mission → risk map → pricing vaccines → human stamp | signals, jarvis, library, missions, command, risk, vaccines, home, bus |
| Forging Track 1 | The real submission: repo → 6 Harbor tasks → hidden tests → Merkle proof → evidence health → IRT | harbor, explorer, ledwall, proof, monitor, families, evallab, arena |
| AI PR Gate | An AI pull request → Trust Court verdict → Slopsquat scan → vaccines → merge decision | trust, slopsquat, vaccines |
| Agent Bake-off | Arena runs → IRT ability → frontier → cost router → Agent HR → hire | arena, evallab, frontier, router, agenthr |
| Incident to Immunity | Replayed incident → autopsy → blast radius → antibodies → immunity check → podcast | multiverse, autopsy, risk, vaccines, podcast |
| The Grand Tour | Every registered app once, with one live number from each | all (generated) |
| Director (`director-hero`) | The 3-minute tour that Director Mode plays in replay (G, or `/os?director=hero`) | the hero apps |

## Live and replay
* **live** — every `call` is dispatched in-process into the FastAPI app (no sockets; the Vault egress guard applies).
* **replay** — values come from `backend/app/story/recordings/<id>.json`, written by the last fully successful live run.
  It holds only the extracted values and a summary per step. A sealed Vault switches live to replay automatically.
* A live step that fails falls back to its recording and is marked *replayed*; with no recording it is *cracked*.

## Writing a story (`backend/app/story/stories/*.yaml`)
```yaml
id: my-story
title: My story
logline: One sentence.
intro: "Spoken before the first chapter."       # optional; default: title + logline
chapters:
  - id: one
    title: First chapter
    space: guard
    steps:
      - app: trust                         # registry id — the player opens this window
        caption: "Shown while the step runs; {placeholders} from earlier steps"
        say: "What the narrator says (optional; default: the caption)"
        call: {method: GET, path: /api/trust/samples}
        extract: {pr_title: 0.title}       # path language: a.b.0.c · #len · [key=value] · max(f) min(f) sum(f) count(k=v)
        contribution: {label: PR received, value: "{pr_title}"}
        baton_out: {to: slopsquat, kind: pr}
      - app: home
        caption: A human decides.
        decision:
          prompt: "Merge {pr_title}?"
          say: "Do we merge {pr_title}?"        # optional
          options: [{label: Block}, {label: Merge, goto: merged}]   # goto a chapter id or an ending id
          autoplay_choice: Block
endings:
  - {id: blocked, title: Blocked, summary: "…", say: "Blocked. Nothing unsafe reached main."}
  - {id: merged, title: Merged, summary: "…"}
```
After changing any `say`, `intro`, caption or prompt, render the audio with `python -m app.voice.build`
(restore `app/story/recordings` first; see [docs/21](21-narration-and-voice.md#rebuilding-the-audio)).

Rules: no destructive or minutes-long calls (`/factory/generate`, a full `/evaluate`). The Grand Tour is generated with
`python -m app.story.gen_grand_tour`, and `tests/test_story.py` plus the frontend coverage test fail if it misses an app.

## API (`/api/story`)
`GET /library` · `GET /library/{id}` · `POST /runs {story_id, mode, speed, narrated}` · `GET /runs/{id}` · `GET /runs/{id}/events?since=` ·
`GET /runs/{id}/stream` (SSE) · `POST /runs/{id}/control {action: pause|resume|next|speed|choose|takeover|rejoin|stop|release, value}` ·
`GET /runs/{id}/ledger` · `GET /runs/{id}/report.pdf`. Events: `story_start`, `chapter_start`, `step_start`, `step_result`,
`decision_required`, `step_error`, `control`, `ending`.
`story_start`, `step_start`, `decision_required` and `ending` carry `say` (the line to speak).
In a narrated run, the first three also carry `hold`, a token. The run waits until `release` arrives with that token, for at most
`HOLD_MAX_S` = 40 s. Evidence Bus: `story.step`, `story.decision`, `story.ending`.

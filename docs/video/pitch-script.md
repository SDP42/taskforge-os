# TaskForge: 4:50 pitch and walkthrough video script

This is the shot-by-shot plan for the judges' video. It replaces the 18-minute tour (`docs/TaskForge-OS-Demo.mp4`) as the
main video. Keep the long tour as a second, optional link for judges who want every app in detail.

**Length:** 4:50. The narration is 550 words. At a calm 125 to 135 words a minute it takes about 4:05 to 4:25, which leaves room for the pauses, the logo hold and the terminal clip.
Never speed up the audio to fit.

**Shape:** Hook → Problem → Our approach → Live Track 1 → Three unique features → The OS around it → Architecture →
Proof and close.

**Rules we follow:**
- **The real product is on screen within 10 seconds,** and the live app takes at least 60% of the runtime. Slides
  frame the demo; they never replace it.
- **Every number on screen comes from `submission/evidence/`.** Check them against the evidence the day you record.
- **Each animation technique gets one starring moment** in the whole film. The animation styles are a cartoon, a
  factory diagram, a radar sweep and a camera fly-through. Each appears once.
- **Slower is better.** Hold every finished frame 0.5 seconds. Hold the logo 1 second.
- **Captions are always on and burned in.** See section 4.

Legend for the *Kind* column:
- **LIVE**: a screen recording of the real app, with real clicks.
- **ANIM**: a motion graphic.
- **TOON**: a cartoon explainer.
- **TERM**: a real terminal.

---

## 1. The script

### Act 1: Hook (0:00 to 0:12)

| # | Time | Kind | Picture and motion | Narration | Caption (burned in) |
|---|---|---|---|---|---|
| 1 | 0:00 to 0:06 | LIVE + ANIM | Cold open on the real Code Blue app. A model's patch scores **all hidden tests green**. A beat later, one red light flashes: `test_light_imports`. Hard cut to black, then a single "thud" SFX. | "An AI model wrote this feature. Every hidden test passed. And it still broke the library." | `Every hidden test passed. It still broke click.` |
| 2 | 0:06 to 0:12 | ANIM | The TaskForge wordmark builds from small task cards that fly in and lock together. Hold 1 second. The subtitle types on. | "We built the factory that catches that. This is TaskForge." | `TaskForge · Innodata AI Hackathon 2026 · Track 1` |

### Act 2: The problem (0:12 to 0:42), cartoon

| # | Time | Kind | Picture and motion | Narration | Caption |
|---|---|---|---|---|---|
| 3 | 0:12 to 0:20 | TOON | Meet **Priya**, who runs model evaluation at an AI lab. She has a flat vector style with a coffee mug. On her screen is a leaderboard: "Model X: 92%". A thought bubble says "…but can it really code?" | "Meet Priya. She has to decide which AI model can really write code. The leaderboards say ninety-two percent." | `Priya runs model evaluation.` |
| 4 | 0:20 to 0:34 | TOON | Three quick gags, about 4 seconds each, one at a time. **(a)** A robot reads an answer sheet titled "BENCHMARK", labelled *memorised*. **(b)** A test with a smiley face stamps PASS on an obviously broken box, labelled *tests that never fail*. **(c)** Two dice roll different numbers, labelled *not repeatable*. Each gag ends with a red ✗. | "But public benchmarks leak into training data. Many generated tests pass on broken code. And run the same generator twice, you get different tasks." | `Memorised · Tests that never fail · Not repeatable` |
| 5 | 0:34 to 0:42 | ANIM | The hackathon brief appears as a paper card. Three lines highlight in turn: *generate tasks from a real codebase*, *reference solution + tests*, *proof they are diverse, reliable, repeatable*. | "The brief asked for exactly this: real tasks from a real codebase, with a reference solution, tests, and proof." | `The brief: generate · validate · prove` |

### Act 3: Our approach (0:42 to 1:10), factory motion graphic

| # | Time | Kind | Picture and motion | Narration | Caption |
|---|---|---|---|---|---|
| 6 | 0:42 to 0:52 | ANIM | A conveyor belt. The **pallets/click 8.5.1** logo goes in on the left. Stations light up as a card passes: *Blueprint → Reference patch → Hidden tests → 5 gates → Harbor 0.25 package*. | "We picked pallets click and built a pipeline. Each blueprint writes a real feature, its reference patch, hidden tests, and a Harbor task." | `pallets/click 8.5.1 → Harbor 0.25 tasks` |
| 7 | 0:52 to 1:10 | ANIM | The **five gates**. This is the starring moment for the "gate" animation. A task card passes through five arches. Each arch shows its check and slams to green: ① tests **fail** on the base code; ② tests **pass** with the reference; ③ **2,434** existing tests still pass; ④ **109/109** planted bugs caught; ⑤ same batch hash on two runs, `b8630939`. A card with a weak test bounces off gate ④ and turns red. | "Nothing ships unless it survives five gates. Tests must fail before the change and pass after. All two thousand four hundred existing tests must still pass. We plant bugs in every reference, and the tests must catch all one hundred and nine. And two clean runs must give the same hash." | `fail → pass → no regressions → 109/109 bugs caught → same hash` |

### Act 4: Live Track 1 (1:10 to 2:10), real product

Record this act with **Story Mode** playing the story *Forging Track 1* (`/os?open=stories`, then pick `click-forge`, mode
Live). Story Mode moves from app to app by itself, and the cursor and clicks are real. Use a 1.15x camera zoom on the
part that is talking.

| # | Time | Kind | Picture and motion | Narration | Caption |
|---|---|---|---|---|---|
| 8 | 1:10 to 1:20 | LIVE | The OS desktop boots, then we zoom into the **Forge** space. Click **Harbor Factory**. The validation matrix fills in. | "Here is the real product. Track 1 lives in the Forge space. Eleven tasks in ten different areas of click." | `11 tasks · 10 families · Harbor 22/22` |
| 9 | 1:20 to 1:32 | LIVE | **Task Explorer**: open `click-option-conflicts-env`. Scroll the instruction (it reads like a real ticket), then flip to the hidden tests and the reference patch. | "Every task reads like a real ticket. Behind it are hidden tests and a reference patch the agent never sees." | `Instruction · hidden tests · reference patch` |
| 10 | 1:32 to 1:42 | LIVE | **Test LED Wall**: hidden tests light **red** on the base code, then **green** when the reference applies. Add a soft tick SFX as each light turns. | "Red on the base code. Green with the reference. That is gate one and two, live." | `Red on base → green with reference` |
| 11 | 1:42 to 1:52 | LIVE | **Repeatability Proof**: two runs side by side, and the hashes match. Click *tamper*: one byte changes and the hash turns red. | "Two clean runs, the same hash. Change one byte and it breaks." | `Batch b8630939… · identical on 2 runs + a fresh clone` |
| 12 | 1:52 to 2:02 | LIVE | **Diversity Galaxy**: the camera orbits the task stars. Then show **22/22 variants valid**, each variant a sibling star. | "Variation is measured too. Every task has variants, and a sweep proves each one is really different." | `22/22 variants valid` |
| 13 | 2:02 to 2:10 | TERM | A quick real terminal clip: `./judge.sh run`, sped up 4x **with no voice over it**. It ends on the line *nop 0.0 · oracle 1.0*. Small corner label: "real terminal, 4x". | "And a judge can rerun all of it with one command." | `./judge.sh run → nop 0.0 · oracle 1.0` |

### Act 5: Three things nobody else has (2:10 to 3:15)

Each feature follows the same rhythm: **a 5-second cartoon of the idea, then the live app proving it**.

| # | Time | Kind | Picture and motion | Narration | Caption |
|---|---|---|---|---|---|
| 14 | 2:10 to 2:24 | TOON → ANIM | **Are the tasks hard?** A cartoon robot sweats over a task card. Then a bar chart grows: **Nemotron 3.5 Super 5/11 · Nemotron 3 Ultra 4/11 · local 1.5B 0/11**. Then the twist: **5 answers passed every hidden test but broke click**. Those five bars crack. | "Are they hard? We asked free frontier models for one-shot answers. The best solved five of eleven. And five answers passed every feature test, but broke a rule of click. Our verifier caught all five." | `Best one-shot: 5/11 solved · 5 "perfect" answers caught breaking click` |
| 15 | 2:24 to 2:44 | TOON → LIVE | **Code Blue.** Cartoon: a crashed robot car, then an ambulance arrives with a siren. Cut to the live **Code Blue** app. Click the red **real · nemotron** incident. The route map plays: *SOS → triage, one hunk at a time → culprit: `import difflib` → salvage → handover brief*. | "When an agent crashes into an existing test, the attempt scores zero. Code Blue finds the exact hunk that caused it. Here, a real model's import of difflib. It saves the rest and briefs a backup agent. Eighteen of twenty-one crashes rescued." | `Code Blue · 18/21 rescued · culprit found hunk by hunk` |
| 16 | 2:44 to 3:00 | TOON → LIVE | **Novelty Radar.** Cartoon: click's upstream repo moves like a ship on a radar screen. Cut to the live **Novelty Radar**: the sweep passes over 11 green blips. Click *storm drill*: one task goes red, is quarantined, and a stand-in takes its place. | "Upstream keeps moving. If click ships one of our features, that task is no longer new. The radar rechecks every task against newer code, and the drills prove it catches it. Eleven of eleven." | `Novelty Radar · 11/11 clear · drills 11/11` |
| 17 | 3:00 to 3:15 | TOON → LIVE | **Relay Tasks.** Cartoon: a runner trips and hands over a glowing baton. Cut to the live **Relay** app: the running track, leg 1 → leg 2. | "And a failed attempt is not wasted. Relay turns it into a new task: keep what works, finish the rest. Ten of ten relay tasks validated." | `Relay · 10/10 leg-2 tasks validated` |

### Act 6: The operating system around it (3:15 to 3:50)

| # | Time | Kind | Picture and motion | Narration | Caption |
|---|---|---|---|---|---|
| 18 | 3:15 to 3:35 | LIVE (montage) | **The Grand Tour, fast.** Record the `grand-tour` story, then cut it to a rhythm of about 2.5 seconds per space: Home → Forge → Evaluate → Guard → Operate → World → Grow → Business. Each cut uses a whip-pan. Each space label slams in once, and app names tick past along the bottom. | "Around the factory we built TaskForge OS. Sixty-one apps in eight spaces, to evaluate agents, guard AI-written code, run a company, and train people. Every number you see comes from a real call." | `61 apps · 8 spaces · every number from a real endpoint` |
| 19 | 3:35 to 3:50 | LIVE | **Story Mode** itself: a story card plays, and a **decision card** pops up. Click *Approve*. The Contribution Ledger ticks up. Then a fast cut to the **Private Vault** switch: it seals and the network goes dark. | "Story Mode turns it into a story you can click through, with real human decisions. And the Vault seals the machine: local models only, nothing leaves." | `Story Mode · human decisions · Private Vault (local-first)` |

### Act 7: Architecture and stack (3:50 to 4:20)

| # | Time | Kind | Picture and motion | Narration | Caption |
|---|---|---|---|---|---|
| 20 | 3:50 to 4:20 | ANIM | **One architecture diagram that draws itself**, left to right, about 6 seconds a layer. **(1)** `taskfactory` (Python) → git worktrees of click → pytest → mutation testing → Harbor packages. **(2)** Docker / Harbor 0.25 verifier, and the `judge.sh` image. **(3)** FastAPI backend, story conductor, egress guard / Vault, Ollama (local models), OpenRouter (free models, key from env). **(4)** React + Vite + TypeScript, Three.js / react-three-fiber, GSAP + Framer Motion, Zustand, React Query. **(5)** Evidence files → every UI number. A pulse of light runs along the arrows once at the end. | "Under the hood: a Python factory drives git, pytest and mutation testing, and packages Harbor tasks that run in Docker. A FastAPI backend serves the evidence, with an egress guard and local models through Ollama. The front end is React, Vite and Three.js. And every number in the UI is read from the evidence files." | `Python · Harbor 0.25 · Docker · FastAPI · Ollama · React · Vite · Three.js` |

### Act 8: Proof and close (4:20 to 4:50)

| # | Time | Kind | Picture and motion | Narration | Caption |
|---|---|---|---|---|---|
| 21 | 4:20 to 4:38 | ANIM | **Evidence wall.** Six tiles count up, one after another, with a small tick SFX: **11 tasks / 10 families · Harbor 22/22 · 109/109 bugs caught · 22/22 variants · 13/13 gates · same hash ×2**. | "Eleven tasks. Twenty-two of twenty-two pass in Harbor. One hundred and nine of one hundred and nine planted bugs caught. Same hash every time." | (tiles are the caption) |
| 22 | 4:38 to 4:50 | TOON + ANIM | Priya again, now smiling. Her leaderboard is replaced by a TaskForge report card. Then the end card: wordmark, `github.com/SDP42/taskforge-os`, `./judge.sh run`. Hold 2 seconds. | "Now Priya knows which model can really code. TaskForge: tasks you can trust, and proof you can rerun." | `github.com/SDP42/taskforge-os · ./judge.sh run` |

**Total: 4:50.**

---

## 2. Narration as one block (for reading aloud and timing)

Read this aloud with a stopwatch before you record any picture. If it runs over 4:40, cut from Act 6 first, never from
Act 4.

> An AI model wrote this feature. Every hidden test passed. And it still broke the library. We built the factory that
> catches that. This is TaskForge.
>
> Meet Priya. She has to decide which AI model can really write code. The leaderboards say ninety-two percent. But
> public benchmarks leak into training data. Many generated tests pass on broken code. And run the same generator twice,
> you get different tasks. The brief asked for exactly this: real tasks from a real codebase, with a reference solution,
> tests, and proof.
>
> We picked pallets click and built a pipeline. Each blueprint writes a real feature, its reference patch, hidden tests,
> and a Harbor task. Nothing ships unless it survives five gates. Tests must fail before the change and pass after. All
> two thousand four hundred existing tests must still pass. We plant bugs in every reference, and the tests must catch
> all one hundred and nine. And two clean runs must give the same hash.
>
> Here is the real product. Track 1 lives in the Forge space. Eleven tasks in ten different areas of click. Every task
> reads like a real ticket. Behind it are hidden tests and a reference patch the agent never sees. Red on the base code.
> Green with the reference. That is gate one and two, live. Two clean runs, the same hash. Change one byte and it
> breaks. Variation is measured too. Every task has variants, and a sweep proves each one is really different. And a
> judge can rerun all of it with one command.
>
> Are they hard? We asked free frontier models for one-shot answers. The best solved five of eleven. And five answers
> passed every feature test, but broke a rule of click. Our verifier caught all five. When an agent crashes into an
> existing test, the attempt scores zero. Code Blue finds the exact hunk that caused it. Here, a real model's import of
> difflib. It saves the rest and briefs a backup agent. Eighteen of twenty-one crashes rescued. Upstream keeps moving.
> If click ships one of our features, that task is no longer new. The radar rechecks every task against newer code, and
> the drills prove it catches it. Eleven of eleven. And a failed attempt is not wasted. Relay turns it into a new task:
> keep what works, finish the rest. Ten of ten relay tasks validated.
>
> Around the factory we built TaskForge OS. Sixty-one apps in eight spaces, to evaluate agents, guard AI-written code,
> run a company, and train people. Every number you see comes from a real call. Story Mode turns it into a story you
> can click through, with real human decisions. And the Vault seals the machine: local models only, nothing leaves.
>
> Under the hood: a Python factory drives git, pytest and mutation testing, and packages Harbor tasks that run in
> Docker. A FastAPI backend serves the evidence, with an egress guard and local models through Ollama. The front end is
> React, Vite and Three.js. And every number in the UI is read from the evidence files.
>
> Eleven tasks. Twenty-two of twenty-two pass in Harbor. One hundred and nine of one hundred and nine planted bugs
> caught. Same hash every time. Now Priya knows which model can really code. TaskForge: tasks you can trust, and proof
> you can rerun.

---

## 3. How the brief maps to the video

Judges score against the rubric, so every criterion has a shot that answers it:

| Rubric line | Where the video answers it |
|---|---|
| Working Implementation (25) | Act 4 is all live, and shot 13 shows the real `judge.sh` run. |
| Accuracy & Validation (25) | Shot 7 (five gates), shot 10 (red → green), shot 11 (hash), shot 14 (5 "perfect" answers caught). |
| Meaningful Variation (20) | Shot 8 (10 families), shot 12 (galaxy + 22/22 variants). |
| Originality & Engineering (15) | Act 5 (Code Blue, Radar, Relay) and Act 7 (architecture). |
| Practical Impact & Clarity (15) | Acts 2 and 8 (Priya's problem solved), shot 14 (difficulty with real models), captions throughout. |

---

## 4. Production guide (free tools only)

**Live footage (Acts 4 to 6):**
- Use the recorder we already have, `docs/video/record.mjs`. Playwright drives the real app at 1600×900, with a visible
  cursor and real clicks. Add new scenes to `scenes.mjs` for shots 8 to 19.
- Alternative: record by hand with **OBS Studio** (free, GPL) at 1920×1080, 30 fps.
- Before you record:
  - Start the backend and frontend.
  - Turn on reduced visual noise in the app.
  - Close other heavy jobs. The laptop handles one at a time.

**Motion graphics and cartoons (Acts 1 to 3, 5, 7, 8):**
- **Motion Canvas** (MIT licence) is free for any use. Build the factory belt, the five gates, the chart, the
  architecture diagram and the evidence wall as code.
- **Remotion** is also an option. It is free only for individuals and companies of up to 3 people, so check the
  licence first. This is the tool `video-shotcraft` uses, and its ideas fit either tool:
  - Make a 2–3 frame styleframe before any animation.
  - Give each technique one starring moment.
  - Glints at most once per hero element.
  - Entrances accelerate and are not uniform.
- **Cartoons:** draw Priya, the robot, the ambulance and the relay runner as flat SVG characters in **Inkscape** (free).
  Use 3 poses each and animate them in Motion Canvas. Keep one style: thick outlines and the app's copper/steel palette.
- Professional easing: about 21 frames, cubic-bezier(0, 0, 0.2, 1), no bounce. Use bounce only on the evidence tiles.

**Transitions (use only these):**
- **Hard cut:** the default between shots.
- **Match zoom:** from an animation into the live app at the same spot. Use it for the cartoon → live cut in each Act 5
  feature.
- **Whip-pan:** only in the shot 18 montage.
- **Fade to black:** only after shot 1.

**Voice:**
- Best: one of you reads it in your own voice. Judges notice generic AI-sounding narration.
- Backup: the project's neural voice (`edge-tts`, en-IN) or the macOS voice Tara. Both are free.
- Record in a quiet room and normalise to −16 LUFS. Background music: royalty-free from the YouTube Audio Library, kept
  at −30 LUFS under the voice.

**Captions:**
- Burn in two layers:
  - **Narration captions** at the bottom: at least 56 px tall at 1080p, at most 2 lines and 42 characters per line,
    white on a 60% black bar.
  - **Key-number captions** (the table column above): larger, placed near the thing they describe.
- Also upload an `.srt` file so the platform has closed captions. Generate it from the narration block, then fix the
  timings after the picture is locked.

**Assembly:**
- Cut in **DaVinci Resolve** (free version) or **Shotcut** (GPL).
- Export H.264, 1920×1080, 30 fps.
- Check the final length is under 5:00 with `ffprobe`.

**Before you upload:**
1. Check every number against `submission/evidence/`. The test `taskfactory/tests/test_doc_numbers.py` guards the docs,
   but not the video.
2. Do the scrub test: the live app must appear by 0:10. Here it appears at 0:00.
3. Watch it once with the sound off. The captions alone must tell the story.
4. Make the video link public or unlisted and open it in a logged-out private window.
5. Don't show API keys, `.env` files or terminal history in any frame.

---

## 5. What we left out on purpose

Five minutes cannot show all 61 apps in detail. So:
- The video shows the three most original features in depth and covers the rest in a 20-second montage.
- The 18-minute full tour (`docs/TaskForge-OS-Demo.mp4`) stays available for judges who want every app.
- The written catalogue (`docs/22-app-catalogue.md`) lists every app.

Mention both on the end card, or in the submission text.

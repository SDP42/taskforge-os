# 09 · Beyond the brief — unique features that solve more than one problem

The brief asks for a *coding-task factory*. Most teams will ship "LLM writes a task + tests". Our edge: the factory sits
inside a **living company twin**, so every artefact it produces also solves a second business problem.

## The core insight
A validated coding task is a **probe**. It measures an AI model, and it also measures the codebase, its tests, its specs, the
developers who touch it, and the money at risk if it breaks. One generator feeds many products:

```
                       ┌──► AI benchmark (the brief)
 real codebase ──► factory ──► test-suite strength (QA)
   + live twin         ├──► spec ambiguity (Product)
                       ├──► hiring & onboarding (HR/Eng)
                       ├──► revenue-at-risk map (Finance/Ops)
                       └──► self-healing incidents (SRE)
```

## Shortlist — scored (impact × uniqueness × feasibility, 1–5)

| # | Feature | Second problem solved | I | U | F | Status |
|---|---|---|---|---|---|---|
| 1 | **Test Gap Hunter**: surviving mutants become auto-written killing tests via differential fuzzing | Weak test suites in every company | 5 | 5 | 4 | ✅ built |
| 2 | **Code City 3D**: functions as buildings (height = complexity, colour = mutation score, beacons = tasks), districts = departments | Nobody can *see* code risk | 4 | 5 | 4 | ✅ built |
| 3 | **Revenue-at-risk weighting**: each task carries ₹/hour at risk from KPIs × live calendar (Black Friday makes `apply_discount` 2× riskier) | Benchmarks ignore business value | 5 | 5 | 5 | ✅ built |
| 4 | **Self-healing loop**: chaos-inject a real mutation into the twin, KPIs drop, JARVIS localises it via failing tests, the factory turns it into a task, a solver fixes it, the gate verifies it, KPIs recover | MTTR, incident response | 5 | 5 | 4 | ✅ built |
| 5 | **Task Darwinism**: genetic evolution of tasks, mutating the ones a model passes until it fails, mapping the *capability frontier* | Benchmark saturation | 5 | 5 | 3 | next (needs LLM key) |
| 6 | **Spec Ambiguity Radar**: N diverse solvers pass the visible tests but disagree on hidden inputs, which flags an ambiguous requirement | Bad tickets waste dev time | 4 | 5 | 3 | next |
| 7 | **Candidate-unique interviews**: the same factory, seeded per candidate, so leaks are useless; human vs AI on one leaderboard | Cheating in tech hiring | 4 | 4 | 4 | next |
| 8 | **Onboarding curriculum**: tasks ordered by difficulty along the call graph, giving new hires a "Duolingo for our codebase" | Slow onboarding | 4 | 4 | 4 | next |
| 9 | **Model DNA helix**: per-skill capability fingerprint of each AI model, rendered as a 3D double helix | Choosing which coding agent to buy | 3 | 5 | 4 | next |
| 10 | **Contamination canaries**: every task embeds a unique canary GUID plus a freshness clock, to detect training-data leaks later | Benchmark leakage | 4 | 4 | 5 | next |
| 11 | **Time-travel twin**: scrub a timeline to replay KPIs, missions and code at any moment ("why did revenue dip at 14:00?") | Post-mortems | 4 | 4 | 3 | later |
| 12 | **Blast-radius graph**: a mutation kill matrix shows which tests and KPIs each function protects | Change risk / code review | 4 | 4 | 4 | data from #1 |
| 13 | **Voice war-room**: talk to JARVIS in Hindi or English during an incident and it narrates each step | Accessibility | 3 | 4 | 3 | later |
| 14 | **Regulation watcher**: a GST/RBI change feeds a task to update the tax code, validated before the effective date | Compliance drift | 4 | 5 | 3 | later |

## Visual signatures (what judges remember)
* **Code City at night.** Each department is a neon district. Weak-test buildings flicker red. When a chaos mutation is injected
  a building catches fire, and after the self-healing fix the fire goes out. This is driven by real data.
* **Revenue river.** A particle stream from KPIs into functions whose thickness is ₹/hour at risk, swelling live on Black Friday.
* **Capability frontier.** A terrain mesh where height is task difficulty, the water level is model skill, and islands are tasks the model fails.
* **Mission theatre.** Agents' thoughts stream like a group chat while the code types itself in the editor.

## Why this is defensible
1. Everything is **execution-verified**, never vibes.
2. The **same artefact** serves QA, Product, HR, Finance and SRE, which makes it a platform rather than a demo.
3. The **live twin** gives business meaning (₹, KPIs, calendar) that pure benchmark tools lack.

## Built in this iteration
* **Mutation-score engine**: 732 mutants, 90% killed. Per-function test strength and the guarding tests (blast radius).
* **Test Gap Hunter**: 42 new auto-written tests, each verified to pass on real code and fail on the bug. 31 mutants flagged as likely-equivalent.
* **Revenue-at-risk**: ₹/hour impact and expected loss per function. Black Friday multiplies Sales by 2.3×.
* **Self-healing incident mission**: a defective release goes in, KPIs drop, the cause is localised by tests, the bug becomes a task, the fix is verified, a human approves, and the system recovers.
* **Mission library**: 104 scenarios (8 hand-crafted plus 96 data-driven) that auto-start on KPI patterns. Each produces a plain-language report as Markdown/PDF.
* **Code City 3D**, **voice JARVIS** (speech in and out), and an aurora theme.

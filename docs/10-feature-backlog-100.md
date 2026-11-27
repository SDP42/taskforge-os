# 10 · Feature backlog: 100 new features (50 backend, 50 frontend)

This backlog lists features that TaskForge OS **does not have yet**. It builds on the existing modules: `factory/lines/*`,
`validator.gate`, `sandbox.run_tests`, `mutscore`, `gaphunter`, `diversity`, `difficulty`, `solvers`, `intel/orchestra`,
`intel/hitl`, `intel/risk`, `intel/calendar`, `intel/signals`, `reports.py`, the `/stream` SSE route, and the OS apps
(Command Center, Code City, Arena, Factory, Monitor, Risk & Gaps, JARVIS, Signals).

The list draws on research into SWE-bench / SWE-bench Verified / SWE-bench Pro, SWE-smith, R2E-Gym, LiveCodeBench,
BigCodeBench, EvalPlus, Terminal-Bench, Python mutation-testing tools and Hypothesis, plus the open visualisation
ecosystem. Three rules shaped it:

1. **The challenge brief comes first.** Any feature that produces stronger evidence that tasks are *diverse, reliable and
   repeatable* ranks higher.
2. **One artefact should solve several problems.** Each feature lists the business functions it serves: QA, hiring,
   onboarding, finance, ops, compliance or SRE.
3. **Every dependency is free with a clear licence.** Wherever a licence is named it is OSI-approved or a free public API.
   We avoided GSAP (no-charge but proprietary licence), tldraw (custom licence), Cosmograph (CC-BY-NC) and the Semgrep
   registry rules (Semgrep Rules License).

Five items extend ideas in `09-unique-features-ideation.md` that were marked "next" and never built. They are tagged *(09)*.

Effort: **S** is under 1 day, **M** is 1–3 days, **L** is more than 3 days.

---

## Backend (B1–B50)

| ID | Feature name | Problem it solves | How it works | Libraries & licence | Effort |
|---|---|---|---|---|---|
| B1 | **Frontier Forge** *(09)* | Benchmark saturation: tasks get too easy for new models (QA, AI procurement) | A MAP-Elites evolutionary loop over `lines/mutation.py` operators and `lines/blueprints.py` parameters keeps mutating tasks a solver passes until it fails. Every child still has to pass `validator.gate`. The result is a per-skill "capability frontier" archive. | numpy (BSD-3), existing factory | L |
| B2 | **Ambiguity Radar** *(09)* | Underspecified requirements, the main SWE-bench Verified failure mode (Product, QA) | Several solvers (oracle variants, LLM at different temperatures, heuristic patchers from `solvers.py`) that all pass the visible tests get compared on Hypothesis-generated inputs. Where they disagree, the requirement sentence in `requirements.py` gets an ambiguity score. | Hypothesis (MPL-2.0) | M |
| B3 | **Canary & Freshness Ledger** *(09)* | Training-data contamination of benchmarks (AI eval, compliance) | Every task gets a canary GUID in its statement and code comments, plus a `released_at` date. Evaluations can be cut to tasks released after a model's cutoff, LiveCodeBench-style. `/metrics/contamination` compares pass rates on old and fresh tasks. | stdlib uuid | S |
| B4 | **Merkle Provenance Receipts** | Auditors and judges can't verify that a batch hasn't been altered (compliance, repeatability) | Each task's files, tests and gate result get hashed into a Merkle tree. The root is signed with Ed25519, and `/runs/{id}/receipt` returns an inclusion proof for any task. Two seeded runs must produce the same root. | PyNaCl (Apache-2.0), hashlib | S |
| B5 | **Overfit Hunter (EvalPlus mode)** | Patches that pass FAIL_TO_PASS but are still wrong, because the hidden tests are too weak (QA, hiring fairness) | After a solver passes, Hypothesis generates 50–100× more inputs. The candidate patch and the reference solution are compared differentially (EvalPlus approach) in `sandbox.run_tests`. Divergences mark the task's tests "weak" and feed new tests into `gaphunter`. | Hypothesis (MPL-2.0) | M |
| B6 | **Equivalent-Mutant Prover** | False "surviving mutant" alarms inflate test-gap counts (QA) | Each surviving mutant from `mutscore` is checked against the original with symbolic execution. A proven-equivalent mutant gets dropped from the mutation score, and a counterexample becomes a new killing test. | CrossHair (MIT), z3-solver (MIT) | M |
| B7 | **Higher-Order Mutant Line** | Single-hunk bugs are too easy and too uniform (diversity) | A new factory line combines 2–3 compatible mutants across functions or files into one multi-hunk bug, the way SWE-smith combines bugs. It keeps only combinations whose failing tests are a superset of every individual mutant's failing tests. | existing `lines/mutation.py` | M |
| B8 | **Git Archaeology Line** | Synthetic bugs differ from real ones (realism) | PyDriller walks commit history (the seed codebases, or any repo the user points at). Bug-fix commits become "revert the fix" tasks with real issue text (SWE-bench recipe), and churn and authorship metrics are recorded. | PyDriller (Apache-2.0) | M |
| B9 | **Issue Back-Translator** | Task statements are written from the diff, which leaks the answer (validity) | The diff becomes an issue in plain language (R2E-Gym back-translation). A solver that sees only the issue then tries the task. If it can't solve it but can solve it with the diff hint, the issue quality score goes down and the issue is rewritten. | existing LLM solver, optional local model (B40) | M |
| B10 | **Issue Persona Shuffler** | Models overfit to clean, well-written tickets (robustness, support) | The same bug is rendered as a customer email, a Slack message, a Sentry-style stack trace or a PM spec, using templates per department. Pass-rate variance across personas becomes a robustness metric. | Jinja2 (BSD-3) | S |
| B11 | **Flake Sentinel** | Flaky tests break repeatability claims (QA, SRE) | Each validated task runs K times with random test order and hash seeds. Any task whose FAIL_TO_PASS/PASS_TO_PASS result varies is quarantined, and every task gets a stored reliability score that the judges' report cites. | pytest-randomly (MIT), pytest-repeat (MPL-2.0) | S |
| B12 | **Hermetic Capsules** | "Works on my machine" task environments (repeatability) | Each task is exported as a capsule: code snapshot, `uv` lockfile hash, Python version, seed and test command. The capsule rebuilds byte-identically, and `cli verify-capsule` re-runs the gate. | uv (Apache-2.0/MIT) | M |
| B13 | **Benchmark Interop Exporter** | Tasks locked into one format can't reach other harnesses (adoption) | `/export?format=` emits SWE-bench JSONL (instance_id, patch, test_patch, FAIL_TO_PASS, PASS_TO_PASS), a Terminal-Bench/Harbor task folder, or an Inspect-style dataset. An importer pulls external tasks into `store.py`. | stdlib json | M |
| B14 | **Trajectory Recorder** | Pass/fail hides *how* an agent worked (AI eval, hiring) | A tool proxy around the sandbox logs every bash, edit and test call with timestamps. Scores cover step count, wasted edits, test runs before success and files touched outside the gold patch. | stdlib, existing `jobs.py` | M |
| B15 | **Business-Weighted Partial Credit** | Binary scoring treats a ₹10 bug the same as a ₹10 lakh bug (finance, hiring) | Each hidden test is weighted by how many mutants it kills (`mutscore` kill matrix) times the function's ₹/hour from `intel/risk`. This gives a continuous "business value recovered" score per attempt. | existing modules | S |
| B16 | **Skill Ontology Tagger** | No per-skill breakdown of what a model or candidate can do (hiring, procurement) | Each task is tagged with skills (boundary condition, money rounding, date/timezone, concurrency, parsing) using AST features plus nearest-prototype matching on bge-small embeddings in `diversity.py`. This is the data source for F2. | fastembed (Apache-2.0) | M |
| B17 | **IRT Difficulty Calibrator** | The heuristic difficulty model isn't psychometrically grounded (validity) | A 2-parameter-logistic Item Response Theory model is fit over solver × task results. It gives each task's true difficulty and discrimination, and flags non-discriminating tasks. It replaces `difficulty.calibrate` once there is enough data. | scipy (BSD-3), numpy (BSD-3) | M |
| B18 | **Adaptive Test Engine** | 84 tasks per candidate is too long (hiring, model eval cost) | Computerized adaptive testing picks the next task with maximum Fisher information at the current ability estimate (from B17). It stops when the standard error drops below a threshold, usually after 8–12 tasks. | scipy (BSD-3) | M |
| B19 | **Seeded Interview Packs** *(09)* | Leaked interview questions and cheating (hiring) | A per-candidate seed generates a unique but equal-difficulty pack (matched by IRT band). Each pack carries a hidden watermark (B3 canary), so a leaked solution identifies whose pack it came from. | existing factory seeds | S |
| B20 | **Submission Similarity Detector** | Copied or AI-pasted candidate solutions (hiring integrity) | Winnowing fingerprints (the MOSS algorithm) plus MinHash LSH run across all submissions to the same seed family, after AST normalisation so renamed variables still match. Suspicious pairs are flagged for human review only. | datasketch (MIT) | S |
| B21 | **Onboarding Path Planner** | New hires take weeks to learn a codebase (onboarding, HR) | It builds a call graph over each department codebase and orders tasks topologically from leaf utilities to orchestrators, by IRT difficulty. FSRS spaced-repetition scheduling brings back tasks the hire struggled with. | networkx (BSD-3), fsrs (MIT) | M |
| B22 | **Knowledge-Risk (Bus-Factor) Map** | Functions only one person understands (HR, SRE, continuity) | Git blame ownership (via B8) is joined with mutation strength and ₹/hour. Each function's "single point of knowledge" risk then gets onboarding tasks from B21 that spread the knowledge. | PyDriller (Apache-2.0) | S |
| B23 | **Regulation-to-Task Pipeline** *(09)* | Compliance drift when tax or regulatory rules change (legal, finance) | Rule changes come from free public feeds (Federal Register API, public domain; RBI/GST press-release RSS) or a manual form. They map to blueprint parameters (rates, thresholds) and create a validated task with an effective-date countdown in `calendar.py`. | feedparser (BSD-2), httpx (BSD-3) | M |
| B24 | **CVE-to-Task Line** | Vulnerable dependencies go unpatched (security, compliance) | `requirements.txt` for each seed codebase is queried against OSV.dev. A match generates a task to replace the vulnerable usage or apply a safe pattern, and an exploit-style test is generated to prove the fix. | OSV.dev API (free; Apache-2.0 code, CC-BY/CC0 data) | M |
| B25 | **SAST-to-Task Line** | Static-analysis findings pile up unfixed (security) | Bandit findings (SQL injection, weak hash, `eval`) in seed code are injected or retained as tasks. Validation needs both the Bandit finding gone *and* the behaviour tests passing. | Bandit (Apache-2.0) | S |
| B26 | **Chaos Calendar** | Incidents peak on high-traffic days nobody rehearsed for (SRE, ops) | Self-healing chaos missions are scheduled automatically before high-multiplier dates in `calendar.py` (Diwali sale, IPL final, quarter close) as "game days". The system records MTTR trends over time. | existing orchestra | S |
| B27 | **Causal Impact Engine** | A naive before/after comparison overstates a prescription's effect (finance, exec reporting) | A Bayesian structural time-series counterfactual is fit on pre-period KPIs with control series. The report gives the effect with a credible interval and a p-value, replacing the plain delta in `s_measure`. | statsmodels UnobservedComponents (BSD-3) | M |
| B28 | **KPI Causal Discovery** | JARVIS explanations are correlational (ops, analytics) | The PC/FCI algorithms run across the 29 synthetic KPIs to learn a causal DAG. JARVIS cites the graph paths when it explains anomalies, and F19 renders the graph. | causal-learn (MIT) | M |
| B29 | **Drift & Saturation Monitor** | Silent shifts in KPI streams and solver pass rates (SRE, AI eval) | River ADWIN/Page-Hinkley detectors run on every KPI stream and on rolling solver pass rates. A drift alert starts a mission or marks a task family as saturated, which feeds B1. | River (BSD-3) | S |
| B30 | **Agent Debate Court** | A single agent's prescription can be confidently wrong (governance) | Before a high-risk HITL item is queued, a "red team" agent argues against the prescription and a judge agent scores both with a rubric. The dissent and its confidence are attached to the `hitl.enqueue` payload and raise the risk score. | existing jarvis/orchestra | M |
| B31 | **Policy-as-Code Guardrails** | Approval rules live in code and can't be audited (compliance) | Declarative rules in YAML with CEL expressions (for example `effects.revenue < -50000 && customer_facing`) decide auto-approve, human approval or block. They are evaluated in `orchestra.s_approval`, and each rule hit is logged. | cel-python (Apache-2.0), PyYAML (MIT) | S |
| B32 | **Tamper-Evident Audit Chain** | The audit log can be edited silently (SOX / ISO 27001 evidence) | `hitl.audit` becomes an append-only hash chain where each entry stores the previous hash. `/audit/verify` recomputes the chain, and `/audit/export` produces a signed evidence pack. | hashlib, PyNaCl (Apache-2.0) | S |
| B33 | **SLO & Error-Budget Engine** | KPI alerts have no reliability contract (SRE) | SLOs are defined per KPI (checkout success ≥ 99.5%), with Google SRE-style multi-window burn-rate alerts. A fast burn starts the self-healing mission, and budget status goes out on `/stream`. | numpy (BSD-3) | S |
| B34 | **Blameless Postmortem Writer** | Postmortems are slow and inconsistent (SRE, management) | It turns a finished incident mission's steps, timestamps, KPI deltas and gate results into a postmortem with a timeline, 5-whys, contributing factors and action items as tasks. Output is Markdown/PDF via the existing `reports.py`. | existing reports | S |
| B35 | **What-If Monte Carlo** | Leaders can't see the spread of outcomes before approving (finance, strategy) | `synthetic.py` and the forecasts run 1,000 seeded futures with and without the prescription. The P10/P50/P90 ₹ outcomes and probability of loss are attached to every approval. | numpy (BSD-3) | M |
| B36 | **Capacity Optimizer** | Engineering time goes to low-value fixes (finance, eng management) | A knapsack/MIP allocates the team's weekly hours across open tasks and test gaps. It maximises revenue-at-risk reduction under headcount and skill constraints, using IRT difficulty as the effort estimate. | OR-Tools (Apache-2.0) | M |
| B37 | **Tech-Debt Ledger in ₹** | Tech debt isn't expressed in money, so it never gets budget (CFO, eng) | Each function's debt is scored from radon complexity, mutation survival, churn and ₹/hour. The ledger reports principal (estimated fix hours × rate) and monthly interest (expected loss), with an amortisation plan. | radon (MIT) | S |
| B38 | **Carbon-per-Solve Meter** | No ESG view of AI evaluation cost (ESG, finance) | It wraps `sandbox.run_tests` and solver calls in a CodeCarbon tracker. Results are stored as gCO₂e per validated task, per solver and per department, and shown in the benchmark report. | CodeCarbon (MIT) | S |
| B39 | **AI-vs-Human Fix Economics** | No ROI case for coding agents (procurement, finance) | It records token cost and wall time per solved task, compares them with human time from Arena/interview attempts × an hourly rate, and gives cost-per-fix and break-even per department. | existing solvers | S |
| B40 | **Local Model Hub** | The Arena needs paid API keys and the demo fails offline (cost, privacy) | An OpenAI-compatible adapter in `solvers.py` points at a local Ollama server. Small open coding models (for example Qwen2.5-Coder, Apache-2.0) then compete in the Arena with zero spend and no data leaving the machine. | Ollama (MIT), Qwen2.5-Coder (Apache-2.0) | S |
| B41 | **PII Guard + Synthetic Fixtures** | Exported tasks and logs can leak personal data (DPDP/GDPR compliance) | Presidio scans task statements, fixtures and mission logs before export and replaces findings with realistic Faker values (locale `en_IN`). Each scan produces a PII report. | Presidio (MIT), Faker (MIT) | S |
| B42 | **Invariant Miner** | Many functions have no spec, so tests can't be written (QA) | It observes executions under the existing tests and mines likely invariants: idempotence, monotonicity, round-trip and bounds, as in Daikon. It checks them with the Hypothesis ghostwriter and makes the confirmed ones into property-based tasks. | Hypothesis (MPL-2.0) | M |
| B43 | **Metamorphic Task Line** | There's no oracle for complex outputs such as forecasts and pricing (QA, data) | Per-department metamorphic relations (doubling every price doubles the total; permuting rows leaves the sum unchanged) produce tests without a reference output. The new line breaks a relation, and the solver has to restore it. | Hypothesis (MPL-2.0) | M |
| B44 | **Performance Regression Line** | Benchmarks test correctness only, not latency (SRE, cost) | Mutation operators inject algorithmic slowdowns (an O(n)→O(n²) loop, cache removal, N+1 queries). The validator requires both correctness and a pytest-benchmark time budget, measured relative to the reference to limit noise. | pytest-benchmark (BSD-2) | M |
| B45 | **Type-Contract Line** | Type-safety regressions get no evaluation (QA) | It removes or corrupts type hints and introduces type-level bugs (`Optional` misuse). The task passes only when mypy `--strict` is clean on the module and the behaviour tests pass. | mypy (MIT) | S |
| B46 | **Multi-File Refactor Line** | Tasks are single-function and too local (realism, diversity) | LibCST codemods move or rename a function across modules and leave the work half-done (stale imports, a broken call site). Validation checks the tests and an import-graph check with networkx. | LibCST (MIT), networkx (BSD-3) | M |
| B47 | **Bradley-Terry Leaderboard** | Raw pass@1 rankings ignore uncertainty (AI procurement) | Pairwise Bradley-Terry/Elo ratings are fit over shared tasks, with bootstrap 95% confidence intervals and a "statistically tied" grouping. `/arena/leaderboard` returns the ratings with whiskers. | numpy, scipy (BSD-3) | S |
| B48 | **Benchmark Health Report Card** | Judges need one piece of evidence for diversity, reliability and repeatability | A scheduled job builds a report covering diversity entropy and near-duplicates (`diversity.py`), flake rate (B11), Merkle root match (B4), contamination delta (B3), IRT spread (B17), saturation (B29) and the oracle/null baseline. Output is JSON, Markdown and PDF. | existing reports, WeasyPrint (BSD-3) | M |
| B49 | **Ask-the-Twin SQL** | Business users can't query the simulation (analytics, exec) | KPI series, missions, approvals and tasks are mirrored into DuckDB. JARVIS converts questions such as "which department lost the most ₹ during the IPL final?" into read-only SQL, shows the query, and answers. | DuckDB (MIT) | M |
| B50 | **ChatOps Bridge** | Approvals and alerts are stuck inside the app (ops, adoption) | Opt-in outbound webhooks (Slack, Teams or Discord incoming-webhook URLs the user provides) send missions and HITL items. An inbound signed endpoint lets approvers reply `approve <id>`, and every reply goes through B31 and B32. | httpx (BSD-3) | S |

---

## Frontend (F1–F50)

32 of the 50 frontend items are rated **high** visual appeal.

| ID | Feature name | Problem it solves | How it works | Visual appeal | Libraries & licence | Effort |
|---|---|---|---|---|---|---|
| F1 | **Capability Frontier Terrain** | Raw scores don't show where a model's ability ends (AI eval, procurement) | Tasks form a 3D terrain where height is IRT difficulty (B17) and x/y is the skill cluster (B16). A translucent water plane rises to each model's ability, so failed tasks stick out as islands. The model selector animates the tide. | high | three.js (MIT), @react-three/fiber (MIT), drei (MIT) | M |
| F2 | **Model DNA Helix** *(09)* | Comparing coding agents skill by skill (procurement) | A rotating double helix per model: each base pair is a skill from B16, and its length and glow show pass rate. Two helices side by side show which strands differ. | high | @react-three/fiber, @react-three/postprocessing Bloom (MIT) | M |
| F3 | **Kill-Matrix Heatmap** | You can't see which tests protect which code (QA, code review) | A tests × mutants heatmap from `mutscore`, with row and column clustering. Brushing a column highlights the mutant's diff, and dark columns are surviving mutants with a "send to Gap Hunter" action. | med | visx (MIT) | S |
| F4 | **Blast-Radius Shockwave** | Change risk is invisible during code review (eng, SRE) | Clicking a building in Code City sends shader rings across its dependants (call graph) and pulses the affected KPI tiles. The ring colour is the ₹/hour at risk. | high | three.js (MIT), custom GLSL | M |
| F5 | **Revenue River** | Finance can't see how code connects to money (finance, exec) | A particle stream runs from KPI sources into functions, and its thickness is the live ₹/hour at risk. It swells on festival days from `calendar.py` and changes colour when a mutant survives. | high | deck.gl TripsLayer/ArcLayer (MIT) or three.js points | M |
| F6 | **Time-Travel Scrubber** | Postmortems need to see what the system looked like at 14:00 (SRE, ops) | A global timeline at the bottom of the desktop replays the KPI, mission and approval event log (from `/stream`, persisted). Every open app re-renders at the scrubbed moment, with event markers. | high | visx brush (MIT), zustand (MIT) | L |
| F7 | **Mission Theatre** | Agent collaboration reads like a log file (demo, explainability) | A three-pane cinematic view: the agent group chat streams on the left, Monaco "types" the patch in the centre, and the test LED wall (F12) flips red to green on the right, all driven by mission step events. | high | monaco-editor (MIT), motion (MIT) | M |
| F8 | **Mission Composer** | Operators can't create new playbooks without code (ops) | A drag-and-drop canvas with department agents, detectors, approvals and measurements as nodes, wired into a DAG and saved as a new catalog spec that `orchestra._cat_steps` runs. Edges animate while the mission runs. | high | @xyflow/react (MIT), elkjs layout (EPL-2.0) | L |
| F9 | **Signals Globe** | External signals feel abstract (ops, marketing) | A night-side Earth shows GDELT events, FX moves and weather from Open-Meteo as glowing arcs to the company HQ. Arc height is impact on KPIs, and hovering shows the mission it triggered. | high | react-globe.gl / three-globe (MIT), Natural Earth (public domain) | M |
| F10 | **Festival Heat Calendar** | Teams forget which dates multiply risk (ops, sales, SRE) | A year-long calendar heatmap of the revenue multiplier and chaos game days (B26). Clicking a day jumps the Time-Travel Scrubber or schedules a drill. | med | @nivo/calendar (MIT) | S |
| F11 | **Bug Diff Theatre** | Reviewers can't quickly see what a mutant changed (QA, learning) | Side-by-side diff of starter versus solution with the mutated AST node highlighted. A slider morphs the code from buggy to fixed character by character. | med | diff2html (MIT), Shiki (MIT) | S |
| F12 | **Test LED Wall** | Fail-to-pass validation is a JSON field nobody looks at (judges, QA) | Each hidden test is an LED in a grid. During validation the wall lights red (starter), then a green wave sweeps across as the reference passes. Flaky tests from B11 flicker amber. | high | CSS/Canvas, motion (MIT) | S |
| F13 | **Repeatability Proof Visualizer** | "Same hash across runs" is hard to believe from a text line (judges, compliance) | Two seeded runs build Merkle trees (B4) leaf by leaf side by side, and the roots converge and lock with a seal animation. Tampering with one task turns the path to the root red. | high | d3-hierarchy (ISC), motion (MIT) | M |
| F14 | **Diversity Galaxy** | Diversity claims are only a single number (judges, QA) | Task embeddings (bge-small via `diversity.py`) are projected with UMAP on the backend into a 3D star field, coloured by department and sized by difficulty. Near-duplicates appear as binary stars and clusters as nebulae. | high | cosmos.gl (MIT) or three.js Points, umap-learn (BSD-3, backend) | M |
| F15 | **Item Curve Inspector** | Nobody can tell if a task discriminates between skill levels (psychometrics, hiring) | The IRT item characteristic curves from B17 are drawn per task. Low-discrimination tasks show flat curves and a "retire" button, with a test-information curve for the whole set. | med | visx (MIT) | S |
| F16 | **Interview Room** | Candidates need a fair, proctored coding environment (hiring) | A fullscreen IDE with Monaco plus xterm.js, running visible tests in-browser through Pyodide. It has a timer, a paste-burst detector that feeds B20, and B14 trajectory capture, and submits to the hidden gate. | med | monaco-editor (MIT), xterm.js (MIT), Pyodide (MPL-2.0) | L |
| F17 | **Onboarding Quest Map** | Onboarding feels like a wiki dump (HR, onboarding) | The B21 curriculum is drawn as a fantasy-style map: departments are regions, tasks are quest nodes along roads that follow the call graph, completed areas lose their fog, and boss tasks guard core modules. | high | PixiJS (MIT) | M |
| F18 | **Knowledge Constellation** | Bus-factor risk is invisible (HR, eng management) | A force graph of people and functions from B22. Single-owner functions burn as red giant stars, and well-shared code forms dense, calm clusters. | high | sigma.js + graphology (MIT) | M |
| F19 | **Causal Graph Explorer** | Stakeholders don't trust black-box anomaly explanations (ops, exec) | The KPI causal DAG from B28 is laid out hierarchically. Clicking "intervene" on a node animates the effect down its edges, with magnitudes from the counterfactual engine (B27). | high | Cytoscape.js (MIT) + cytoscape-dagre (MIT) | M |
| F20 | **Monte Carlo Fan** | Leaders see one forecast line and miss the risk (finance) | The 1,000 futures from B35 are drawn as a spaghetti cloud that condenses into P10–P90 bands, comparing "approve" and "reject" scenarios on the HITL card. | high | visx (MIT) | S |
| F21 | **Error-Budget Gauges** | SLO burn isn't visible until it's too late (SRE) | Radial gauges per SLO show the remaining budget and burn-rate needles from B33. A fast burn pulses the gauge and offers "start self-healing". | med | visx (MIT) | S |
| F22 | **Postmortem Storyboard** | Nobody reads postmortems (SRE, culture) | The B34 timeline becomes a comic-strip storyboard: each panel is a step with agent avatars, the KPI sparkline and the code snippet. It exports to PNG/PDF for the retro. | high | html-to-image (MIT), CSS grid | M |
| F23 | **Code City Weather** | Live external context isn't connected to code (demo, ops) | Real Open-Meteo weather and AQI drive Code City's sky: rain particles, fog density from AQI, sun angle from local time. A heatwave visibly stresses the Facilities district. | high | three.js (MIT), drei Sky/Cloud (MIT) | S |
| F24 | **Incident VFX Layer** | Chaos injection looks the same as normal operation (demo, SRE) | A building whose function holds a chaos mutant catches fire (GPU particles and smoke). Repair drones fly in when the fix task is solved and the fire fades out when the gate passes. | high | three.js, three.quarks particle system (MIT) | M |
| F25 | **Holo-JARVIS Core** | The voice assistant has no presence (demo, accessibility) | An audio-reactive orb: a raymarched shader driven by the WebAudio analyser, both from mic input and from TTS output. Its colour shifts with JARVIS's confidence and risk level. | high | three.js (MIT), Web Audio API (browser) | S |
| F26 | **Universal Command Palette** | Too many apps and routes to navigate (productivity) | ⌘K fuzzy search over apps, tasks, missions, functions and JARVIS commands, with recent actions and keyboard-first approvals. | low | cmdk (MIT) | S |
| F27 | **Demo Director** | A live demo goes wrong under pressure (judging, sales) | A scripted, deterministic camera and UI tour (landing → Command Center → incident → fix → report) with keyframed camera moves, captions and a seeded simulation. Arrow keys pause and resume it. | high | @theatre/core (Apache-2.0; studio is dev-only) | M |
| F28 | **Approval Swipe Deck** | HITL approvals are tedious tables (ops, management) | Each approval is a card with a risk "aura" (colour and glow), Monte Carlo mini-fan (F20) and debate summary (B30). Swipe or press to approve or reject, with an undo window and a policy hit (B31) shown. | high | motion drag gestures (MIT) | S |
| F29 | **Risk Radar Sweep** | Department risk is scattered across tabs (exec, SRE) | A phosphor-green radar scope sweeps continuously. Blips are open risks placed by department (angle) and urgency (radius), sized by ₹ at risk, and they fade between sweeps unless they're still active. | high | Canvas 2D / visx (MIT) | S |
| F30 | **Isometric Office Twin** | The company simulation is abstract (demo, onboarding) | A 2.5D isometric office where each department is a room. Agent sprites walk to each other when they collaborate on a mission step, and room lights reflect KPI health. | high | PixiJS (MIT) | L |
| F31 | **Arena Grand Prix** | Model comparison is a dull table (procurement, demo) | Models race as cars around a track made of tasks. Each solved task moves a car forward, a failure causes a pit stop with the failing test shown, and the replay works from stored results. | high | @react-three/fiber (MIT), @react-three/rapier (MIT) | M |
| F32 | **Leaderboard with Whiskers** | Rankings overstate differences between models (procurement) | Bradley-Terry ratings from B47 with 95% CI whiskers and "statistically tied" bands, plus Elo sparklines over benchmark versions. | med | visx (MIT) | S |
| F33 | **Ambiguity Highlighter** | Product managers can't see which spec lines are ambiguous (product) | Task requirement text is underlined in proportion to the B2 disagreement score. Hovering shows the conflicting solver outputs for one input and a "clarify" suggestion. | med | React, Floating UI (MIT) | S |
| F34 | **Trajectory Replay Player** | You can't watch how an agent approached a fix (AI eval, hiring) | A video-player-style scrubber over B14 steps. A file-tree heatmap lights files as they're read or edited, and the terminal and diff panes play back in sync. | high | xterm.js (MIT), monaco-editor (MIT) | M |
| F35 | **Sandbox Flame Graph** | Slow tests and perf-regression tasks are opaque (SRE, perf) | Profiles from B44 runs (py-spy speedscope JSON) render as an interactive flame graph inside the OS, with the reference profile beside it. | med | speedscope (MIT), py-spy (MIT, backend) | S |
| F36 | **Debt Mortgage Statement** | Tech debt has no CFO-readable view (finance) | B37 output drawn as a bank-statement page: principal, monthly interest and an amortisation chart with "pay down" buttons that create tasks. | med | @nivo/line (MIT) | S |
| F37 | **Carbon Leaf Meter** | ESG reporting for AI evaluation (ESG) | An animated leaf wilts or flourishes with gCO₂e per task from B38, with per-model comparison bars. | med | SVG + motion (MIT) | S |
| F38 | **Evidence Locker** | Auditors need to verify logs themselves (compliance) | A viewer for the B32 audit chain: every entry shows a verified-hash badge, the chain re-verifies in the browser with Web Crypto, and one click exports the evidence pack. | med | Web Crypto API (browser) | S |
| F39 | **Benchmark Report Card Page** | Judges want a one-page proof (judging, sales) | A printable, shareable page for B48 with grade badges per criterion (diverse, reliable, repeatable), trend sparklines and links into the drill-down apps. | med | visx (MIT), CSS print | S |
| F40 | **Live Theme Studio** | Every demo looks the same (branding) | A tweak panel for aurora colours, bloom strength, Code City palette and font scale. Presets are saved per user, and shader uniforms update live. | med | leva (MIT) | S |
| F41 | **KPI Sonification** | Operators can't watch screens all day (SRE, accessibility) | Each KPI maps to a voice in an ambient generative soundtrack. Anomalies introduce dissonance and a fix resolves the chord, so you can hear the company's health without looking at a screen. | med | Tone.js (MIT) | S |
| F42 | **Gesture Control** | Touch-free control for demos and war-rooms (demo, accessibility) | Hand tracking from the webcam lets you pinch to zoom, swipe to orbit Code City and use an open palm to pause the simulation. Everything runs on-device and nothing is sent anywhere. | high | MediaPipe Tasks Vision (Apache-2.0) | M |
| F43 | **Multiplayer War-Room** | Incident response is a solo activity in the app (SRE, ops) | Shared presence with live cursors, shared viewport and pinned notes over the Command Center and Mission Theatre. Approvals show who is reviewing. | high | Yjs (MIT), y-websocket (MIT) | L |
| F44 | **Code City in WebXR** | No memorable "wow" moment for judges (demo) | Code City in VR or AR passthrough: walk the districts, grab a building to open its task and see fires (F24) at life size. It falls back to desktop. | high | three.js WebXR (MIT), @react-three/xr (MIT) | M |
| F45 | **Shrink Animator** | Hypothesis counterexamples look like magic (QA education) | Shows Hypothesis shrinking a failing input step by step (a long list collapsing to `[0, -1]`), with each step's pass or fail. It turns B5 and B42 findings into teachable moments. | high | motion (MIT), SVG | S |
| F46 | **Approvals Companion PWA** | Approvers aren't at their desks (ops, management) | An installable mobile PWA with the swipe deck (F28), push-style polling and offline queueing. Decisions sync to `/hitl/{id}`. | low | vite-plugin-pwa (MIT) | S |
| F47 | **Calm Mode & A11y Layer** | Heavy motion and WebGL exclude some users (accessibility, compliance) | It respects `prefers-reduced-motion` and adds a high-contrast theme. Live regions announce JARVIS events, and there are keyboard paths for every app plus text alternatives for the 3D views. | low | axe-core (MPL-2.0, dev audits) | S |
| F48 | **Cross-Department Chord** | Hidden coupling between departments' code (architecture, risk) | A chord diagram of cross-department calls and shared KPIs. Ribbons glow when a mission passes along them, and clicking one opens the shared functions. | high | d3-chord (ISC) | S |
| F49 | **Mutation Operator Sunburst** | Which bug classes the tests miss (QA) | A sunburst of department → module → operator → survived/killed. Arcs sweep in on load, and clicking zooms with a breadcrumb trail. | high | @nivo/sunburst (MIT) | S |
| F50 | **Ambient TV Wall** | Teams want a big-screen status board (ops, office) | A fullscreen auto-rotating wall with uPlot KPI sparklines, a scrolling mission ticker, the radar (F29) and Code City flyovers. It is tuned for a 4K screen and has a burn-in-safe drift. | high | uPlot (MIT), three.js (MIT) | S |

High visual appeal (32): F1, F2, F4, F5, F6, F7, F8, F9, F12, F13, F14, F17, F18, F19, F20, F22, F23, F24, F25, F27,
F28, F29, F30, F31, F34, F42, F43, F44, F45, F48, F49, F50.

---

## Top 15 to build first

Ordered by impact on the judging criteria (diverse, reliable, repeatable, real-world), then demo value, then effort.

1. **B11 Flake Sentinel**: the cheapest and strongest *reliability* evidence. A per-task reliability score backs up the "100% oracle" claim.
2. **B4 Merkle Provenance Receipts**: turns "identical batch hash" into a cryptographic, per-task verifiable *repeatability* proof.
3. **B5 Overfit Hunter**: shows the hidden tests are strong enough to reject wrong patches, which is the main SWE-bench critique, and feeds Gap Hunter.
4. **B48 Benchmark Health Report Card**: one artefact that hands judges diversity, reliability and repeatability evidence together.
5. **B3 Canary & Freshness Ledger**: contamination resistance in under a day, aligned with LiveCodeBench practice.
6. **B17 IRT Difficulty Calibrator**: replaces heuristic difficulty with psychometrics and unlocks B18, F1 and F15.
7. **B7 Higher-Order Mutant Line**: a cheap boost to task diversity and difficulty that reuses `lines/mutation.py`.
8. **B2 Ambiguity Radar**: flags underspecified tasks automatically. This is unique, and it serves both QA and Product.
9. **B13 Benchmark Interop Exporter**: SWE-bench and Terminal-Bench formats make the factory usable by any harness, which proves real-world value.
10. **B40 Local Model Hub**: the Arena works offline at zero cost, so the live demo can't fail on API keys.
11. **F12 Test LED Wall**: the most legible visual of the fail-to-pass gate, and quick to build.
12. **F13 Repeatability Proof Visualizer**: makes B4 visible. Judges watch two runs converge to one root.
13. **F14 Diversity Galaxy**: a striking, data-true picture of diversity and near-duplicates.
14. **F7 Mission Theatre**: the memorable centrepiece that shows agent collaboration, code and tests in one shot.
15. **F1 Capability Frontier Terrain**: a signature visual that shows the factory finds where each model's ability ends.

---

## Sources

- SWE-smith repository (MIT): https://github.com/SWE-bench/SWE-smith
- SWE-smith paper: https://arxiv.org/abs/2504.21798
- SWE-smith dataset card (MIT): https://huggingface.co/datasets/SWE-bench/SWE-smith
- R2E-Gym repository: https://github.com/ServiceNow/R2E-Gym
- R2E-Gym paper: https://arxiv.org/abs/2504.07164v1
- R2E-Gym NeurIPS abstract (hybrid verifiers): https://neurips.cc/virtual/2025/131676
- LiveCodeBench paper (time-window contamination control): https://arxiv.org/abs/2403.07974
- LiveCodeBench project page: https://sky.cs.berkeley.edu/project/livecodebench/
- BigCodeBench paper: https://arxiv.org/abs/2406.15877v4
- SWE-bench Verified (underspecification, FAIL_TO_PASS validity): https://openai.com/index/introducing-swe-bench-verified/
- Why OpenAI stopped reporting SWE-bench Verified: https://openai.com/index/why-we-no-longer-evaluate-swe-bench-verified/
- SWE-Bench Pro (copyleft sourcing for contamination resistance): https://scale.com/blog/swe-bench-pro
- SWE-Bench Pro paper: https://arxiv.org/abs/2509.16941v1
- Epoch AI review of SWE-Bench Pro: https://epoch.ai/benchmarks/swe-bench-pro/review
- Terminal-Bench repository: https://github.com/harbor-framework/terminal-bench
- Terminal-Bench 2.0 paper: https://arxiv.org/abs/2601.11868v1
- EvalPlus repository (Apache-2.0): https://github.com/evalplus/evalplus
- EvalPlus paper (80× test amplification): https://arxiv.org/pdf/2305.01210.pdf
- Hypothesis ghostwriter docs: https://hypothesis.readthedocs.io/en/latest/ghostwriter.html
- mutmut: https://www.Github.com/boxed/mutmut
- Cosmic Ray: https://pypi.org/project/cosmic-ray
- Python mutation tool comparison study: https://par.nsf.gov/servlets/purl/10573281
- LibCST (MIT): https://github.com/Instagram/LibCST
- tree-sitter-python (MIT): https://github.com/tree-sitter/tree-sitter-python
- GitEvo paper (PyDriller + tree-sitter usage): https://arxiv.org/html/2602.00410v1
- Semgrep licensing (why the registry rules are avoided): https://semgrep.dev/docs/licensing
- OSV.dev: https://osv.dev/
- OSV docs: https://google.github.io/osv.dev
- River online ML (BSD-3): https://github.com/online-ml/river
- CodeCarbon (MIT): https://github.com/mlco2/codecarbon
- xyflow / React Flow (MIT): https://github.com/xyflow/xyflow
- sigma.js: https://sigmajs.org
- cosmos.gl (MIT, OpenJS): https://github.com/cosmosgl/graph
- cosmos.gl announcement: https://openjsf.org/blog/introducing-cosmos-gl
- Cosmograph licence (CC-BY-NC, avoided): https://cdn.jsdelivr.net/npm/@cosmograph/cosmograph@2.3.2/README.md
- deck.gl (MIT): https://github.com/visgl/deck.gl
- Cytoscape.js (MIT): https://js.cytoscape.org/
- react-postprocessing (MIT): https://github.com/pmndrs/react-postprocessing
- react-postprocessing Bloom docs: https://react-postprocessing.docs.pmnd.rs/effects/bloom
- Theatre.js (core Apache-2.0, studio AGPL): https://github.com/theatre-js/theatre

# 06 · Decision log (what we chose and why)

| # | Decision | Why | Alternatives rejected |
|---|---|---|---|
| D1 | Execution-based validation gate (FAIL_TO_PASS / PASS_TO_PASS) | Only proof that a task is real and solvable; same contract as SWE-bench | LLM self-grading (unverifiable) |
| D2 | Break-a-working-repo synthesis (excavation + AST mutation), idea from SWE-smith | Reference solution is free (the original code) and always correct | Generating code + tests from scratch with an LLM |
| D3 | Source-span mutations instead of `ast.unparse` | Keeps formatting, so the diff does not reveal the bug location | Whole-module unparse |
| D4 | Seeded RNG + canonical JSON SHA-256 | Repeatability is provable; volatile fields (timing) excluded from the hash | Timestamps / uuid ids |
| D5 | Blueprint tests computed by executing the reference on boundary inputs | Expected values are guaranteed consistent; the gate still proves the starter fails | Hand-written expected values per variant |
| D6 | TF-IDF for diversity, BGE-small for intent routing | Diversity needs explainable term overlap; routing needs semantics (+5.5 pts accuracy measured) | Only one embedding everywhere |
| D7 | Seasonal MAD z-score, grid-searched (threshold 5, weekly period) | Robust to the outliers it hunts; held-out F1 0.76 vs 0.45 untuned | Plain z-score; IsolationForest alone (F1 0.30) |
| D8 | Holt-Winters as live forecaster + counterfactual | Best median MAPE in backtest; cheap enough to run every tick | GBM recursive (error growth) |
| D9 | Risk-scored autonomy (auto / escalate / human-required) | Automation where safe, humans where money/customers/people are at stake; fully audited | All-auto or all-manual |
| D10 | Missions change live KPIs (interventions) | Before/after analysis must reflect actions, not noise | Static narrative simulation |
| D11 | Persona panel for offers (idea from TinyTroupe) | Replaces a fixed redemption assumption with segment-aware estimates | Fixed 60% assumption |
| D12 | Hybrid verifier score (idea from R2E-Gym) | Adds an execution-free signal (oracle similarity) to pass/fail | Pass/fail only |
| D13 | Free, keyless APIs with synthetic fallbacks | Runs anywhere, offline demos never break | Paid-only data |
| D14 | SSE stream exits on client disconnect + graceful-shutdown timeout | A stuck stream blocked reloads and made the UI show 0 tasks | — |

"""Feature Atlas — single registry of every named feature (shown in the UI so nothing is identified by icon alone)."""
from __future__ import annotations

F = lambda name, area, cat, desc, where, status="live": {"name": name, "area": area, "category": cat, "description": desc, "where": where, "status": status}  # noqa: E731

FEATURES = [
    # core factory
    F("Task Factory · Excavation line", "backend", "Factory", "Hollows out real functions and rebuilds the spec from docstring, call-sites and RAG.", "Factory app"),
    F("Task Factory · Bug-Injection line", "backend", "Factory", "Span-precise AST mutations; only bugs the tests catch become tasks.", "Factory app"),
    F("Task Factory · Feature Blueprints", "backend", "Factory", "10 parametric product features (discount codes, SLA ladders…) with generated tests.", "Factory app"),
    F("Validation Gate (FAIL→PASS)", "backend", "Factory", "Starter must fail, reference must pass, full suite must stay green.", "Explorer · Re-run gate"),
    F("Seeded Repeatability Hash", "backend", "Factory", "Same seed → byte-identical batch hash; different seed → different tasks.", "Monitor"),
    F("Diversity Analytics", "backend", "Factory", "TF-IDF similarity, near-duplicate rejection, k-means clusters, semantic map.", "Monitor"),
    F("Difficulty Model + Calibrator", "backend", "Factory", "Explainable difficulty score; logistic calibration from solver outcomes.", "Explorer"),
    F("Requirement Writer (4 styles)", "backend", "Factory", "Jira, user-story, PM brief and incident-style tickets with RAG context.", "Explorer · spec"),
    F("Solver Arena + Hybrid Verifier", "backend", "Evaluation", "Oracle/null/LLM solvers; execution + oracle-similarity score.", "Arena app"),
    F("Mutation-Score Engine", "backend", "Quality", "732 mutants; per-function test strength and guarding tests.", "Risk & Gaps"),
    F("Test Gap Hunter", "backend", "Quality", "Differential fuzzing writes verified tests that kill surviving bugs.", "Risk & Gaps"),
    F("Revenue-at-Risk (₹/h)", "backend", "Finance", "Impact and expected loss per function, calendar-aware.", "Risk & Gaps · Code City"),
    F("Contamination Canaries", "backend", "Evaluation", "Per-task canary GUID to detect benchmark leakage in model output.", "Feature Lab"),
    F("Onboarding Curriculum", "backend", "Talent", "Tasks ordered along the call graph with XP — learn the codebase level by level.", "Talent app"),
    F("Candidate-Unique Interview Packs", "backend", "Talent", "Seeded per candidate; leaked answers are useless to others.", "Talent app"),
    F("Model Capability DNA", "backend", "Evaluation", "Per-skill solve rates for each solver/model.", "Talent app · DNA"),
    F("Solver Elo Leaderboard", "backend", "Evaluation", "Pairwise Elo across all arena runs.", "Arena / Talent"),
    F("Spec Clarity Radar", "backend", "Product", "Flags ambiguous tickets: few criteria, no examples, single-test behaviour.", "Feature Lab"),
    F("Blast Radius", "backend", "Quality", "Tests, callers, KPIs and tasks affected by a function.", "Feature Lab"),
    F("Notification Centre", "backend", "OS", "Approvals, incidents, completed missions and quality alerts in one feed.", "🔔 top bar"),
    F("Activity Timeline", "backend", "OS", "Chronological event log of every agent message.", "Feature Lab"),
    F("JARVIS Daily Briefing", "backend", "JARVIS", "Morning summary: missions, calendar, ₹ risk, signals.", "Talk to JARVIS"),
    F("Flake Sentinel", "backend", "Evaluation", "Re-runs every task's gate 3× (oracle+null); any disagreement quarantines the task.", "Feature Lab · Evidence"),
    F("Merkle Provenance Receipts", "backend", "Evaluation", "Merkle root over all task hashes + per-task inclusion proof (tamper-evident).", "Feature Lab · Evidence"),
    F("Benchmark Health Report Card", "backend", "Evaluation", "A–F grade from validity, repeatability, diversity, spread, test strength, stability.", "Feature Lab · Evidence"),
    F("SWE-bench Interop Export", "backend", "Evaluation", "Download the benchmark as SWE-bench-style JSONL for any harness.", "Feature Lab · Evidence"),
    # intelligence
    F("Synthetic Company Telemetry", "backend", "Simulation", "29 KPIs with seasonality, weather/news coupling and labelled incidents.", "Signals app"),
    F("Anomaly Detection (MAD/CUSUM/IForest)", "backend", "Predictive", "Grid-searched detector, held-out F1 0.76.", "JARVIS"),
    F("Forecasting (Holt-Winters/GBM)", "backend", "Predictive", "24h forecasts with backtest-selected model.", "Signals"),
    F("Prescriptive Playbooks", "backend", "Prescriptive", "KPI → action recommendations with confidence and impact.", "JARVIS"),
    F("Risk-Scored Autonomy", "backend", "Governance", "auto / escalate / human-required with audit log.", "Mission Viewer"),
    F("Business Calendar Agent", "backend", "Simulation", "Festivals, retail days, sports and statutory dates with KPI impacts.", "Command Center"),
    F("Mission Orchestrator (104 scenarios)", "backend", "Simulation", "Explainable multi-department agent collaboration.", "Mission Library"),
    F("Persona Panel", "backend", "Simulation", "Synthetic customer segments react to offers.", "Mission Viewer"),
    F("Counterfactual Before/After", "backend", "Analytics", "Actual vs Holt-Winters 'no action' forecast.", "Mission Viewer"),
    F("Plain-Language Mission Reports (MD/PDF)", "backend", "Analytics", "What, why, what we did, approvals, results.", "Mission Viewer · Report"),
    F("Self-Healing Code Incident", "backend", "SRE", "Defective release → detect → localise → task → fix → deploy.", "Mission Library"),
    F("Live Data APIs", "backend", "Data", "Open-Meteo weather & AQI, GDELT, Frankfurter FX, Wikimedia, Nager.Date.", "Signals"),
    F("Pre-trained Models (BGE-small, VADER)", "backend", "AI", "Embedding intent routing and sentiment with measured gains.", "JARVIS"),
    # frontend
    F("3D Landing (scroll camera)", "frontend", "Experience", "Kernel scene with camera dives and live product components.", "/"),
    F("Command Center Network", "frontend", "OS", "Live agent network with message packets and mission control.", "Home"),
    F("Digital Twin Campus 3D", "frontend", "Visual", "Buildings, JARVIS tower, walkers, trucks, arcs, day/night, rain, fire.", "Digital Twin · /twin"),
    F("Code City 3D", "frontend", "Visual", "Functions as buildings: complexity, test strength, ₹ rings.", "Code City"),
    F("Mission Viewer (live code + reasoning)", "frontend", "OS", "Agent thoughts, options, live code typing, before/after charts.", "Mission Viewer"),
    F("Mission Library", "frontend", "OS", "Browse and launch 104 scenarios.", "Library"),
    F("Voice JARVIS", "frontend", "JARVIS", "Speak (en-IN) and hear replies.", "Talk to JARVIS"),
    F("Risk & Test Gaps", "frontend", "Quality", "₹ ranking, mutation bars, generated tests.", "Risk app"),
    F("Mission Theatre", "frontend", "Visual", "Cinematic replay: agent chat + code typing itself + LED wall flipping red→green.", "Mission Theatre"),
    F("Test LED Wall", "frontend", "Visual", "Every hidden test is a light: red on the starter, green wave after the fix; FAIL→PASS tests ringed.", "Test LED Wall"),
    F("Repeatability Proof Visualizer", "frontend", "Visual", "Two real seeded runs build Merkle trees; roots seal identical; tamper button turns the path red.", "Repeatability Proof"),
    F("Diversity Galaxy", "frontend", "Visual", "bge-small embeddings → 3D star field; clusters as nebulae, near-duplicates as gold binaries.", "Diversity Galaxy"),
    F("Capability Frontier Terrain", "frontend", "Visual", "Difficulty mountains (Rasch b) with a water level at model ability θ; islands = predicted failures.", "Capability Frontier"),
    F("Feature Atlas", "frontend", "OS", "Every feature by name, status and location.", "Atlas app"),
    F("Command Palette (⌘K)", "frontend", "OS", "Type any feature name to open it.", "⌘K"),
    F("Talent Studio", "frontend", "Talent", "Curriculum path, interview packs, model DNA radar, Elo.", "Talent app"),
    F("Feature Lab", "frontend", "Quality", "Spec clarity, blast radius, canary scanner, timeline.", "Lab app"),
    F("Knowledge Graph", "frontend", "Visual", "Force-directed graph of kernel → departments → functions → tasks.", "Knowledge Graph"),
]


def atlas() -> dict:
    return {"count": len(FEATURES), "backend": sum(f["area"] == "backend" for f in FEATURES),
            "frontend": sum(f["area"] == "frontend" for f in FEATURES), "features": FEATURES}

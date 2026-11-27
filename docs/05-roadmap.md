# 05 · Roadmap & Iteration Log

- [x] P0.1 Research, ideation, architecture, taxonomy docs
- [x] P0.2 Six seed department codebases with test suites
- [x] P0.3 Kernel: scanner, RAG index, excavation/mutation/blueprint lines, sandbox, validator
- [x] P0.4 Difficulty + diversity scoring, repeatability check
- [x] P0.5 FastAPI backend
- [x] P0.6 Landing page (3D kernel, scroll camera) + OS desktop shell
- [ ] P1 LLM plug-ins (Claude / OpenAI / Ollama) for requirement paraphrase + solver agent
- [ ] P1 Arena: pass@k leaderboard per model
- [ ] P2 Docker sandbox, TypeScript codebases, refactor/perf line
- [ ] P3 Learned difficulty from solver outcomes; curriculum generation

## Iteration 2 (done)
- [x] 14 departments, 84 validated tasks, hybrid verifier
- [x] Business calendar (festivals, retail, sports, statutory) with KPI impacts
- [x] Mission orchestrator: explainable agent reasoning, persona panel, risk-scored autonomy, live code writing, before/after vs counterfactual
- [x] Free APIs: Open-Meteo (weather + AQI), GDELT, Frankfurter, Wikimedia, Nager.Date
- [x] Pre-trained models: BGE-small embeddings, VADER (measured gains)
- [x] Light theme, Command Center network, Mission Viewer, scenario PDF

## Iteration 3 (next)
- [ ] Landing 3D: labelled JARVIS+OS core with departments linked by scenario-shaded edges
- [ ] OS: spotlight palette, notification centre, widgets; JARVIS speech-to-text
- [ ] Blueprints for the 8 newer departments; multi-turn solver agent; Docker sandbox

## Iteration 4 (done)
- [x] Holo Command design system + Spatial OS (3D window arc, overview, live wallpaper) — researched from visionOS / spatial-UI concepts
- [x] Real OS shell: lock screen, menu bar with dropdowns + status tray, desktop icons, widgets, window snapping, Ctrl+` switcher, magnifying dock
- [x] Voice JARVIS v2: neural/natural voice picker, continuous talk, "Jarvis" wake word, barge-in, live mic waveform
- [x] Theatre Wall (4 live missions) + Mission Theatre
- [x] Eval science: Reverter-3/10/30, IRT 2PL, Overfit Hunter, Ambiguity Radar, Higher-Order Mutants, Local Model Hub (Ollama)
- [x] PS deep-dive (docs/11): brief's example end-to-end (discount codes integrated into checkout), issue back-translator,
      test-writing tasks (mutation kill rate), code-review tasks, bring-your-own-repo importer, pass@k + cost ledger,
      Benchmark Card PDF + repro.json, sandbox resource limits
- [x] Fixed: gate counted pre-existing tests as FAIL_TO_PASS for new-feature tasks (pytest --continue-on-collection-errors)

## Iteration 5 (next)
- [ ] Agentic solver loop with tool trajectories (read/grep/edit/run visible tests) on local models
- [ ] Performance + security-fix + refactor task lines
- [ ] Container sandbox (Docker/gVisor) when available; JS/TS line via tree-sitter
- [ ] Property-based hidden tests (Hypothesis) per task + test-oracle TPR/TNR

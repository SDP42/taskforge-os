# 02 · Ideation — TaskForge OS

## The pitch

**TaskForge OS** treats a company like an operating system. Departments are **processes**, their codebases are **memory**, the coding-task factory is the **kernel**, and AI models under evaluation are **guest programs** that the kernel schedules into sandboxes.

> "Boot the company. Watch the kernel mine its codebases into hundreds of validated, never-seen-before coding challenges, then benchmark any AI against them."

## OS metaphor → product feature map

| OS concept | TaskForge feature |
|---|---|
| Kernel | Task Factory engine (generate → validate → score) |
| Processes (PIDs) | Departments: `sales.d`, `mktg.d`, `hr.d`, `fin.d`, `ops.d`, `support.d` |
| Filesystem | Seed codebases + task bundles (`/tasks/<id>/{README.md, starter/, solution.patch, tests/}`) |
| Scheduler | Job queue that runs generation & validation batches |
| Syscalls | REST API (`POST /factory/generate`, `POST /tasks/{id}/validate`, `POST /evaluate`) |
| Sandbox / containers | Isolated temp workspaces with subprocess pytest (Docker on roadmap) |
| `top` / Activity monitor | Live metrics dashboard: pass-rate, diversity, difficulty histogram |
| Terminal | In-browser terminal streaming validation logs |
| Package manager | Blueprint registry (`forge install blueprint sales.discount_codes`) |
| Network graph | 3D digital twin: departments ↔ modules ↔ functions ↔ tasks |
| Boot sequence | Landing page: BIOS → kernel boot → desktop |

## Departments and their codebases

| Department | Codebase | Domain functions (task sources) |
|---|---|---|
| 🛒 Sales | `storefront` | cart totals, tax, shipping tiers, discount codes, loyalty points |
| 📣 Marketing | `campaigns` | CTR/CVR/ROAS, budget pacing, A/B test significance, UTM building, audience segmentation |
| 🧑‍💼 HR | `people` | leave accrual, payroll & overtime, tenure, attendance, hiring pipeline |
| 💰 Finance | `ledger` | invoices, late fees, depreciation, currency conversion, budget variance |
| 📦 Operations | `warehouse` | reorder points, EOQ, stock moves, ABC classification, delivery ETA |
| 🎧 Support | `helpdesk` | SLA breach, ticket priority, routing, CSAT/NPS, deduplication |

## AI / ML / DS layer (where each technique genuinely helps)

| Technique | Use in the factory |
|---|---|
| **Static analysis (AST)** | Discover functions, complexity, call graph, mutation sites |
| **RAG** | Retrieve related code chunks + call sites to write richer requirements and to build solver prompts |
| **Embeddings / TF-IDF** (pluggable: sentence-transformers) | Diversity scoring, near-duplicate rejection, semantic task search |
| **ML regression** | Difficulty estimator trained on task features (diff size, cyclomatic complexity, test count, mutation type) — retrained on solver outcomes |
| **Clustering (k-means / UMAP-ready)** | Map tasks into skill clusters for coverage analysis |
| **Generative AI (optional LLM)** | Paraphrase requirements into PM/Jira/user-story styles; propose L5 tasks; act as a solver under evaluation |
| **Agentic AI** | Multi-agent pipeline: *Miner → Author → Verifier → Critic*; a solver agent with tools (read file, run tests, edit) |
| **Data science** | Evaluation reports, pass@k, per-department/per-skill breakdowns |

Everything works **offline with zero API keys** (deterministic engines); LLMs are optional plug-ins.

## UX concept

1. **Landing page — "Boot sequence"**
   * Hero: a 3D glowing **kernel core** with department nodes orbiting it, connected by data-flow edges and particle streams.
   * Scroll-driven camera: zoom *into* the kernel, fly between departments, pan left/right per section, text reveals from top/bottom.
   * Sections: Problem → Factory lines → Validation gate → Departments → Metrics → CTA "Boot TaskForge OS".
2. **The OS desktop** (`/os`)
   * Dock with department apps, menu bar with kernel status, draggable glass windows.
   * Apps: **Task Explorer**, **Factory** (generate batches), **Validator Terminal**, **Digital Twin** (3D graph), **Metrics Monitor**, **Arena** (evaluate a solver).

## Phased roadmap

| Phase | Scope |
|---|---|
| P0 (this commit series) | Docs, 6 seed codebases, L1+L2+L3 lines, validation gate, metrics, API, landing + OS shell |
| P1 | LLM plug-ins (Claude / OpenAI / Ollama), solver agent, pass@k arena |
| P2 | Docker sandbox, multi-language codebases (TS, Go), refactor/perf line |
| P3 | Learned difficulty model from solver logs, curriculum generation, leaderboard |

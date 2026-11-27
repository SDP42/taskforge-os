# 03 · Architecture

```
┌──────────────────────────── frontend (Vite + React + three.js) ───────────────────────────┐
│  Landing (3D kernel, scroll camera)   │   OS Desktop: Explorer · Factory · Terminal ·       │
│                                       │   Digital Twin · Monitor · Arena                     │
└───────────────▲───────────────────────────────────────────────────────────────────────────┘
                │ REST / JSON
┌───────────────┴────────────────────────── backend (FastAPI) ───────────────────────────────┐
│ api/  departments · codebases · tasks · factory · evaluate · metrics · graph               │
│                                                                                            │
│ factory/ (the kernel)                                                                      │
│   scanner.py      AST scan → modules, functions, complexity, call graph                    │
│   rag.py          TF-IDF code-chunk index → retrieve context for requirement writing       │
│   lines/          excavation.py (L1) · mutation.py (L2) · blueprints.py (L3)               │
│   requirements.py renders PM-style requirements + acceptance criteria                      │
│   sandbox.py      copies codebase → temp workspace, applies patch, runs pytest subprocess  │
│   validator.py    FAIL_TO_PASS / PASS_TO_PASS gate                                         │
│   difficulty.py   feature extraction + ML regressor                                        │
│   diversity.py    embeddings, similarity matrix, near-dup rejection, clustering            │
│   solvers.py      oracle · null · llm (optional)                                           │
│   pipeline.py     orchestrates a seeded batch; content-hash per task                       │
│   store.py        JSON task store (data/tasks/*.json)                                      │
│                                                                                            │
│ seed_codebases/   sales · marketing · hr · finance · operations · support (each w/ tests)   │
└────────────────────────────────────────────────────────────────────────────────────────────┘
```

## Task bundle schema

```json
{
  "id": "sales-mut-3f9a1c",
  "department": "sales",
  "codebase": "storefront",
  "line": "mutation | excavation | blueprint",
  "title": "Fix: shipping is charged on orders exactly at the free-shipping threshold",
  "requirements": "markdown",
  "acceptance_criteria": ["..."],
  "target_files": ["storefront/shipping.py"],
  "starter_patch": "unified diff applied to the clean codebase to create the task",
  "solution_patch": "unified diff that solves the task (oracle)",
  "tests": {"fail_to_pass": ["tests/test_shipping.py::test_threshold"], "pass_to_pass": ["..."]},
  "extra_test_files": {"tests/test_generated_x.py": "..."},
  "difficulty": {"score": 0.42, "bucket": "medium", "features": {}},
  "skills": ["boundary-conditions", "arithmetic"],
  "seed": 42,
  "content_hash": "sha256",
  "validation": {"status": "validated", "starter_failed": true, "oracle_passed": true, "duration_ms": 812}
}
```

## Validation gate

1. Copy clean codebase → workspace A; apply `starter_patch`; add generated tests; run `fail_to_pass` → **must fail**.
2. Apply `solution_patch` on top → run full suite → **must pass**.
3. Candidates failing either step are **rejected** and logged with reason.

## Repeatability

* All randomness flows from `random.Random(f"{seed}:{department}:{line}:{n}")`.
* Bundles are serialized canonically (sorted keys) and hashed with SHA-256 *excluding* run-time fields.
* `GET /metrics/repeatability` regenerates a batch in memory and compares hashes.

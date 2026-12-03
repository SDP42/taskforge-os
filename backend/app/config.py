"""Central configuration and department registry."""
from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
SEED_DIR = BACKEND_DIR / "seed_codebases"
DATA_DIR = BACKEND_DIR / "data"
TASKS_DIR = DATA_DIR / "tasks"
RUNS_DIR = DATA_DIR / "runs"
for _d in (DATA_DIR, TASKS_DIR, RUNS_DIR):
    _d.mkdir(parents=True, exist_ok=True)

ANTHROPIC_API_KEY = os.getenv("ANTHROPIC_API_KEY", "")
ANTHROPIC_MODEL = os.getenv("ANTHROPIC_MODEL", "claude-sonnet-5-5")
NEWSAPI_KEY = os.getenv("NEWSAPI_KEY", "")
OFFLINE = os.getenv("TASKFORGE_OFFLINE", "0") == "1"
COMPANY_LAT = float(os.getenv("COMPANY_LAT", "19.076"))
COMPANY_LON = float(os.getenv("COMPANY_LON", "72.8777"))
COMPANY_CITY = os.getenv("COMPANY_CITY", "Mumbai")


@dataclass(frozen=True)
class Department:
    key: str
    name: str
    pid: int
    package: str
    codebase: str
    color: str
    icon: str
    tagline: str

    @property
    def root(self) -> Path:
        return SEED_DIR / self.key


DEPARTMENTS: dict[str, Department] = {
    d.key: d
    for d in [
        Department("sales", "Sales", 101, "storefront", "storefront", "#22d3ee", "cart", "Cart, pricing, loyalty"),
        Department("marketing", "Marketing", 102, "campaigns", "campaigns", "#f472b6", "megaphone", "Funnels, A/B tests, UTM"),
        Department("hr", "Human Resources", 103, "people", "people", "#a78bfa", "users", "Payroll, leave, hiring"),
        Department("finance", "Finance", 104, "ledger", "ledger", "#34d399", "coins", "Invoices, FX, budgets"),
        Department("operations", "Operations", 105, "warehouse", "warehouse", "#fbbf24", "package", "Inventory, logistics"),
        Department("support", "Customer Support", 106, "helpdesk", "helpdesk", "#fb7185", "headset", "SLA, routing, NPS"),
        Department("legal", "Legal", 107, "contracts", "contracts", "#e2e8f0", "scale", "Contracts, renewals, risk"),
        Department("engineering", "Engineering", 108, "devops", "devops", "#60a5fa", "cpu", "SemVer, SLOs, deploy gates"),
        Department("data", "Data & Analytics", 109, "analytics", "analytics", "#2dd4bf", "chart", "Stats, outliers, trends"),
        Department("procurement", "Procurement", 110, "sourcing", "sourcing", "#f59e0b", "truck", "Vendors, PO approvals"),
        Department("security", "IT & Security", 111, "guard", "guard", "#ef4444", "shield", "Passwords, access hygiene"),
        Department("success", "Customer Success", 112, "accounts", "accounts", "#4ade80", "heart", "Health, churn, NRR"),
        Department("product", "Product", 113, "roadmap", "roadmap", "#c084fc", "rocket", "RICE, flags, adoption"),
        Department("facilities", "Facilities", 114, "workplace", "workplace", "#94a3b8", "building", "Rooms, energy"),
    ]
}

# The seed departments, fixed at import time. Repos added later by the Repo Importer are registered in DEPARTMENTS
# too, but anything that feeds the batch hash (e.g. the RAG index) must only look at these.
BUILTIN_DEPARTMENTS: tuple[str, ...] = tuple(DEPARTMENTS)

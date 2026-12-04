"""N21 Breaking-Change Bounty — a vendored library jumped a major version; update every call site from the changelog.

The operations codebase vendors geokit 1.4.2 (warehouse/vendor/geokit) and uses it in warehouse/routing/planner.py,
covered by tests/families/test_routing.py. Each task replaces the vendored library with a newer major version (renamed
functions/arguments, a removed function, a changed return type) plus its CHANGELOG — the changelog is the only hint.
The solver must update the call sites (not the vendored library). The reference solution is the planner ported to the
new API; the gate proves the bump breaks the tests and the port passes them.
"""
from __future__ import annotations

from app.factory.candidate import Candidate

LINE = "upgrade"
LIB = "warehouse/vendor/geokit/__init__.py"
LOG = "warehouse/vendor/geokit/CHANGELOG.md"
CALLER = "warehouse/routing/planner.py"

_HAVERSINE = '''    r = 6371.0
    p1, p2 = math.radians(a.lat), math.radians(b.lat)
    dp, dl = p2 - p1, math.radians(b.lon - a.lon)
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    km = 2 * r * math.asin(math.sqrt(h))
    return round(km if unit == "km" else km * 1000, 3)'''

V2 = f'''"""geokit 2.0.0 (vendored) — tiny geo helpers."""
from __future__ import annotations

import math
from typing import NamedTuple

__version__ = "2.0.0"


class Point(NamedTuple):
    lat: float
    lon: float


def distance(a: Point, b: Point, unit: str = "km") -> float:
    """Great-circle distance between two Points in `unit` ("km" or "m"), rounded to 3 decimals."""
{_HAVERSINE}


def eta_minutes(distance_km: float, speed_kmph: float = 30) -> int:
    """Whole minutes to cover a distance at a speed, rounded up."""
    return math.ceil(distance_km / speed_kmph * 60)


def nearest(points: list[tuple[str, float, float]], lat: float, lon: float) -> str:
    """Name of the closest point."""
    return min(points, key=lambda p: (distance(Point(p[1], p[2]), Point(lat, lon)), p[0]))[0]
'''

V3 = f'''"""geokit 3.0.0 (vendored) — tiny geo helpers."""
from __future__ import annotations

import math
from typing import NamedTuple

__version__ = "3.0.0"


class Point(NamedTuple):
    lat: float
    lon: float


def distance(a: Point, b: Point, unit: str = "km") -> float:
    """Great-circle distance between two Points in `unit` ("km" or "m"), rounded to 3 decimals."""
{_HAVERSINE}


def eta(distance_km: float, speed_kph: float = 30) -> float:
    """Minutes (float, 1 decimal) to cover a distance at a speed."""
    return round(distance_km / speed_kph * 60, 1)


def rank(points: list[tuple[str, Point]], origin: Point) -> list[tuple[str, float]]:
    """All points as (name, km) sorted nearest first (ties by name)."""
    return sorted(((n, distance(p, origin)) for n, p in points), key=lambda x: (x[1], x[0]))
'''

LOG2 = """# geokit changelog

## 2.0.0 — breaking
- `distance_km(lat1, lon1, lat2, lon2)` is **removed**. Use `distance(a: Point, b: Point, unit="km")`.
- New `Point(lat, lon)` named tuple.

## 1.4.2
- Fix rounding of `distance_km` near the antimeridian.
"""

LOG3 = """# geokit changelog

## 3.0.0 — breaking
- `eta_minutes(distance_km, speed_kmph)` is renamed to `eta(distance_km, speed_kph)` and now returns **float minutes
  rounded to 1 decimal** (it used to return whole minutes rounded up).
- `nearest(points, lat, lon)` is **removed**. Use `rank(points, origin)`, which takes `(name, Point)` pairs and returns
  every point as `(name, km)` sorted nearest first.

## 2.0.0 — breaking
- `distance_km(lat1, lon1, lat2, lon2)` is **removed**. Use `distance(a: Point, b: Point, unit="km")`.
- New `Point(lat, lon)` named tuple.

## 1.4.2
- Fix rounding of `distance_km` near the antimeridian.
"""

PLANNER_V2 = '''"""Delivery planning on top of the vendored geokit library."""
from __future__ import annotations

from warehouse.vendor.geokit import Point, distance, eta_minutes, nearest

RIDER_SPEED_KMPH = 25


def route_length(stops: list[tuple[float, float]]) -> float:
    """Total km of a route visiting the stops in order."""
    return round(sum(distance(Point(*a), Point(*b)) for a, b in zip(stops, stops[1:])), 3)


def delivery_eta(warehouse: tuple[float, float], customer: tuple[float, float]) -> int:
    """Promised delivery time in whole minutes for a rider."""
    return eta_minutes(distance(Point(*warehouse), Point(*customer)), speed_kmph=RIDER_SPEED_KMPH)


def closest_warehouse(warehouses: list[tuple[str, float, float]], lat: float, lon: float) -> str:
    return nearest(warehouses, lat, lon)
'''

PLANNER_V3 = '''"""Delivery planning on top of the vendored geokit library."""
from __future__ import annotations

import math

from warehouse.vendor.geokit import Point, distance, eta, rank

RIDER_SPEED_KMPH = 25


def route_length(stops: list[tuple[float, float]]) -> float:
    """Total km of a route visiting the stops in order."""
    return round(sum(distance(Point(*a), Point(*b)) for a, b in zip(stops, stops[1:])), 3)


def delivery_eta(warehouse: tuple[float, float], customer: tuple[float, float]) -> int:
    """Promised delivery time in whole minutes for a rider."""
    km = distance(Point(*warehouse), Point(*customer))
    return math.ceil(km / RIDER_SPEED_KMPH * 60)


def closest_warehouse(warehouses: list[tuple[str, float, float]], lat: float, lon: float) -> str:
    return rank([(n, Point(la, lo)) for n, la, lo in warehouses], Point(lat, lon))[0][0]
'''

BUMPS = {
    "geokit-2": ("2.0.0", V2, LOG2, PLANNER_V2, "Bump vendored geokit 1.4.2 → 2.0.0"),
    "geokit-3": ("3.0.0", V3, LOG3, PLANNER_V3, "Bump vendored geokit 1.4.2 → 3.0.0 (two majors)"),
}


def candidates(seed: int = 42) -> list[Candidate]:
    out = []
    for kind, (ver, lib, log, planner, title) in BUMPS.items():
        body = (f"Security asked us to move the vendored **geokit** to **{ver}**; the new library is already in "
                f"`warehouse/vendor/geokit/` and delivery planning no longer works. Read `{LOG}` — it is the only documentation — "
                f"and update our code in `{CALLER}`. Do **not** edit the vendored library.")
        out.append(Candidate(department="operations", line=LINE, kind=kind, title=title, target_files=[CALLER], target_symbol="planner",
                             starter_files={LIB: lib, LOG: log}, solution_files={CALLER: planner},
                             skills=["dependency-upgrades", "api-migration", "reading-changelogs"],
                             context={"body": body, "acceptance": ["All routing tests pass on the new geokit", "The vendored library is unchanged",
                                                                   "Promised ETAs stay whole minutes, rounded up"], "complexity": 3,
                                      "loc": len(planner.splitlines()), "version": ver},
                             params={"seed": seed, "kind": kind}))
    return out


def extra_check(task: dict) -> tuple[bool, str]:
    """The fix may only touch the caller — the vendored library in the solution must be exactly the bumped one."""
    if set(task["solution_files"]) != {CALLER}:
        return False, "solution edits files other than the caller"
    return True, f"vendored geokit {task['params']['kind'].split('-')[1]}.0.0 left untouched; only {CALLER} changes"


def tree(task: dict) -> dict:
    """Static dependency view (AST only, nothing executed): which v1 APIs vanished and which planner functions break."""
    import ast
    from app.config import DEPARTMENTS
    old = (DEPARTMENTS["operations"].root / CALLER).read_text(encoding="utf-8")
    new_lib = ast.parse(task["starter_files"][LIB])
    exported = {n.name for n in new_lib.body if isinstance(n, (ast.FunctionDef, ast.ClassDef))}
    sigs = {n.name: [a.arg for a in n.args.args] for n in new_lib.body if isinstance(n, ast.FunctionDef)}
    mod = ast.parse(old)
    imported = [a.name for n in mod.body if isinstance(n, ast.ImportFrom) and n.module and n.module.endswith("geokit") for a in n.names]
    funcs = []
    for n in mod.body:
        if isinstance(n, ast.FunctionDef):
            used = sorted({x.id for x in ast.walk(n) if isinstance(x, ast.Name) and x.id in imported})
            funcs.append({"name": n.name, "uses": used, "broken": [u for u in used if u not in exported]})
    apis = [{"name": a, "status": "kept" if a in exported else "removed", "now": sigs.get(a)} for a in imported]
    return {"version": task["params"]["kind"].replace("geokit-", "") + ".0.0", "apis": apis, "functions": funcs,
            "new_api": sorted(exported)}

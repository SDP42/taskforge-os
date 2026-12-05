"""The three World apps (Code City, Knowledge Graph, Digital Twin) read one endpoint each; their contracts live here."""
from fastapi.testclient import TestClient

from app.config import DEPARTMENTS
from app.main import app

c = TestClient(app)


def test_graph_has_no_dangling_links_and_every_task_is_attached():
    g = c.get("/api/graph").json()
    ids = {n["id"] for n in g["nodes"]}
    assert len(ids) == len(g["nodes"]), "node ids must be unique"
    assert all(l["source"] in ids and l["target"] in ids for l in g["links"])
    parent = {l["target"]: l["source"] for l in g["links"]}
    tasks = [n for n in g["nodes"] if n["type"] == "task"]
    assert tasks and all(t["id"] in parent for t in tasks)
    for n in g["nodes"]:                                    # every node walks back to the kernel
        seen, p = 0, n["id"]
        while p != "kernel":
            p = parent[p]; seen += 1
            assert seen < 6
    by = g["meta"]["tasks_by_link"]
    assert sum(by.values()) == len(tasks)
    assert by.get("department", 0) < len(tasks) * 0.05     # line-level tasks attach through the file they edit, not the department


def test_risk_rows_carry_their_tasks():
    rows = c.get("/api/intel/risk").json()
    assert rows and all("task_ids" in r and "module_task_ids" in r for r in rows)
    assert sum(len(r["task_ids"]) for r in rows) > 50


def test_twin_state_names_each_departments_weakest_function():
    s = c.get("/api/twin/state").json()
    # The 14 seed departments, plus any repository imported on this machine (each import registers a department).
    keys = {d["key"] for d in s["departments"]}
    seed = {k for k, d in DEPARTMENTS.items() if d.pid < 200}       # imported repositories get pid 200+
    assert len(seed) == 14 and keys == set(DEPARTMENTS)
    for d in s["departments"]:
        assert d["weakest"] and d["weakest"]["function"] and d["functions"] > 0
        assert 0 <= d["mutation_avg"] <= 1

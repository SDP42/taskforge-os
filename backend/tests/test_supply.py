
from app.factory import supply


def test_distance():
    assert supply.distance("pandsa", "pandas") == 1 and supply.distance("reqeusts", "requests") == 1
    assert supply.distance("abc", "xyz") == 3


def test_scan_flags_ghosts_and_typosquats_offline(monkeypatch):
    monkeypatch.setenv("TASKFORGE_OFFLINE", "1")
    r = supply.scan(*reversed(supply.SAMPLES["ai-diff"]))
    by = {d["name"]: d["status"] for d in r["dependencies"]}
    assert by["pandsa"] == "typosquat" and by["fastjsonx"] == "ghost" and by["numpy"] == "verified"
    assert "__future__" not in by                       # context lines of a diff are ignored; only added lines count
    assert r["verdict"] == "block"


def test_clean_code_and_js_imports():
    r = supply.scan("import os\nimport json\nfrom app.config import DATA_DIR\n", "x.py")
    assert r["verdict"] == "clean" and {d["status"] for d in r["dependencies"]} == {"stdlib", "local"}
    js = supply.scan("import React from 'react'\nimport fs from 'node:fs'\nimport x from './local'\n", "a.tsx")
    assert {d["name"]: d["status"] for d in js["dependencies"]} == {"react": "verified", "fs": "stdlib"}


def test_ghost_task_family_is_gate_validated(tmp_path, monkeypatch):
    monkeypatch.setattr(supply, "GHOST_TASKS", tmp_path / "g.json")
    b = supply.build_ghost_tasks(n=1, seed=3, log=lambda x: None)
    assert b["built"] == 1
    t = supply.ghost_tasks()[0]
    assert t["tests"]["fail_to_pass"] and t["ghost"] in t["starter_files"][t["target_files"][0]]
    assert t["ghost"] not in t["solution_files"][t["target_files"][0]]


def test_malformed_inputs_do_not_crash():
    assert isinstance(supply.extract("{not json", "package.json"), list)
    assert supply.scan("def (:", "broken.py")["verdict"] in ("clean", "review", "block")

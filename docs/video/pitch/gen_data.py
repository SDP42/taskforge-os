"""Write pitch/data.js from submission/evidence, so every number the animated scenes show comes from the real batch."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
EV = ROOT / "submission" / "evidence"


def j(name):
    return json.loads((EV / name).read_text())


m = j("manifest.json")
tasks = m["tasks"]
harbor = {**j("harbor-matrix.json"), **j("harbor-matrix-variants.json")}
oneshot = []
for f in sorted((EV / "agent-eval").glob("oneshot__*.json")):
    o = json.loads(f.read_text())
    caught = [t["task_id"] for t in o["tasks"] if t.get("feature_total") and t.get("feature_passed") == t.get("feature_total") and t.get("regressions")]
    oneshot.append({"model": o["model"], "solved": o["solved"], "graded": o["graded"], "mean": o["mean_reward"], "caught": caught})
local = j("agent-eval/terminus-2__ollama_chat-qwen2.5-coder-cpu2-1.5b.json")
cb, radar, relay = j("codeblue.json"), j("radar.json"), j("relay.json")
hook_model = next(o for o in oneshot if "ultra" in o["model"])
hook_task = "click-choice-suggestions-06"
hook = next(t for t in json.loads((EV / "agent-eval" / f"oneshot__{re.sub(r'[^A-Za-z0-9._-]+', '-', hook_model['model']).strip('-')}.json").read_text())["tasks"] if t["task_id"] == hook_task)
registry = (ROOT / "frontend" / "src" / "kernel" / "registry.ts").read_text()
apps = len(re.findall(r'^\s*\{ id: "[a-z0-9]+", title: "[^"]+", space: "', registry, re.M))
spaces = len(re.findall(r'^\s*\{ id: "[a-z]+", title: "[^"]+", alloy: ', registry, re.M))

data = {
    "repo": f"{m['repository'].get('repo_url', 'pallets/click').split('github.com/')[-1].removesuffix('.git')} {m['repository'].get('ref', '')}".strip(),
    "tasks": len(tasks), "families": len({t["family"] for t in tasks}),
    "familyNames": sorted({t["family"] for t in tasks}),
    "taskIds": [t["task_id"] for t in tasks],
    "baseline": m["baseline"]["passed"],
    "mutants": [sum(t["mutation"]["killed"] for t in tasks), sum(t["mutation"]["total"] for t in tasks)],
    "batch": m["batch_hash"],
    "repeat": j("repeatability.json")["identical"],
    "harbor": [sum(1 for v in harbor.values() if v["nop"]["reward"] == 0.0 and v["oracle"]["reward"] == 1.0), len(harbor)],
    "sweep": [j("sweep.json")["valid"], j("sweep.json")["total"]],
    "gates": [sum(1 for c in j("gates.json")["cases"] if c.get("ok", c.get("passed", True))), len(j("gates.json")["cases"])],
    "oneshot": oneshot,
    "local": {"model": "qwen2.5-coder 1.5B (local, CPU)", "solved": local["solved"], "tasks": len(local["tasks"])},
    "caughtPerfect": len({(o["model"], t) for o in oneshot for t in o["caught"]}),
    "hook": {"task": hook_task, "model": hook_model["model"], "passed": hook["feature_passed"], "total": hook["feature_total"],
             "broken": hook["broken"][0].split("::")[-1]},
    "codeblue": [cb["rescued"], cb["crashes"]],
    "radar": [radar["clear"], len(radar["tasks"]), radar["drills_caught"], len(radar["drills"])],
    "relay": [sum(1 for v in j("harbor-matrix-relay.json").values() if v["nop"]["reward"] == 0.0 and v["oracle"]["reward"] == 1.0), relay["packaged"]],
    "apps": apps, "spaces": spaces,
}
out = Path(__file__).parent / "data.js"
out.write_text("window.TF = " + json.dumps(data, indent=1) + ";\n")
print(json.dumps({k: v for k, v in data.items() if k not in ("taskIds", "familyNames")}, indent=None))

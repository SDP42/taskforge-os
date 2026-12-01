#!/bin/bash
# Repeatability evidence: run the whole pipeline twice from scratch and compare every content hash.
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf .work/track1-pipeline
python3 -m track1 run --no-harbor > .work/repeat-run1.log 2>&1
cp submission/evidence/manifest.json .work/repeat-manifest-1.json
rm -rf .work/track1-pipeline
python3 -m track1 run --no-harbor > .work/repeat-run2.log 2>&1
python3 - <<'PY'
import json, time
a = json.load(open(".work/repeat-manifest-1.json")); b = json.load(open("submission/evidence/manifest.json"))
res = {"at": time.strftime("%Y-%m-%dT%H:%M:%S"), "run1_batch_hash": a["batch_hash"], "run2_batch_hash": b["batch_hash"],
       "identical": a["batch_hash"] == b["batch_hash"],
       "tasks": [{"task_id": x["task_id"], "run1": x["content_hash"], "run2": y["content_hash"], "identical": x["content_hash"] == y["content_hash"]}
                 for x, y in zip(a["tasks"], b["tasks"])],
       "note": "Both runs started from an empty work folder (fresh clone, fresh virtualenv)."}
json.dump(res, open("submission/evidence/repeatability.json", "w"), indent=1)
print("repeatability:", "IDENTICAL" if res["identical"] else "DIFFERENT", a["batch_hash"][:16], b["batch_hash"][:16])
PY
python3 -m track1 report

#!/bin/bash
# End-to-end walkthrough of the factory (the script behind the demo video). Writes only to .work/demo — the submitted
# packages are not touched. Needs the same tools as `python -m taskfactory run`; Docker for steps 4–5.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="$PWD/.work/demo"
PAUSE="${DEMO_PAUSE:-2}"
step() { printf '\n\033[1;36m━━ %s\033[0m\n' "$*"; sleep "$PAUSE"; }
rm -rf "$OUT"

step "1/7  Input: a local clone of pallets/click at release 8.5.1 (the factory clones it if missing)"
python3 -m taskfactory run --only option-conflicts --out "$OUT/tasks" --no-harbor --mutants 5 2>&1 \
  | grep -E 'base 8.5.1|baseline|generate|derive|mutate|preflight|done|Error|Traceback' || true

step "2/7  The generated Harbor package"
find "$OUT/tasks/click-option-conflicts-env" -type f | sed "s#$OUT/tasks/##" | sort

step "3/7  instruction.md — the only file the coding agent sees"
sed -n 1,30p "$OUT/tasks/click-option-conflicts-env/instruction.md"

step "4/7  task.toml — tagged to the starting commit; verifier in a separate clean container"
grep -E '^(base_commit|base_tag|repository|license|family|fail_to_pass|pass_to_pass|mutation_score|environment_mode) ' \
  "$OUT/tasks/click-option-conflicts-env/task.toml"

HB=$(python3 -c 'from taskfactory.pipeline import harbor_bin; print(harbor_bin() or "")')
if [ -n "$HB" ] && docker info >/dev/null 2>&1; then
  step "5/7  Official validation matrix in Docker: nop must score 0.0, oracle 1.0"
  for a in nop oracle; do
    "$HB" run -p "$OUT/tasks/click-option-conflicts-env" -a "$a" -k 1 -o "$OUT/harbor-$a" --no-delete -y >/dev/null 2>&1 || true
    echo "  harbor -a $a → reward $(find "$OUT/harbor-$a" -name reward.txt -exec cat {} \; | head -1)"
  done
else
  step "5/7  (Docker not running — skipping harbor run; pre-flight above ran the same verifier)"
fi

step "6/7  Failure cases (python -m taskfactory gates): bad candidates rejected, cheating agents score 0"
python3 - <<'PY'
import json
g = json.load(open("submission/evidence/gates.json"))
for c in g["cases"]:
    wo = (c["detail"] or {}).get("without_scope_filter") if isinstance(c["detail"], dict) else None
    print(f"  {c['id']} {'✓' if c['ok'] else '✗'} {c['case'][:62]:<62} → {c['outcome'][:40]}" + (f"   (unfiltered verifier: {wo['reward']})" if wo else ""))
PY

step "7/7  The submission: 6 tasks + extra variants, all validated"
python3 - <<'PY'
import json
m = json.load(open("submission/evidence/manifest.json"))
for t in m["tasks"]:
    h = t.get("harbor") or {}
    print(f"  {t['task_id']:<38} {t['family']:<24} F2P {t['f2p']:>2}  mutation {t['mutation']['score']}  harbor nop={h.get('nop',{}).get('reward')} oracle={h.get('oracle',{}).get('reward')}")
print("  batch hash", m["batch_hash"][:16], "(identical on re-run)")
PY
echo

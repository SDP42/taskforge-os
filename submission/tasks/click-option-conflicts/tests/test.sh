#!/bin/bash
# Verifier (separate, clean container built from environment/Dockerfile = the untouched base commit):
#  1. apply the agent's changes, collected from its container as /logs/artifacts/agent.patch
#  2. restore the original tests and add the hidden feature tests
#  3. run the full suite and write the reward (tests/grade.py)
set -uo pipefail
mkdir -p /logs/verifier
cd /app
if [ -s /logs/artifacts/agent.patch ]; then
  if ! git apply --whitespace=nowarn /logs/artifacts/agent.patch; then
    echo "[taskforge] agent patch does not apply"; echo 0.0 > /logs/verifier/reward.txt; exit 0
  fi
fi
git checkout cf19179e8e2fd54c601378cec9e0d21bb12b6fb1 -- tests >/dev/null 2>&1 || true
cp /tests/test_tf_option_conflicts.py /app/tests/test_tf_option_conflicts.py
python /tests/grade.py || echo 0.0 > /logs/verifier/reward.txt

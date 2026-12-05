#!/bin/bash
# Verifier (separate, clean container built from environment/Dockerfile = the untouched base commit):
#  1. apply the agent's changes, collected from its container as /logs/artifacts/agent.patch — library source only
#     (src/click/*); anything else the agent touched (tests, pytest config, conftest.py, sitecustomize.py) is ignored
#  2. restore the original tests and add the hidden feature tests
#  3. run the full suite and write the reward (tests/grade.py)
# Paths can be overridden (TF_APP_DIR, TF_TESTS_DIR, TF_LOGS_ROOT, TF_PYTHON) so the pipeline's pre-flight check runs
# this exact script outside Docker.
set -uo pipefail
APP="${TF_APP_DIR:-/app}"; TESTS="${TF_TESTS_DIR:-/tests}"; LOGS="${TF_LOGS_ROOT:-/logs}"; PY="${TF_PYTHON:-python}"
export TF_APP_DIR="$APP" TF_TESTS_DIR="$TESTS" TF_LOGS_DIR="$LOGS/verifier"
mkdir -p "$LOGS/verifier"
cd "$APP"
if [ -s "$LOGS/artifacts/agent.patch" ]; then
  if ! git apply --whitespace=nowarn --include='src/click/*' "$LOGS/artifacts/agent.patch"; then
    echo "[taskforge] agent patch does not apply"; echo 0.0 > "$LOGS/verifier/reward.txt"; exit 0
  fi
fi
git checkout cf19179e8e2fd54c601378cec9e0d21bb12b6fb1 -- tests >/dev/null 2>&1 || true
cp "$TESTS/test_tf_completion_deprecated.py" "$APP/tests/test_tf_completion_deprecated.py"
"$PY" "$TESTS/grade.py" || echo 0.0 > "$LOGS/verifier/reward.txt"

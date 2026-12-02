#!/usr/bin/env bash
# Reproduce everything TaskForge OS claims: backend tests, seed-42 repeatability, oracle 100% / null 0%, feature checks
# (Trust Court verdicts, podcast determinism, Private Vault egress block + signed export, doc freshness, flywheel counts),
# frontend build and, with --track1, the Track 1 factory's two-run repeatability.
# Usage: ./reproduce.sh [--quick] [--track1] [--no-tests] [--no-frontend]     Report: docs/reproduce-report.md
set -euo pipefail
cd "$(dirname "$0")/backend"
if [ ! -x .venv/bin/python ]; then
  command -v uv >/dev/null || { echo "uv is required (https://github.com/astral-sh/uv)"; exit 1; }
  uv venv .venv --python 3.12 && uv pip install -p .venv/bin/python -r requirements.txt
fi
export TASKFORGE_OFFLINE=1
exec .venv/bin/python -m app.cli reproduce "$@"

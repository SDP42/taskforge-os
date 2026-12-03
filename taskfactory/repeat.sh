#!/bin/bash
# Repeatability evidence: the whole pipeline twice from an empty work folder; every content hash must match.
set -euo pipefail
cd "$(dirname "$0")/.."
exec python3 -m taskfactory repeat "$@"

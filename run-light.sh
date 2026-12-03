#!/usr/bin/env bash
# Laptop-friendly way to look at TaskForge OS: backend + frontend at low priority, few threads, one Ctrl-C stops both.
#   ./run-light.sh            production build served by `vite preview` (builds once if needed; lightest to browse)
#   ./run-light.sh --dev      Vite dev server instead (hot reload, but transforms every module on first load)
#   ./run-light.sh --rebuild  force a fresh build first
# Open http://localhost:4173/os (preview) or http://localhost:5173/os (dev).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")" && pwd)"
MODE=preview; REBUILD=0
for a in "$@"; do case "$a" in --dev) MODE=dev ;; --rebuild) REBUILD=1 ;; *) echo "unknown option $a"; exit 2 ;; esac; done

pids=()
stop() { trap - INT TERM EXIT; for p in "${pids[@]:-}"; do kill "$p" 2>/dev/null || true; done; wait 2>/dev/null || true; echo "stopped"; }
trap stop INT TERM EXIT

cd "$ROOT/backend"
TASKFORGE_THREADS="${TASKFORGE_THREADS:-4}" nice -n 10 .venv/bin/uvicorn app.main:app --port 8077 --timeout-graceful-shutdown 2 --log-level warning &
pids+=($!)

cd "$ROOT/frontend"
if [ "$MODE" = preview ]; then
  if [ "$REBUILD" = 1 ] || [ ! -f dist/index.html ] || [ -n "$(find src -newer dist/index.html -type f -print -quit)" ]; then
    echo "building the frontend once (low priority)…"
    nice -n 15 npx vite build --logLevel warn
  fi
  nice -n 10 npx vite preview --port 4173 --strictPort &
  pids+=($!)
  echo "TaskForge OS → http://localhost:4173/os   (Ctrl-C stops everything)"
else
  nice -n 10 npx vite --port 5173 --strictPort &
  pids+=($!)
  echo "TaskForge OS → http://localhost:5173/os   (Ctrl-C stops everything)"
fi
wait

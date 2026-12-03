#!/bin/bash
# One-command judge entry point: build the factory image and run a pipeline command inside it.
#   taskfactory/judge.sh run      regenerate + validate all task packages (Harbor nop/oracle in Docker)
#   taskfactory/judge.sh harbor   official validation matrix on the shipped packages only
#   taskfactory/judge.sh gates    failure cases: defective candidates rejected, cheating agents score 0
#   taskfactory/judge.sh sweep    every variant of every blueprint validated, cross-variant behaviour check
#   taskfactory/judge.sh repeat   repeatability: two runs from an empty work folder, hashes compared
#   taskfactory/judge.sh report   rebuild submission/EVIDENCE.md
# Needs only Docker. The repository is mounted at its own absolute path and the Docker socket is shared, so Harbor's
# task containers (siblings of this one) resolve the same paths.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
IMAGE="${TASKFORGE_IMAGE:-taskforge-factory}"
# The pipeline code is mounted live, so the image only needs building once (or after a Dockerfile change:
# TASKFORGE_REBUILD=1). Not rebuilding every call also means no registry round-trip, so it works offline.
if [ -n "${TASKFORGE_REBUILD:-}" ] || ! docker image inspect "$IMAGE" >/dev/null 2>&1; then
  docker build -q -f "$ROOT/taskfactory/docker/Dockerfile" -t "$IMAGE" "$ROOT" >/dev/null
fi
# The bind source is resolved by the Docker daemon, so this is the daemon-side socket path. It is the same on Linux,
# Docker Desktop and Colima, even when the client talks to a different socket on the host.
SOCK="${DOCKER_SOCK:-/var/run/docker.sock}"
CMD="${1:-run}"; shift || true
ARGS=("$CMD")
case "$CMD" in
  run|sweep|gates|repeat) ARGS+=(--work "$ROOT/.work/taskfactory-docker") ;;
  harbor) [ $# -eq 0 ] && ARGS+=("$ROOT/submission/tasks") ;;   # or: judge.sh harbor "$PWD/submission/variants"
esac
exec docker run --rm -t \
  -v "$SOCK:/var/run/docker.sock" \
  -v "$ROOT:$ROOT" -w "$ROOT" \
  -e PYTHONPATH="$ROOT" \
  "$IMAGE" "${ARGS[@]}" "$@"

# TaskForge Track 1 — the factory itself in a standard container (judges: no host Python setup needed).
#   docker build -f taskfactory/docker/Dockerfile -t taskforge-factory .
#   taskfactory/judge.sh run        # or: gates | sweep | harbor | report
# Harbor needs Docker: the host's Docker socket is mounted and the repository is mounted at the SAME absolute path, so
# the task containers Harbor starts see the same files (see taskfactory/judge.sh).
FROM docker:27-cli AS dockercli

FROM python:3.12-slim
# git: clone the starter repository · less: click's own pager tests need it (baseline must be green)
RUN apt-get update \
 && apt-get install -y --no-install-recommends git less ca-certificates \
 && rm -rf /var/lib/apt/lists/*
COPY --from=dockercli /usr/local/bin/docker /usr/local/bin/docker
COPY --from=dockercli /usr/local/libexec/docker/cli-plugins/docker-compose /usr/local/libexec/docker/cli-plugins/docker-compose
RUN pip install --no-cache-dir "uv==0.9.*" "harbor==0.25.*" \
 && harbor --version
ENV PYTHONUNBUFFERED=1 UV_PYTHON_PREFERENCE=only-system
WORKDIR /opt/taskforge
COPY taskfactory ./taskfactory
COPY submission ./submission
RUN git config --global --add safe.directory '*' \
 && git config --global user.email factory@taskforge.local \
 && git config --global user.name "TaskForge factory"
ENTRYPOINT ["python", "-m", "taskfactory"]
CMD ["--help"]

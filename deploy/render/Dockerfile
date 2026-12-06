# TaskForge OS on Render: front end + backend in one service that fits in 512 MB.
# Build context is the repository root:  docker build -f deploy/render/Dockerfile -t taskforge-render .
# The normal project is untouched. This image only adds the light settings in deploy/render/render_app.py.

# ---- 1. the front end, Render profile (only the apps in frontend/src/kernel/profile.ts)
FROM node:22-slim AS web
WORKDIR /src/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
ENV VITE_TASKFORGE_PROFILE=render
RUN npx vite build --logLevel warn

# ---- 2. the backend
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 \
    PYTHONPATH=/srv/backend TASKFORGE_DIST=/srv/frontend/dist
RUN apt-get update && apt-get install -y --no-install-recommends git && rm -rf /var/lib/apt/lists/*
WORKDIR /srv
COPY backend/requirements.txt backend/requirements.txt
# same pins as the full project, minus the test tools (pytest, coverage), which the running service never imports
RUN grep -vE '^(pytest|coverage)==' backend/requirements.txt > /tmp/req.txt \
 && pip install --retries 10 --timeout 60 -r /tmp/req.txt
COPY backend/ backend/
COPY taskfactory/ taskfactory/
COPY submission/ submission/
COPY docs/models/ docs/models/
# documents offered at /downloads
COPY docs/report/TaskForge-Report.pdf docs/report/TaskForge-Technical.pdf docs/report/
COPY docs/TaskForge-Deck.pdf docs/TaskForge-Deck.pptx docs/TaskForge-Idea-Submission.pdf docs/TaskForge-Scenarios.pdf docs/*.md docs/
COPY frontend/package.json frontend/package.json
COPY frontend/public/ frontend/public/
COPY frontend/src/kernel/registry.ts frontend/src/kernel/registry.ts
COPY frontend/src/voice/lines.json frontend/src/voice/lines.json
COPY --from=web /src/frontend/dist frontend/dist
COPY deploy/render/render_app.py deploy/render/render_app.py
RUN useradd -m app && chown -R app /srv
USER app
WORKDIR /srv/backend
EXPOSE 10000
CMD ["sh", "-c", "exec uvicorn --app-dir /srv/deploy/render render_app:app --host 0.0.0.0 --port ${PORT:-10000} --workers 1 --timeout-graceful-shutdown 5 --proxy-headers --forwarded-allow-ips='*'"]

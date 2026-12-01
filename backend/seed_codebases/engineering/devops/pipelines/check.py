"""Schema-based checks for CI workflows, Dockerfiles and docker-compose files.

Works offline with PyYAML only. Mirrors the most common real breakages caught by actionlint / hadolint /
`docker compose config`: unknown `needs`, unquoted versions (3.10 → 3.1), unpinned actions, steps without
`run`/`uses`, Dockerfile instruction order, port mismatches and dangling `depends_on`.
"""
from __future__ import annotations

import re
from pathlib import Path

import yaml


def check_workflow(text: str) -> list[str]:
    try:
        wf = yaml.safe_load(text) or {}
    except yaml.YAMLError as e:
        return [f"YAML error: {e.__class__.__name__}"]
    errs = []
    if "on" not in wf and True not in wf:          # PyYAML reads a bare `on:` key as True
        errs.append("workflow has no `on:` trigger")
    jobs = wf.get("jobs") or {}
    if not jobs:
        errs.append("workflow has no jobs")
    for name, job in jobs.items():
        if not isinstance(job, dict):
            errs.append(f"job `{name}` is not a mapping")
            continue
        if "runs-on" not in job:
            errs.append(f"job `{name}` has no `runs-on`")
        for need in ([job["needs"]] if isinstance(job.get("needs"), str) else job.get("needs") or []):
            if need not in jobs:
                errs.append(f"job `{name}` needs unknown job `{need}`")
        for i, step in enumerate(job.get("steps") or []):
            if "run" not in step and "uses" not in step:
                errs.append(f"job `{name}` step {i + 1} has neither `run` nor `uses`")
            uses = step.get("uses", "")
            if uses and "@" not in uses:
                errs.append(f"job `{name}` step {i + 1} uses `{uses}` without a pinned version")
            for k, v in (step.get("with") or {}).items():
                if k.endswith("-version") and isinstance(v, float):
                    errs.append(f"job `{name}` step {i + 1}: `{k}: {v}` is a number — YAML turns 3.10 into 3.1; quote it")
    return errs


def _instructions(text: str) -> list[tuple[str, str]]:
    out = []
    for line in text.splitlines():
        s = line.strip()
        if s and not s.startswith("#"):
            parts = s.split(None, 1)
            out.append((parts[0].upper(), parts[1] if len(parts) > 1 else ""))
    return out


def check_dockerfile(text: str) -> list[str]:
    ins = _instructions(text)
    errs = []
    if not ins or ins[0][0] != "FROM":
        errs.append("first instruction must be FROM")
    for op, arg in ins:
        if op == "FROM" and (":" not in arg or arg.split(":")[-1].split()[0] == "latest"):
            errs.append(f"base image `{arg}` is not pinned to a version")
    copied: set[str] = set()
    for op, arg in ins:
        if op in ("COPY", "ADD"):
            copied.update(arg.split()[:-1])
        if op == "RUN":
            for req in re.findall(r"-r\s+(\S+)", arg):
                if req not in copied and "." not in copied:
                    errs.append(f"`RUN ... -r {req}` runs before `{req}` is copied into the image")
    if not any(op == "EXPOSE" for op, _ in ins):
        errs.append("no EXPOSE")
    if not any(op in ("CMD", "ENTRYPOINT") for op, _ in ins):
        errs.append("no CMD or ENTRYPOINT")
    return errs


def exposed_ports(text: str) -> set[int]:
    return {int(p.split("/")[0]) for op, arg in _instructions(text) if op == "EXPOSE" for p in arg.split() if p.split("/")[0].isdigit()}


def check_compose(text: str, dockerfile: str | None = None) -> list[str]:
    try:
        c = yaml.safe_load(text) or {}
    except yaml.YAMLError as e:
        return [f"YAML error: {e.__class__.__name__}"]
    errs = []
    svcs = c.get("services") or {}
    if not svcs:
        errs.append("no services")
    for name, s in svcs.items():
        if "image" not in s and "build" not in s:
            errs.append(f"service `{name}` has neither image nor build")
        for dep in s.get("depends_on") or []:
            if dep not in svcs:
                errs.append(f"service `{name}` depends on unknown service `{dep}`")
        for p in s.get("ports") or []:
            if not isinstance(p, str) or not re.fullmatch(r"\d+:\d+", p):
                errs.append(f"service `{name}` port `{p}` must be a quoted \"host:container\" string")
                continue
            container = int(p.split(":")[1])
            if "build" in s and dockerfile is not None and container not in exposed_ports(dockerfile):
                errs.append(f"service `{name}` maps container port {container} but the Dockerfile exposes {sorted(exposed_ports(dockerfile))}")
    return errs


def check_repo(root: str | Path = ".") -> dict[str, list[str]]:
    root = Path(root)
    docker = (root / "ci" / "Dockerfile").read_text()
    return {"ci/workflow.yml": check_workflow((root / "ci" / "workflow.yml").read_text()),
            "ci/Dockerfile": check_dockerfile(docker),
            "ci/docker-compose.yml": check_compose((root / "ci" / "docker-compose.yml").read_text(), docker)}

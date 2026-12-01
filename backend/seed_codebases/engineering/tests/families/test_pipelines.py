"""Pipeline Surgeon: the repo's CI workflow, Dockerfile and compose file must pass every offline check."""
from devops.pipelines.check import check_repo


def test_workflow_is_valid():
    assert check_repo(".")["ci/workflow.yml"] == []


def test_dockerfile_is_valid():
    assert check_repo(".")["ci/Dockerfile"] == []


def test_compose_is_valid():
    assert check_repo(".")["ci/docker-compose.yml"] == []

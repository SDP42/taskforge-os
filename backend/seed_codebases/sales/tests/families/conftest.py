"""Deterministic stress harness for the Flaky Test Doctor family (N15).

Applies only to tests in tests/families/:
* every test starts from random.seed(TF_RUN)  (default 0)  → "unseeded" randomness becomes reproducible per run
* family tests run in REVERSE order unless TF_ORDER=forward → order-dependent tests fail by default
The validation gate reruns family tests 30× with different TF_RUN values and both orders.
"""
import os
import random

import pytest


@pytest.fixture(autouse=True)
def _tf_seed_random():
    random.seed(int(os.environ.get("TF_RUN", "0")))
    yield


def pytest_collection_modifyitems(config, items):
    if os.environ.get("TF_ORDER", "reverse") != "reverse":
        return
    idx = [i for i, it in enumerate(items) if "/families/" in str(it.fspath).replace("\\", "/")]
    fam = [items[i] for i in idx][::-1]
    for i, it in zip(idx, fam):
        items[i] = it

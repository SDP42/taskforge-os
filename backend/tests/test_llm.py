import pytest

from app import llm


def test_licence_gate():
    assert llm.licence("qwen2.5-coder:1.5b") == ("Apache-2.0", True)
    assert llm.licence("llama3.1:8b")[1] is False and llm.licence("gemma3:270m")[1] is False


def test_refuses_non_osi_and_offline(monkeypatch):
    with pytest.raises(RuntimeError, match="licence"):
        llm.chat([{"role": "user", "content": "hi"}], model="llama3.1:8b")
    monkeypatch.setenv("TASKFORGE_OFFLINE", "1")
    with pytest.raises(RuntimeError, match="offline"):
        llm.chat([{"role": "user", "content": "hi"}])
    assert llm.status()["available"] is False


def test_safe_profile_defaults(monkeypatch):
    monkeypatch.delenv("TASKFORGE_LLM_GPU", raising=False)
    p = llm.profile()
    assert p["num_gpu"] == 0 and p["keep_alive"] == 0 and p["num_ctx"] <= 4096

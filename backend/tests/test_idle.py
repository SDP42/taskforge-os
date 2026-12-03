"""The simulation and JARVIS loops run only while a UI is connected to /api/stream (laptop CPU), unless ALWAYS_ON."""
from app import main
from app.api import routes


def test_loops_idle_without_viewers(monkeypatch):
    monkeypatch.setattr(main, "ALWAYS_ON", False)
    monkeypatch.setitem(routes.STREAM_CLIENTS, "n", 0)
    assert main._watched() is False
    monkeypatch.setitem(routes.STREAM_CLIENTS, "n", 1)
    assert main._watched() is True


def test_always_on_override(monkeypatch):
    monkeypatch.setattr(main, "ALWAYS_ON", True)
    monkeypatch.setitem(routes.STREAM_CLIENTS, "n", 0)
    assert main._watched() is True


def test_laptop_friendly_defaults():
    assert main.CYCLE_SECONDS >= 30 and main.SIM_SECONDS >= 5


def test_forecast_cache_and_embed_threads():
    from app.intel import jarvis
    from app.ml import models
    assert jarvis.FORECAST_TTL >= 60 and 1 <= models.EMBED_THREADS <= 4

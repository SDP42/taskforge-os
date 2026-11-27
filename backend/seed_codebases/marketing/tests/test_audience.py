from campaigns.audience import build_utm_url, segment, top_channels


def test_segment():
    assert segment(16, 50) == "restricted"
    assert segment(18, 20) == "champion"
    assert segment(30, 19) == "active"
    assert segment(30, 5) == "active"
    assert segment(30, 4) == "casual"
    assert segment(30, 0) == "dormant"


def test_build_utm_url():
    assert build_utm_url("https://x.io/p", "Google", "CPC", "Black Friday") == (
        "https://x.io/p?utm_source=google&utm_medium=cpc&utm_campaign=black-friday")
    assert build_utm_url("https://x.io/p?a=1", "fb", "social", "q4").startswith("https://x.io/p?a=1&utm_source=fb")


def test_top_channels():
    data = {"email": 900.0, "search": 1200.0, "social": 900.0, "affiliate": 100.0}
    assert top_channels(data) == ["search", "email", "social"]
    assert top_channels(data, 1) == ["search"]

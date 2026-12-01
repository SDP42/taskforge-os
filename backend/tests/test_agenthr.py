from app.factory import agenthr


def test_team_profiles_and_reviews():
    t = agenthr.team()
    ps = t["profiles"]
    assert ps["oracle"]["pass_rate"] == 1.0 and ps["oracle"]["review"]["action"] == "n/a"
    assert ps["null"]["pass_rate"] == 0.0
    agents = [p for s, p in ps.items() if s not in agenthr.ROLES]
    assert agents and all(p["review"]["action"] in {"promote", "keep", "retrain", "retire"} for p in agents)
    best = max(agents, key=lambda p: p["pass_rate"])
    assert best["review"]["action"] in {"promote", "retrain"}
    assert "Performance review" in best["markdown"]
    assert all(not n or "excluded" in n for n in t["excluded"])


def test_zero_pass_agent_is_retired():
    p = {"solver": "x", "pass_rate": 0.0, "attempts": 10, "cost_per_fix_inr": None, "cost_per_attempt_inr": 0.1, "injection_breach_rate": None,
         "trend": [], "weaknesses": [], "strengths": []}
    assert agenthr.review(p, {"x": p})["action"] == "retire"

import copy

from app.factory import passport


def test_issue_and_verify_offline():
    c = passport.issue("Test Holder", demo_solver="oracle")
    assert c["body"]["total"] == 3 and c["body"]["solved"] == 3
    assert all(t["submitted_by"] == "demo:oracle" for t in c["body"]["tasks"])
    v = passport.verify(c)
    assert v["valid"], v["checks"]
    assert passport.load(c["id"])["signature"] == c["signature"]
    assert "<svg" in passport.qr_svg(c["id"])


def test_unsolved_session_is_scored_by_tests():
    c = passport.issue("Null Holder", demo_solver=None)
    assert c["body"]["solved"] == 0                      # starter code fails FAIL_TO_PASS tests
    assert passport.verify(c)["valid"]


def test_tampering_is_detected():
    c = passport.issue("Test Holder", demo_solver="oracle")
    edited = copy.deepcopy(c)
    edited["body"]["holder"] = "Someone Else"
    bad = passport.verify(edited)
    assert not bad["valid"] and any(x["name"] == "signature" and not x["ok"] for x in bad["checks"])

    forged = copy.deepcopy(c)
    forged["body"]["tasks"][0]["content_hash"] = "0" * 64
    assert not passport.verify(forged)["valid"]


def test_unknown_issuer_rejected():
    c = passport.issue("Test Holder", demo_solver="oracle")
    v = passport.verify(c, trusted_key="AAAA")
    assert not v["valid"] and v["checks"][0]["name"] == "issuer key"

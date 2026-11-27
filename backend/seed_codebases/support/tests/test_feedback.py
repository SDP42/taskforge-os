from helpdesk.feedback import csat, dedupe_subjects, nps


def test_nps():
    assert nps([10, 9, 8, 7, 6, 0]) == 0
    assert nps([10, 10, 9, 5]) == 50
    assert nps([]) == 0
    assert nps([9, 7]) == 50
    assert nps([6, 7]) == -50


def test_csat():
    assert csat([5, 4, 3, 2]) == 50.0
    assert csat([4]) == 100.0
    assert csat([]) == 0.0


def test_dedupe_subjects():
    assert dedupe_subjects(["Refund ", "refund", "Login", " LOGIN ", "Other"]) == ["Refund", "Login", "Other"]

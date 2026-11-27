from datetime import date

from guard.policy import failed_login_lockout, mask_secret, password_issues, stale_accounts


def test_password_issues():
    assert password_issues("Str0ng!Passw0rd") == []
    assert password_issues("short") == ["length", "upper", "digit", "symbol"]
    assert password_issues("ALLUPPERCASE123!") == ["lower"]
    assert password_issues("abcdefghijkL1") == ["symbol"]
    assert password_issues("Abcdefghij1!", min_length=12) == []
    assert password_issues("Abcdefghi1!", min_length=12) == ["length"]


def test_stale_accounts():
    today = date(2026, 11, 27)
    logins = {"zed": date(2026, 8, 29), "amy": date(2026, 8, 28), "bob": date(2026, 1, 1)}
    assert stale_accounts(logins, today) == ["amy", "bob"]


def test_lockout():
    assert failed_login_lockout([False] * 5)
    assert not failed_login_lockout([False] * 4)
    assert not failed_login_lockout([False, False, True, False, False, False])
    assert failed_login_lockout([True] + [False] * 5)


def test_mask_secret():
    assert mask_secret("sk_live_12345678") == "************5678"
    assert mask_secret("abcd") == "****"
    assert mask_secret("abcde", visible=2) == "***de"

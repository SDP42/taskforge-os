"""Accessibility Lens: every UI component must pass the offline accessibility rules."""
from roadmap.ui.a11y import check, contrast
from roadmap.ui.components import feature_card, nav_bar, promo_banner, signup_form


def test_contrast_formula():
    assert contrast("#000000", "#ffffff") == 21.0


def test_signup_form_is_accessible():
    assert check(signup_form()) == []


def test_promo_banner_is_accessible():
    assert check(promo_banner("Dark mode ships", "Rolling out to all workspaces this week")) == []


def test_nav_bar_is_accessible():
    assert check(nav_bar(["Now", "Next", "Later"])) == []


def test_feature_card_is_accessible():
    assert check(feature_card("Bulk export", 42)) == []

"""Bharat Line: India-specific formatting and validation."""
from ledger.bharat.india import dedupe_names, format_inr, to_ist, valid_gstin


def test_inr_uses_lakh_crore_grouping():
    assert format_inr(1234567.891) == "₹12,34,567.89"
    assert format_inr(100000) == "₹1,00,000.00"
    assert format_inr(999) == "₹999.00"
    assert format_inr(-1500) == "-₹1,500.00"
    assert format_inr(12345678901) == "₹12,34,56,78,901.00"


def test_ist_display_is_utc_plus_five_thirty():
    assert to_ist("2026-11-27T19:00:00Z") == "28 Nov 2026, 12:30 AM IST"
    assert to_ist("2026-03-29T01:00:00Z") == "29 Mar 2026, 06:30 AM IST"   # no DST shift in India


def test_gstin_format():
    assert valid_gstin("27AAPFU0939F1ZV")
    assert valid_gstin(" 24aabcu9603r1zx ")
    assert not valid_gstin("27AAPFU0939F1AV")      # 14th character must be Z
    assert not valid_gstin("99AAPFU0939F1ZV")      # no such state code
    assert not valid_gstin("27AAPFU0939F1Z")       # too short


def test_devanagari_duplicates_are_merged():
    composed = "क़ान"           # क़ written as क + nukta
    precomposed = "क़ान"              # क़ as the single code point U+0958
    assert dedupe_names([composed, precomposed, "सीता", "सीता "]) == [composed, "सीता"]

"""N20 Bharat Line — India-specific engineering: ₹ lakh/crore formatting, IST, GSTIN format, Indic text normalisation.

The finance codebase ships ledger/bharat/india.py and tests/families/test_bharat.py. Each task plants one classic
India-specific bug. The SAME task is rendered in English, Hindi, Gujarati and Marathi (template translations, no network,
no machine translation) so models can be compared per language: requirements.translations[lang] = {markdown, acceptance}.
Note: translations were written by the tool author from fixed templates and have not been reviewed by native speakers.
"""
from __future__ import annotations

import random

from app.config import DEPARTMENTS
from app.factory.candidate import Candidate

LINE = "bharat"
MODULE = "ledger/bharat/india.py"
LANGS = {"en": "English", "hi": "हिन्दी", "gu": "ગુજરાતી", "mr": "मराठी"}

BUGS = {
    "western-grouping": (
        '''    head, tail = whole[:-3], whole[-3:]
    groups = []
    while len(head) > 2:
        groups.insert(0, head[-2:])
        head = head[:-2]
    if head:
        groups.insert(0, head)
    return f"{sign}₹{','.join(groups + [tail])}.{frac}"''',
        '''    return f"{sign}₹{int(whole):,}.{frac}"''',
        {"en": ("Invoices show ₹1,234,567.89 instead of ₹12,34,567.89 — customers misread the amount.",
                "`format_inr` must use Indian lakh/crore grouping"),
         "hi": ("इनवॉइस में ₹12,34,567.89 की जगह ₹1,234,567.89 दिख रहा है — ग्राहक रकम पढ़ने में उलझ रहे हैं।",
                "`format_inr` को भारतीय लाख/करोड़ समूहन (grouping) इस्तेमाल करना चाहिए"),
         "gu": ("ઇન્વૉઇસમાં ₹12,34,567.89 ને બદલે ₹1,234,567.89 દેખાય છે — ગ્રાહકો રકમ વાંચવામાં ગૂંચવાય છે.",
                "`format_inr` એ ભારતીય લાખ/કરોડ જૂથબંધી (grouping) વાપરવી જોઈએ"),
         "mr": ("इनव्हॉइसवर ₹12,34,567.89 ऐवजी ₹1,234,567.89 दिसते — ग्राहकांना रक्कम वाचताना गोंधळ होतो.",
                "`format_inr` ने भारतीय लाख/कोटी गटबंदी (grouping) वापरली पाहिजे")}),
    "ist-offset": (
        'IST = timezone(timedelta(hours=5, minutes=30), "IST")', 'IST = timezone(timedelta(hours=5), "IST")',
        {"en": ("Order confirmation emails show times exactly 30 minutes early.", "`to_ist` must convert UTC to IST (UTC+05:30, no daylight saving)"),
         "hi": ("ऑर्डर कन्फ़र्मेशन ईमेल में समय ठीक 30 मिनट पहले का दिख रहा है।", "`to_ist` को UTC से IST (UTC+05:30, बिना डेलाइट सेविंग) में बदलना चाहिए"),
         "gu": ("ઑર્ડર કન્ફર્મેશન ઈમેલમાં સમય બરાબર 30 મિનિટ વહેલો દેખાય છે.", "`to_ist` એ UTC ને IST (UTC+05:30, ડેલાઇટ સેવિંગ વગર) માં ફેરવવું જોઈએ"),
         "mr": ("ऑर्डर कन्फर्मेशन ईमेलमध्ये वेळ बरोबर 30 मिनिटे आधीची दिसते.", "`to_ist` ने UTC चे IST (UTC+05:30, डेलाइट सेव्हिंग नाही) मध्ये रूपांतर केले पाहिजे")}),
    "gstin-z": (
        r'[A-Z][1-9A-Z]Z[0-9A-Z]")', r'[A-Z][1-9A-Z][0-9A-Z]{2}")',
        {"en": ("The vendor form accepts GSTINs whose 14th character is not ‘Z’, and the GST portal later rejects them.",
                "`valid_gstin` must require the fixed ‘Z’ as the 14th character"),
         "hi": ("वेंडर फ़ॉर्म ऐसे GSTIN स्वीकार कर लेता है जिनका 14वाँ अक्षर ‘Z’ नहीं है, और बाद में GST पोर्टल उन्हें अस्वीकार कर देता है।",
                "`valid_gstin` को 14वें स्थान पर निश्चित ‘Z’ ज़रूरी करना चाहिए"),
         "gu": ("વેન્ડર ફોર્મ એવા GSTIN સ્વીકારી લે છે જેનો 14મો અક્ષર ‘Z’ નથી, અને પછી GST પોર્ટલ તેને નકારી દે છે.",
                "`valid_gstin` એ 14મા સ્થાને નિશ્ચિત ‘Z’ ફરજિયાત રાખવો જોઈએ"),
         "mr": ("व्हेंडर फॉर्म असे GSTIN स्वीकारतो ज्यांचे 14 वे अक्षर ‘Z’ नाही, आणि नंतर GST पोर्टल ते नाकारते.",
                "`valid_gstin` ने 14 व्या स्थानी निश्चित ‘Z’ आवश्यक ठेवला पाहिजे")}),
    "nfc": (
        '        k = unicodedata.normalize("NFC", n.strip())', "        k = n.strip()",
        {"en": ("The customer list shows the same Hindi name twice; they look identical on screen.",
                "`dedupe_names` must treat canonically equivalent Unicode strings as the same name"),
         "hi": ("ग्राहक सूची में एक ही हिंदी नाम दो बार दिख रहा है; स्क्रीन पर दोनों बिल्कुल एक जैसे लगते हैं।",
                "`dedupe_names` को कैनोनिकली समान यूनिकोड स्ट्रिंग को एक ही नाम मानना चाहिए"),
         "gu": ("ગ્રાહક યાદીમાં એક જ હિન્દી નામ બે વાર દેખાય છે; સ્ક્રીન પર બંને એકસરખા લાગે છે.",
                "`dedupe_names` એ કેનોનિકલી સમાન યુનિકોડ સ્ટ્રિંગને એક જ નામ ગણવું જોઈએ"),
         "mr": ("ग्राहक यादीत एकच हिंदी नाव दोनदा दिसते; स्क्रीनवर दोन्ही अगदी सारखी दिसतात.",
                "`dedupe_names` ने कॅनॉनिकली समान युनिकोड स्ट्रिंग एकच नाव मानली पाहिजे")}),
}
COMMON = {"en": ("The helpers live in `{m}`; the tests in `tests/families/test_bharat.py` describe the expected behaviour.", "All existing tests pass"),
          "hi": ("हेल्पर फ़ंक्शन `{m}` में हैं; अपेक्षित व्यवहार `tests/families/test_bharat.py` के टेस्ट में लिखा है।", "सभी मौजूदा टेस्ट पास होने चाहिए"),
          "gu": ("હેલ્પર ફંક્શન `{m}` માં છે; અપેક્ષિત વર્તન `tests/families/test_bharat.py` ના ટેસ્ટમાં લખેલું છે.", "બધા હાલના ટેસ્ટ પાસ થવા જોઈએ"),
          "mr": ("हेल्पर फंक्शन `{m}` मध्ये आहेत; अपेक्षित वर्तन `tests/families/test_bharat.py` मधील टेस्टमध्ये लिहिले आहे.", "सर्व विद्यमान टेस्ट पास झाल्या पाहिजेत")}
TITLES = {"western-grouping": "₹ amounts use western grouping instead of lakh/crore", "ist-offset": "IST shown 30 minutes early",
          "gstin-z": "GSTIN check accepts a missing ‘Z’", "nfc": "Same Hindi name appears twice (Unicode normalisation)"}


def _translations(kind: str) -> dict:
    out = {}
    for lang, (symptom, rule) in BUGS[kind][2].items():
        tail, all_pass = COMMON[lang]
        md = f"{symptom}\n\n{tail.format(m=MODULE)}\n\n" + "\n".join(f"- [ ] {a}" for a in (rule, all_pass))
        out[lang] = {"markdown": md, "acceptance": [rule, all_pass], "language": LANGS[lang]}
    return out


def candidates(seed: int = 42) -> list[Candidate]:
    orig = (DEPARTMENTS["finance"].root / MODULE).read_text(encoding="utf-8")
    kinds = sorted(BUGS)
    random.Random(f"bharat:{seed}").shuffle(kinds)
    out = []
    for kind in kinds:
        good, bad, tr = BUGS[kind]
        assert good in orig, kind
        en_symptom, en_rule = tr["en"]
        out.append(Candidate(department="finance", line=LINE, kind=kind, title=f"Bharat: {TITLES[kind]}", target_files=[MODULE],
                             target_symbol=kind, starter_files={MODULE: orig.replace(good, bad, 1)}, solution_files={MODULE: orig},
                             skills=["i18n", "india", "unicode" if kind == "nfc" else "dates" if kind == "ist-offset" else "formatting"],
                             context={"body": f"{en_symptom}\n\n{COMMON['en'][0].format(m=MODULE)}", "acceptance": [en_rule, "All existing tests pass"],
                                      "translations": _translations(kind), "complexity": 2, "loc": len(orig.splitlines())},
                             params={"seed": seed, "kind": kind}))
    return out


def extra_check(task: dict) -> tuple[bool, str]:
    tr = task["requirements"].get("translations") or {}
    missing = [lang for lang in LANGS if not tr.get(lang, {}).get("markdown")]
    if missing:
        return False, f"missing translations: {missing}"
    return True, f"requirements rendered in {', '.join(LANGS.values())}"

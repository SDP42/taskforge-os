"""Measure pre-trained vs baseline models on small labelled sets. Run: python -m app.ml.evaluate"""
from __future__ import annotations

import json

from app.config import DATA_DIR

INTENT_TEST = [("give me today's summary", "status"), ("how is the company doing right now", "status"),
               ("anything unusual happening?", "anomalies"), ("show me the incidents", "anomalies"),
               ("what will orders look like tomorrow", "forecast"), ("predict support load", "forecast"),
               ("what actions do you suggest", "recommend"), ("how should we respond", "recommend"),
               ("which items need my sign-off", "approvals"), ("anything waiting for me to approve", "approvals"),
               ("create new coding challenges", "generate"), ("forge a batch of tasks", "generate"),
               ("benchmark the model", "evaluate"), ("how good is the AI at these tasks", "evaluate"),
               ("will it rain in mumbai", "weather"), ("what's the temperature outside", "weather"),
               ("latest headlines about retail", "news"), ("what is the market mood", "news")]
SENT_TEST = [("Festive demand surge lifts online retail orders", 1), ("Record sales as shoppers return", 1),
             ("Strong quarter beats expectations", 1), ("Storm warning disrupts logistics corridors", -1),
             ("Cloud outage hits payment gateways", -1), ("Layoffs announced amid slowing demand", -1),
             ("Retailers struggle as inflation bites", -1), ("Shoppers delighted by smooth delivery", 1),
             ("Company faces lawsuit over data leak", -1), ("New store opening draws huge crowds", 1)]


def main() -> None:
    from app.intel import signals
    from app.intel.jarvis import Jarvis
    from app.ml import models

    j = Jarvis(history_hours=24 * 8)
    pre = sum(j.classify(q)[0] == y for q, y in INTENT_TEST) / len(INTENT_TEST)
    j._intent_emb = None
    base = sum(j.classify(q)[0] == y for q, y in INTENT_TEST) / len(INTENT_TEST)

    def lex(t):
        words = {w.strip(".,").lower() for w in t.split()}
        p, n = len(words & signals.POSITIVE), len(words & signals.NEGATIVE)
        return 0 if p == n else (1 if p > n else -1)
    sent_pre = sum((1 if (models.sentiment(t) or 0) > 0.05 else -1 if (models.sentiment(t) or 0) < -0.05 else 0) == y for t, y in SENT_TEST) / len(SENT_TEST)
    sent_base = sum(lex(t) == y for t, y in SENT_TEST) / len(SENT_TEST)
    out = {"intent_accuracy": {"bge-small (pre-trained)": round(pre, 3), "char-tfidf (baseline)": round(base, 3), "n": len(INTENT_TEST)},
           "sentiment_accuracy": {"vader (pre-trained)": round(sent_pre, 3), "lexicon (baseline)": round(sent_base, 3), "n": len(SENT_TEST)},
           "models": models.status()}
    (DATA_DIR / "pretrained_eval.json").write_text(json.dumps(out, indent=2), encoding="utf-8", newline="\n")
    print(json.dumps(out, indent=2))


if __name__ == "__main__":
    main()

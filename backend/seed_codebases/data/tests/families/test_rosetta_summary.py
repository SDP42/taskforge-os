"""Legacy Rosetta: golden-master (characterisation) tests + modern-idiom checks for analytics/reports/summary.py."""
import ast
from pathlib import Path

from analytics.reports.summary import kpi_line, top_movers, weekly_digest

ROWS = [{"metric": "revenue", "this_week": 298.21, "last_week": 144.26}, {"metric": "orders", "this_week": 589.33, "last_week": 74.47}, {"metric": "aov", "this_week": 486.93, "last_week": 335.46}, {"metric": "refunds", "this_week": 61.62, "last_week": 461.62}, {"metric": "nps", "this_week": 43.37, "last_week": 395.94}, {"metric": "tickets", "this_week": 72.17, "last_week": 90.73}, {"metric": "churn", "this_week": 387.82, "last_week": 745.9}, {"metric": "signups", "this_week": 120.18, "last_week": 208.68}, {"metric": "flat", "this_week": 50.0, "last_week": 50.0}, {"metric": "new", "this_week": 12.0, "last_week": 0}]
GOLDEN = {"kpi": [[["Revenue", 1234.5, " ₹L"], "Revenue: 1234.50 ₹L"], [["NPS", 42, ""], "NPS: 42.00"], [["Churn", 0.0349, "%"], "Churn: 0.03%"]], "digest": ["revenue         298.2 ▲ 153.9", "orders          589.3 ▲ 514.9", "aov             486.9 ▲ 151.5", "refunds          61.6 ▼ 400.0", "nps              43.4 ▼ 352.6", "tickets          72.2 ▼ 18.6", "churn           387.8 ▼ 358.1", "signups         120.2 ▼ 88.5", "flat             50.0 ■ 0.0", "new              12.0 ▲ 12.0"], "movers": ["new (+1200%)", "orders (+691%)", "revenue (+107%)", "nps (-89%)"]}
SRC = Path("analytics/reports/summary.py").read_text()


def test_kpi_line_matches_recorded_output():
    for args, out in GOLDEN["kpi"]:
        assert kpi_line(*args) == out


def test_weekly_digest_matches_recorded_output():
    assert weekly_digest(ROWS) == GOLDEN["digest"]


def test_top_movers_matches_recorded_output():
    assert top_movers(ROWS, 4) == GOLDEN["movers"]


def test_no_percent_string_formatting():
    bad = [n.lineno for n in ast.walk(ast.parse(SRC))
           if isinstance(n, ast.BinOp) and isinstance(n.op, ast.Mod) and isinstance(n.left, ast.Constant) and isinstance(n.left.value, str)]
    assert bad == [], f"%-formatting on lines {bad} — use f-strings"


def test_no_index_based_loops():
    bad = [n.lineno for n in ast.walk(ast.parse(SRC))
           if isinstance(n, ast.For) and isinstance(n.iter, ast.Call) and getattr(n.iter.func, "id", "") == "range"
           and n.iter.args and isinstance(n.iter.args[0], ast.Call) and getattr(n.iter.args[0].func, "id", "") == "len"]
    assert bad == [], f"range(len(...)) loops on lines {bad} — iterate directly"

"""Business calendar agent — Indian + international festivals, retail moments and statutory dates.

Each event carries KPI impact multipliers (applied to live telemetry while the event window is active), a lead time
for preparation, and a department playbook. Movable-festival dates are best-known estimates for 2026-27 and are
flagged `approx=True`; verify against an official panchang / government holiday list before production use.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass, field
from datetime import date, timedelta


@dataclass
class BizEvent:
    key: str
    name: str
    start: date
    days: int
    region: str                     # IN | GLOBAL | US | CN | IN-South …
    category: str                   # festival | retail | national | statutory | season | sport
    impacts: dict[str, float]       # metric → multiplier during the window
    lead_days: int = 14
    playbook: dict[str, str] = field(default_factory=dict)
    approx: bool = False

    @property
    def end(self) -> date:
        return self.start + timedelta(days=self.days - 1)

    def to_dict(self, today: date) -> dict:
        d = asdict(self)
        d["start"], d["end"] = self.start.isoformat(), self.end.isoformat()
        d["days_until"] = (self.start - today).days
        d["active"] = self.start <= today <= self.end
        d["phase"] = "live" if d["active"] else "prep" if 0 < d["days_until"] <= self.lead_days else "upcoming" if d["days_until"] > 0 else "past"
        return d


SALE = {"orders_per_hour": 2.1, "revenue_per_hour": 2.3, "tickets_per_hour": 1.5, "stockouts": 1.9,
        "ad_spend_per_hour": 1.7, "late_deliveries_pct": 1.4, "cart_abandon_pct": 1.1, "conversion_rate_pct": 1.35}
GIFTING = {"orders_per_hour": 1.6, "revenue_per_hour": 1.7, "stockouts": 1.4, "ad_spend_per_hour": 1.4, "conversion_rate_pct": 1.2}
HOLIDAY = {"orders_per_hour": 1.25, "overtime_hours": 0.6, "tickets_per_hour": 0.8, "energy_kwh": 0.7, "deploy_failure_pct": 0.5}
STATUTORY = {"overdue_invoices": 1.4, "overtime_hours": 1.5, "contracts_pending": 1.3, "cash_in_per_hour": 1.3}

PB_SALE = {"marketing": "Launch themed campaign + promo code; shift budget to top ROAS channels",
           "sales": "Bundle offers, raise loyalty multipliers, prep tiered pricing",
           "operations": "Pre-stock A-class SKUs, add carrier capacity", "hr": "Approve temp staff + overtime rota",
           "support": "Publish FAQ macros, add overflow queue", "engineering": "Code-freeze 48h before, load-test checkout",
           "finance": "Approve promo margin floor, watch cash-in", "security": "Raise bot & fraud defences"}


def _ev(key, name, y, m, d, days, region, cat, impacts, lead=14, pb=None, approx=False):
    return BizEvent(key, name, date(y, m, d), days, region, cat, impacts, lead, pb or {}, approx)


def calendar(year: int) -> list[BizEvent]:
    fixed = [
        _ev("new_year", "New Year", year, 1, 1, 1, "GLOBAL", "national", HOLIDAY, 10),
        _ev("makar_sankranti", "Makar Sankranti / Pongal", year, 1, 14, 3, "IN", "festival", GIFTING, 10,
            {"marketing": "Regional harvest-festival creatives (TN, KA, GJ)"}),
        _ev("republic_day", "Republic Day sale", year, 1, 24, 3, "IN", "retail", SALE, 21, PB_SALE),
        _ev("valentines", "Valentine's Day", year, 2, 14, 1, "GLOBAL", "retail", GIFTING, 14,
            {"marketing": "Gifting bundles + express delivery upsell", "operations": "Same-day slots"}),
        _ev("fy_end", "Financial year close (India)", year, 3, 25, 7, "IN", "statutory", STATUTORY, 21,
            {"finance": "Close books, chase receivables, Form 16 prep", "legal": "Renew expiring contracts", "hr": "Appraisal cycle"}),
        _ev("independence_day", "Independence Day sale", year, 8, 13, 3, "IN", "retail", SALE, 21, PB_SALE),
        _ev("gandhi_jayanti", "Gandhi Jayanti", year, 10, 2, 1, "IN", "national", HOLIDAY, 7),
        _ev("singles_day", "Singles' Day 11.11", year, 11, 11, 1, "CN", "retail", SALE, 21, PB_SALE),
        _ev("christmas", "Christmas & year-end", year, 12, 20, 7, "GLOBAL", "festival", {**GIFTING, "overtime_hours": 0.7}, 21,
            {"marketing": "Year-end gifting + clearance", "hr": "Holiday leave cover"}),
    ]
    # GST returns: 20th of every month
    fixed += [_ev(f"gst_{m}", f"GSTR-3B filing ({date(year, m, 1):%b})", year, m, 18, 3, "IN", "statutory",
                  {"overdue_invoices": 1.2, "overtime_hours": 1.15}, 5, {"finance": "Reconcile input tax credit, file GSTR-3B"})
              for m in range(1, 13)]
    movable = {
        2026: [
            _ev("holi", "Holi", 2026, 3, 3, 2, "IN", "festival", {**GIFTING, "late_deliveries_pct": 1.3}, 14, approx=True),
            _ev("eid_fitr", "Eid al-Fitr", 2026, 3, 20, 2, "IN", "festival", GIFTING, 14, approx=True),
            _ev("t20_wc", "ICC Men's T20 World Cup (IN/SL)", 2026, 2, 7, 30, "IN", "sport",
                {"ad_ctr_pct": 1.2, "ad_spend_per_hour": 1.35, "social_mentions": 1.8, "orders_per_hour": 1.1}, 21,
                {"marketing": "Match-day creatives, second-screen ads", "sales": "Team-merch bundles"}),
            _ev("fifa_wc", "FIFA World Cup (US/CA/MX)", 2026, 6, 11, 39, "GLOBAL", "sport",
                {"social_mentions": 1.5, "ad_ctr_pct": 1.1, "orders_per_hour": 0.95, "energy_kwh": 1.05}, 21,
                {"marketing": "Late-night IST match moments", "hr": "Flexible shifts on knockout nights"}),
            _ev("commonwealth", "Commonwealth Games", 2026, 7, 23, 11, "GLOBAL", "sport", {"social_mentions": 1.2}, 14),
            _ev("asian_games", "Asian Games (Aichi-Nagoya)", 2026, 9, 19, 16, "GLOBAL", "sport", {"social_mentions": 1.25, "ad_ctr_pct": 1.08}, 14),
            _ev("ipl", "IPL season", 2026, 3, 26, 60, "IN", "sport", {"ad_ctr_pct": 1.15, "ad_spend_per_hour": 1.3}, 21,
                {"marketing": "Match-day moment marketing, CTV bursts"}, approx=True),
            _ev("monsoon", "Monsoon season", 2026, 6, 10, 100, "IN", "season", {"late_deliveries_pct": 1.35, "tickets_per_hour": 1.1}, 21,
                {"operations": "Waterproof packaging, carrier SLAs", "support": "Delay-notification macros"}),
            _ev("raksha_bandhan", "Raksha Bandhan", 2026, 8, 28, 1, "IN", "festival", GIFTING, 14, approx=True),
            _ev("onam", "Onam", 2026, 8, 26, 3, "IN-South", "festival", GIFTING, 14, approx=True),
            _ev("ganesh_chaturthi", "Ganesh Chaturthi", 2026, 9, 14, 3, "IN", "festival", GIFTING, 14, approx=True),
            _ev("navratri", "Navratri", 2026, 10, 11, 9, "IN", "festival", GIFTING, 21, approx=True),
            _ev("big_festive_sale", "Big festive e-commerce sale", 2026, 10, 3, 7, "IN", "retail", SALE, 30, PB_SALE, approx=True),
            _ev("diwali", "Diwali", 2026, 11, 8, 5, "IN", "festival", {**SALE, "orders_per_hour": 2.4}, 30, PB_SALE, approx=True),
            _ev("black_friday", "Black Friday", 2026, 11, 27, 1, "GLOBAL", "retail", SALE, 21, PB_SALE),
            _ev("cyber_monday", "Cyber Monday", 2026, 11, 30, 1, "GLOBAL", "retail", SALE, 21, PB_SALE),
        ],
        2027: [
            _ev("cny", "Lunar New Year", 2027, 2, 6, 3, "CN", "festival", GIFTING, 21, approx=True),
            _ev("holi", "Holi", 2027, 3, 22, 2, "IN", "festival", GIFTING, 14, approx=True),
            _ev("aus_open", "Australian Open", 2027, 1, 17, 14, "GLOBAL", "sport", {"social_mentions": 1.1}, 7, approx=True),
            _ev("super_bowl", "Super Bowl", 2027, 2, 14, 1, "US", "sport", {"ad_spend_per_hour": 1.3, "social_mentions": 1.3}, 14, approx=True),
            _ev("ipl", "IPL season", 2027, 3, 20, 60, "IN", "sport", {"ad_ctr_pct": 1.15, "ad_spend_per_hour": 1.3, "social_mentions": 1.6}, 21,
                {"marketing": "Match-day moment marketing, CTV bursts", "sales": "Fantasy-league tie-in offers"}, approx=True),
            _ev("ucl_final", "UEFA Champions League final", 2027, 5, 29, 1, "GLOBAL", "sport", {"social_mentions": 1.2}, 7, approx=True),
            _ev("wimbledon", "Wimbledon", 2027, 6, 28, 14, "GLOBAL", "sport", {"social_mentions": 1.1}, 7, approx=True),
            _ev("odi_wc", "ICC Cricket World Cup (ODI, South Africa)", 2027, 10, 9, 45, "GLOBAL", "sport",
                {"ad_ctr_pct": 1.2, "ad_spend_per_hour": 1.35, "social_mentions": 1.9, "orders_per_hour": 1.08}, 30,
                {"marketing": "Always-on cricket content + match-day promos", "operations": "Pre-stock TVs, jerseys, snacks"}, approx=True),
            _ev("eid_fitr", "Eid al-Fitr", 2027, 3, 10, 2, "IN", "festival", GIFTING, 14, approx=True),
            _ev("diwali", "Diwali", 2027, 10, 29, 5, "IN", "festival", {**SALE, "orders_per_hour": 2.4}, 30, PB_SALE, approx=True),
            _ev("black_friday", "Black Friday", 2027, 11, 26, 1, "GLOBAL", "retail", SALE, 21, PB_SALE),
        ],
    }
    return sorted(fixed + movable.get(year, []), key=lambda e: e.start)


def upcoming(today: date | None = None, horizon_days: int = 75) -> list[dict]:
    today = today or date.today()
    events = calendar(today.year) + calendar(today.year + 1)
    out = [e.to_dict(today) for e in events if e.end >= today and (e.start - today).days <= horizon_days]
    return sorted(out, key=lambda e: e["start"])


def active_multipliers(today: date | None = None) -> tuple[dict[str, float], list[str]]:
    """Combined KPI multipliers of all events live today."""
    mult: dict[str, float] = {}
    names = []
    for e in upcoming(today, 0):
        if e["active"]:
            names.append(e["name"])
            for k, v in e["impacts"].items():
                mult[k] = mult.get(k, 1.0) * v
    return mult, names

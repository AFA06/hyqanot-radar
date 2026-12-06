"""Detection rules and threat score (team plan section 5, plus the frontend's agreed rules).

Pure functions, no database. The threat score is a transparent prioritisation indicator
(0-100), not a probability. With real data it can be calibrated or replaced by a model.

Agreed additions to section 5 (see frontend/docs/CONTRACT_NOTES.md):
- One alert per (route, competitor); type priority new_entrant > capacity_cut >
  capacity_increase > price_drop.
- P1: a new entrant's capacity_part is 40 (the cap), since a % change from 0 is undefined.
- share_part only when HY's seat share fell; capacity_part only when frequency rose;
  price_part only when the fare fell.
- The score is computed from metrics rounded to 1 decimal, then rounded half-up.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass

from app.core.numbers import js_round, round1

BASELINE_WEEKS = 4
CAPACITY_INCREASE_PCT = 20
CAPACITY_INCREASE_ABS = 3
CAPACITY_CUT_PCT = 20
PRICE_DROP_PCT = 10
CAPACITY_WEIGHT, CAPACITY_CAP = 1.0, 40
PRICE_WEIGHT, PRICE_CAP = 1.5, 30
SHARE_WEIGHT, SHARE_CAP = 2, 20
EVENT_POINTS, EVENT_WINDOW_DAYS = 10, 14
HIGH_THRESHOLD, MEDIUM_THRESHOLD = 70, 40
NEW_ENTRANT_CAPACITY_PART = 40


def pct_change(before: float | None, after: float | None) -> float | None:
    """Percentage change, 1 decimal. None when the baseline is 0 or unknown (no division by zero)."""
    if before is None or after is None or before == 0:
        return None
    return round1((after - before) / before * 100)


@dataclass(frozen=True)
class Metrics:
    flights_before: float | None
    flights_after: int | None
    flights_change_pct: float | None
    fare_before_usd: float | None
    fare_after_usd: float | None
    fare_change_pct: float | None
    hy_capacity_share_before_pct: float | None
    hy_capacity_share_after_pct: float | None

    def as_dict(self) -> dict:
        return asdict(self)


@dataclass(frozen=True)
class Components:
    capacity_part: float
    price_part: float
    share_part: float
    event_part: int

    def as_dict(self) -> dict:
        return asdict(self)


@dataclass(frozen=True)
class Evaluation:
    type: str | None  # None: no rule fired, no alert
    severity: str | None
    threat_score: int | None
    metrics: Metrics
    components: Components


def evaluate(
    flights_before: float | None,
    flights_after: int | None,
    fare_before_usd: float | None,
    fare_after_usd: float | None,
    share_before_pct: float | None,
    share_after_pct: float | None,
    has_recent_event: bool,
) -> Evaluation:
    fb, fa = flights_before, flights_after
    flights_pct = pct_change(fb, fa)
    fare_pct = pct_change(fare_before_usd, fare_after_usd)
    metrics = Metrics(fb, fa, flights_pct, fare_before_usd, fare_after_usd, fare_pct, share_before_pct, share_after_pct)

    is_new_entrant = fb == 0 and fa is not None and fa > 0
    is_increase = (
        not is_new_entrant
        and fb is not None
        and fa is not None
        and ((flights_pct is not None and flights_pct >= CAPACITY_INCREASE_PCT) or fa - fb >= CAPACITY_INCREASE_ABS)
    )
    is_cut = flights_pct is not None and flights_pct <= -CAPACITY_CUT_PCT
    is_price_drop = fare_pct is not None and fare_pct <= -PRICE_DROP_PCT

    capacity_part = 0.0
    if is_new_entrant:
        capacity_part = NEW_ENTRANT_CAPACITY_PART
    elif flights_pct is not None and flights_pct > 0:
        capacity_part = min(CAPACITY_CAP, flights_pct * CAPACITY_WEIGHT)
    price_part = min(PRICE_CAP, abs(fare_pct) * PRICE_WEIGHT) if fare_pct is not None and fare_pct < 0 else 0.0
    share_loss = share_before_pct - share_after_pct if share_before_pct is not None and share_after_pct is not None else 0
    share_part = min(SHARE_CAP, share_loss * SHARE_WEIGHT) if share_loss > 0 else 0.0
    event_part = EVENT_POINTS if has_recent_event else 0
    components = Components(round1(capacity_part), round1(price_part), round1(share_part), event_part)

    if is_new_entrant:
        kind = "new_entrant"
    elif is_cut:
        kind = "capacity_cut"
    elif is_increase:
        kind = "capacity_increase"
    elif is_price_drop:
        kind = "price_drop"
    else:
        return Evaluation(None, None, None, metrics, components)

    score = js_round(capacity_part + price_part + share_part + event_part)
    if kind == "capacity_cut":
        severity = "opportunity"
    elif score >= HIGH_THRESHOLD:
        severity = "high"
    elif score >= MEDIUM_THRESHOLD:
        severity = "medium"
    else:
        severity = "low"
    return Evaluation(kind, severity, score, metrics, components)

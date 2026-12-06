"""Change detection: compares the latest week with the 4-week baseline for every
(route, competitor) pair, scores it, and writes the alerts table.

Re-running is idempotent. An alert's id is its pair's id. If a pair's alert type and
metrics are unchanged, the alert keeps its decision. If they changed (an analyst scenario
edited the data), the alert is recomputed and reopened as "new": the earlier decision was
made on different facts. If no rule fires any more, the alert is removed.
"""

from __future__ import annotations

import json
import sqlite3
from datetime import date, timedelta

from app.core.config import DEMO_NOW
from app.core.db import read_meta
from app.core.numbers import clean, round1
from app.services.dataset import Dataset, load
from app.services.generator import OWN_CARRIER
from app.services.scoring import EVENT_WINDOW_DAYS, Evaluation, evaluate
from app.services.templates import explain, recommend


def reference_date(conn: sqlite3.Connection) -> date:
    """The day the event-recency window ends: meta `as_of` (imported data) or the demo clock."""
    as_of = read_meta(conn).get("as_of")
    return date.fromisoformat(as_of) if as_of else DEMO_NOW.date()


def _has_recent_event(ds: Dataset, route_id: str, airline: str, today: date | None = None) -> bool:
    today = today or DEMO_NOW.date()
    earliest = today - timedelta(days=EVENT_WINDOW_DAYS)
    return any(
        e["route_id"] == route_id
        and e["airline_code"] == airline
        and earliest <= date.fromisoformat(e["date"]) <= today
        for e in ds.events
    )


def evaluate_pair(ds: Dataset, route_id: str, airline: str, today: date | None = None) -> Evaluation:
    flights = [(r.flights_per_week if (r := ds.get(route_id, airline, w)) else 0) for w in ds.baseline]
    fares = [r.min_fare_usd for w in ds.baseline if (r := ds.get(route_id, airline, w)) and r.min_fare_usd is not None]
    latest = ds.get(route_id, airline, ds.latest)
    return evaluate(
        flights_before=clean(round1(sum(flights) / len(flights))) if flights else None,
        flights_after=latest.flights_per_week if latest else 0,
        fare_before_usd=clean(round1(sum(fares) / len(fares))) if fares else None,
        fare_after_usd=latest.min_fare_usd if latest else None,
        share_before_pct=ds.seat_share(route_id, ds.baseline),
        share_after_pct=ds.seat_share(route_id, [ds.latest]),
        has_recent_event=_has_recent_event(ds, route_id, airline, today),
    )


def _ensure_pairs(conn: sqlite3.Connection, ds: Dataset) -> list[sqlite3.Row]:
    """Give any (route, competitor) without an id the next one, so existing ids never move."""
    known = {(p["route_id"], p["airline_code"]) for p in conn.execute("SELECT * FROM pairs")}
    for route in ds.routes:
        for code in ds.carriers_on(route["id"]):
            if code != OWN_CARRIER and (route["id"], code) not in known:
                conn.execute("INSERT INTO pairs(route_id, airline_code) VALUES (?, ?)", (route["id"], code))
    return conn.execute("SELECT * FROM pairs ORDER BY id").fetchall()


def run_detection(conn: sqlite3.Connection, created_at: str | None = None) -> None:
    created_at = created_at or DEMO_NOW.isoformat()
    ds = load(conn)
    today = reference_date(conn)
    for pair in _ensure_pairs(conn, ds):
        pid, route_id, airline = pair["id"], pair["route_id"], pair["airline_code"]
        ev = evaluate_pair(ds, route_id, airline, today)
        existing = conn.execute("SELECT * FROM alerts WHERE id = ?", (pid,)).fetchone()
        if ev.type is None:
            if existing:
                conn.execute("DELETE FROM alerts WHERE id = ?", (pid,))
            continue

        metrics_json = json.dumps(ev.metrics.as_dict(), sort_keys=True)
        name = ds.airline_name(airline)
        values = dict(
            week_start=ds.latest,
            route_id=route_id,
            airline_code=airline,
            type=ev.type,
            severity=ev.severity,
            threat_score=ev.threat_score,
            metrics_json=metrics_json,
            score_components_json=json.dumps(ev.components.as_dict(), sort_keys=True),
            explanation=explain(ev.type, ev.metrics.as_dict(), name, route_id),
            recommendation=recommend(ev.type, ev.severity, name, route_id),
            explanation_mode="fallback",
        )
        unchanged = (
            existing is not None
            and existing["type"] == ev.type
            and existing["metrics_json"] == metrics_json
            and existing["week_start"] == ds.latest
        )
        if unchanged:
            continue  # same facts: keep the alert and its decision as they are
        if existing:
            sets = ", ".join(f"{k} = :{k}" for k in values)
            conn.execute(
                f"UPDATE alerts SET {sets}, created_at = :created_at, status = 'new',"
                " decided_by = NULL, decided_at = NULL, note = NULL WHERE id = :id",
                {**values, "created_at": created_at, "id": pid},
            )
        else:
            cols = ", ".join(["id", "created_at", *values])
            params = ", ".join([":id", ":created_at", *(f":{k}" for k in values)])
            conn.execute(f"INSERT INTO alerts({cols}) VALUES ({params})", {**values, "created_at": created_at, "id": pid})

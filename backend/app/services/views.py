"""Builds the exact JSON shapes of the API contract (team plan section 4 and
frontend/docs/CONTRACT_NOTES.md). Unknown values are None (null), never 0 or "".
"""

from __future__ import annotations

import json
import sqlite3

from app.core.config import DEMO_NOW
from app.core.db import read_meta
from app.core.numbers import clean
from app.services.dataset import Dataset, load
from app.services.generator import OWN_CARRIER

SEVERITY_RANK = {"high": 3, "medium": 2, "opportunity": 1, "low": 0}


def _clean_dict(d: dict) -> dict:
    return {k: clean(v) for k, v in d.items()}


def alert_json(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "route_id": row["route_id"],
        "airline_code": row["airline_code"],
        "type": row["type"],
        "severity": row["severity"],
        "threat_score": row["threat_score"],
        "metrics": _clean_dict(json.loads(row["metrics_json"])),
        "score_components": _clean_dict(json.loads(row["score_components_json"])),
        "explanation": row["explanation"],
        "explanation_mode": row["explanation_mode"],
        "recommendation": row["recommendation"],
        "status": row["status"],
        "created_at": row["created_at"],
        "decided_by": row["decided_by"],
        "decided_at": row["decided_at"],
        "note": row["note"],
    }


def alerts(conn: sqlite3.Connection, status: str | None = None, route_id: str | None = None) -> list[dict]:
    sql, params = "SELECT * FROM alerts WHERE 1 = 1", []
    if status:
        sql += " AND status = ?"
        params.append(status)
    if route_id:
        sql += " AND route_id = ?"
        params.append(route_id)
    sql += " ORDER BY threat_score DESC, id ASC"
    return [alert_json(r) for r in conn.execute(sql, params)]


def alert(conn: sqlite3.Connection, alert_id: int) -> dict | None:
    row = conn.execute("SELECT * FROM alerts WHERE id = ?", (alert_id,)).fetchone()
    return alert_json(row) if row else None


def event_json(row: sqlite3.Row) -> dict:
    return {k: row[k] for k in
            ("id", "date", "airline_code", "route_id", "type", "title", "summary", "source_name", "source_url")}


def events(conn: sqlite3.Connection, route_id: str | None = None, limit: int = 20) -> list[dict]:
    sql, params = "SELECT * FROM events", []
    if route_id:
        sql += " WHERE route_id = ?"
        params.append(route_id)
    sql += " ORDER BY date DESC, id DESC LIMIT ?"
    params.append(limit)
    return [event_json(r) for r in conn.execute(sql, params)]


def summary(conn: sqlite3.Connection) -> dict:
    ds = load(conn)
    open_alerts = {"high": 0, "medium": 0, "opportunity": 0}
    for row in conn.execute("SELECT severity, COUNT(*) AS n FROM alerts WHERE status = 'new' GROUP BY severity"):
        open_alerts[row["severity"]] = row["n"]
    competitors = {k[1] for k in ds.rows if k[1] != OWN_CARRIER}
    meta = read_meta(conn)  # empty for the synthetic demo database
    return {
        "data_mode": meta.get("data_mode", "synthetic"),
        "last_updated": meta.get("last_updated", DEMO_NOW.isoformat()),
        "routes_monitored": len(ds.routes),
        "competitors_tracked": len(competitors),
        "open_alerts": open_alerts,
    }


def _route_summary(ds: Dataset, route: sqlite3.Row, route_alerts: list[dict]) -> dict:
    rid = route["id"]
    latest = [r for (ro, _, w), r in ds.rows.items() if ro == rid and w == ds.latest]
    hy = next((r for r in latest if r.airline_code == OWN_CARRIER), None)
    comps = [r for r in latest if r.airline_code != OWN_CARRIER and r.flights_per_week > 0]
    comp_fares = [r.min_fare_usd for r in comps if r.min_fare_usd is not None]
    top = max(route_alerts, key=lambda a: (a["threat_score"], SEVERITY_RANK[a["severity"]]), default=None)
    return {
        "route_id": rid,
        "city_name": route["city_name"],
        "hy_flights_per_week": hy.flights_per_week if hy else None,
        "competitor_flights_per_week": sum(r.flights_per_week for r in comps),
        "hy_capacity_share_pct": clean(ds.seat_share(rid, [ds.latest])),
        "hy_min_fare_usd": clean(hy.min_fare_usd) if hy else None,
        "lowest_competitor_fare_usd": clean(min(comp_fares)) if comp_fares else None,
        "max_threat_score": max((a["threat_score"] for a in route_alerts), default=None),
        "status": top["severity"] if top else "normal",
    }


def routes(conn: sqlite3.Connection) -> list[dict]:
    ds = load(conn)
    all_alerts = alerts(conn)
    out = [_route_summary(ds, r, [a for a in all_alerts if a["route_id"] == r["id"]]) for r in ds.routes]
    # Highest threat first; routes without alerts last (stable: plan order).
    return sorted(out, key=lambda r: -(r["max_threat_score"] if r["max_threat_score"] is not None else -1))


def route_summary(conn: sqlite3.Connection, route_id: str) -> dict | None:
    return next((r for r in routes(conn) if r["route_id"] == route_id), None)


def route_detail(conn: sqlite3.Connection, route_id: str) -> dict | None:
    ds = load(conn)
    route = ds.route(route_id)
    if route is None:
        return None
    airlines = []
    for code in ds.carriers_on(route_id):
        r = ds.get(route_id, code, ds.latest)
        airlines.append({
            "code": code,
            "name": ds.airline_name(code),
            "flights_per_week": r.flights_per_week if r else 0,
            "min_fare_usd": clean(r.min_fare_usd) if r else None,
            "aircraft_type": r.aircraft_type if r else None,
        })
    order = {c: i for i, c in enumerate(ds.carriers_on(route_id))}
    history = sorted(
        (r for (ro, _, _), r in ds.rows.items() if ro == route_id),
        key=lambda r: (r.week_start, order[r.airline_code]),
    )
    return {
        "route_id": route_id,
        "city_name": route["city_name"],
        "airlines": airlines,
        "history": [
            {"week_start": r.week_start, "airline_code": r.airline_code, "flights_per_week": r.flights_per_week,
             "min_fare_usd": clean(r.min_fare_usd), "seats_per_week": r.seats_per_week}
            for r in history
        ],
        "events": events(conn, route_id=route_id, limit=1000),
        "alerts": alerts(conn, route_id=route_id),
    }

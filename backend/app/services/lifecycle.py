"""Creating, resetting and editing the demo database."""

from __future__ import annotations

import sqlite3
from pathlib import Path

from app.core.config import now_iso
from app.core.db import connect, create_schema, session
from app.services.detection import run_detection
from app.services.generator import SEATS_ASSUMPTION, populate


def build_database(db_path: Path) -> None:
    """(Re)create the database from scratch: schema, synthetic data, detection."""
    db_path.parent.mkdir(parents=True, exist_ok=True)
    tmp = db_path.with_suffix(".tmp")
    tmp.unlink(missing_ok=True)
    conn = connect(tmp)
    try:
        create_schema(conn)
        populate(conn)
        run_detection(conn)
        conn.commit()
    finally:
        conn.close()
    tmp.replace(db_path)  # atomic swap: readers never see a half-built database


def ensure_database(db_path: Path) -> None:
    """Build the database if it is missing; otherwise leave data and decisions alone."""
    if not db_path.exists():
        build_database(db_path)
        return
    with session(db_path) as conn:
        create_schema(conn)  # no-op for existing tables
        run_detection(conn)  # idempotent: unchanged alerts keep their decisions


class ScenarioError(ValueError):
    pass


class NotFound(LookupError):
    pass


def apply_scenario(
    db_path: Path,
    route_id: str,
    airline_code: str,
    flights_per_week: int,
    min_fare_usd: float | None,
    seats_per_flight: int | None,
) -> int | None:
    """Overwrite the LATEST week for one carrier on one route, then re-run detection.

    Earlier weeks are never modified. Returns the id of the (route, airline) alert, or None.
    """
    with session(db_path) as conn:
        if not conn.execute("SELECT 1 FROM routes WHERE id = ?", (route_id,)).fetchone():
            raise NotFound(f"Unknown route {route_id}")
        if not conn.execute("SELECT 1 FROM airlines WHERE code = ?", (airline_code,)).fetchone():
            raise NotFound(f"Unknown airline {airline_code}")
        latest = conn.execute("SELECT MAX(week_start) FROM weekly_flights").fetchone()[0]
        current = conn.execute(
            "SELECT aircraft_type FROM weekly_flights WHERE route_id = ? AND airline_code = ?"
            " ORDER BY week_start DESC LIMIT 1",
            (route_id, airline_code),
        ).fetchone()
        aircraft = current["aircraft_type"] if current else None
        per_flight = seats_per_flight if seats_per_flight is not None else SEATS_ASSUMPTION.get(aircraft or "")
        seats = None if per_flight is None else per_flight * flights_per_week
        _upsert_latest(conn, route_id, airline_code, latest, flights_per_week, aircraft, seats, min_fare_usd)
        run_detection(conn, created_at=now_iso())
        row = conn.execute(
            "SELECT a.id FROM alerts a WHERE a.route_id = ? AND a.airline_code = ?", (route_id, airline_code)
        ).fetchone()
        return row["id"] if row else None


def _upsert_latest(
    conn: sqlite3.Connection, route_id: str, airline: str, week: str,
    flights: int, aircraft: str | None, seats: int | None, fare: float | None,
) -> None:
    conn.execute(
        "INSERT INTO weekly_flights(route_id, airline_code, week_start, flights_per_week, aircraft_type,"
        " seats_per_week, source) VALUES (?, ?, ?, ?, ?, ?, 'analyst_scenario')"
        " ON CONFLICT(route_id, airline_code, week_start) DO UPDATE SET flights_per_week = excluded.flights_per_week,"
        " seats_per_week = excluded.seats_per_week, source = 'analyst_scenario'",
        (route_id, airline, week, flights, aircraft, seats),
    )
    conn.execute(
        "INSERT INTO prices(route_id, airline_code, date, min_fare_usd, source) VALUES (?, ?, ?, ?, 'analyst_scenario')"
        " ON CONFLICT(route_id, airline_code, date) DO UPDATE SET min_fare_usd = excluded.min_fare_usd,"
        " source = 'analyst_scenario'",
        (route_id, airline, week, fare),
    )

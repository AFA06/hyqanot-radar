"""SQLite schema (team plan section 3, plus the columns the frontend handoff asks for)."""

from __future__ import annotations

import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

SCHEMA = """
CREATE TABLE IF NOT EXISTS meta (
    key   TEXT PRIMARY KEY,
    value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS airlines (
    code   TEXT PRIMARY KEY,
    name   TEXT NOT NULL,
    is_own INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS routes (
    id          TEXT PRIMARY KEY,
    origin      TEXT NOT NULL,
    destination TEXT NOT NULL,
    city_name   TEXT NOT NULL,
    sort_order  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS weekly_flights (
    route_id         TEXT NOT NULL REFERENCES routes(id),
    airline_code     TEXT NOT NULL REFERENCES airlines(code),
    week_start       TEXT NOT NULL,
    flights_per_week INTEGER NOT NULL,
    aircraft_type    TEXT,
    seats_per_week   INTEGER,
    source           TEXT NOT NULL DEFAULT 'synthetic',
    PRIMARY KEY (route_id, airline_code, week_start)
);

CREATE TABLE IF NOT EXISTS prices (
    route_id     TEXT NOT NULL REFERENCES routes(id),
    airline_code TEXT NOT NULL REFERENCES airlines(code),
    date         TEXT NOT NULL,
    min_fare_usd REAL,
    source       TEXT NOT NULL DEFAULT 'synthetic',
    PRIMARY KEY (route_id, airline_code, date)
);

CREATE TABLE IF NOT EXISTS events (
    id           INTEGER PRIMARY KEY,
    date         TEXT NOT NULL,
    airline_code TEXT NOT NULL,
    route_id     TEXT,
    type         TEXT NOT NULL,
    title        TEXT NOT NULL,
    summary      TEXT NOT NULL,
    source_url   TEXT,
    source_name  TEXT NOT NULL
);

-- One stable id per (route, competitor). An alert's id is its pair's id, so re-running
-- detection never renumbers alerts and decisions stay attached.
CREATE TABLE IF NOT EXISTS pairs (
    id           INTEGER PRIMARY KEY,
    route_id     TEXT NOT NULL,
    airline_code TEXT NOT NULL,
    UNIQUE (route_id, airline_code)
);

CREATE TABLE IF NOT EXISTS alerts (
    id                    INTEGER PRIMARY KEY REFERENCES pairs(id),
    created_at            TEXT NOT NULL,
    week_start            TEXT NOT NULL,
    route_id              TEXT NOT NULL,
    airline_code          TEXT NOT NULL,
    type                  TEXT NOT NULL,
    severity              TEXT NOT NULL,
    threat_score          INTEGER NOT NULL,
    metrics_json          TEXT NOT NULL,
    score_components_json TEXT NOT NULL,
    explanation           TEXT NOT NULL,
    recommendation        TEXT NOT NULL,
    explanation_mode      TEXT NOT NULL DEFAULT 'fallback',
    status                TEXT NOT NULL DEFAULT 'new',
    decided_by            TEXT,
    decided_at            TEXT,
    note                  TEXT
);
"""


def connect(db_path: Path) -> sqlite3.Connection:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


@contextmanager
def session(db_path: Path) -> Iterator[sqlite3.Connection]:
    """Open a connection, commit on success, roll back on error, always close."""
    conn = connect(db_path)
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def create_schema(conn: sqlite3.Connection) -> None:
    conn.executescript(SCHEMA)


def read_meta(conn: sqlite3.Connection) -> dict[str, str]:
    """Key/value metadata. Empty for the synthetic demo database (it writes no meta rows)."""
    return {r[0]: r[1] for r in conn.execute("SELECT key, value FROM meta")}

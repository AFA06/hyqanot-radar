"""Import weekly competitor observations (and optional market events) from CSV into a NEW
SQLite database, then run the existing change detection on it.

    python import_csv.py WEEKLY.csv [--events EVENTS.csv] --db data/imported.db \
        [--classification synthetic|analyst_supplied|unverified_external] [--as-of YYYY-MM-DD]

The input format is the one in frontend/benchmark/ (weekly_synthetic.csv, events_synthetic.csv).
All rows are validated first; on any error nothing is written. The database is built in a
temporary file and moved into place only after validation and detection succeed.
Imported data is never labelled as verified airline data.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import io
import math
import os
import re
import sys
from dataclasses import dataclass
from datetime import date, timedelta
from pathlib import Path

from app.core.config import BACKEND_DIR, now_iso
from app.core.db import connect, create_schema
from app.services.detection import run_detection
from app.services.generator import OWN_CARRIER
from app.services.scoring import BASELINE_WEEKS

STABLE_DEMO_DB = BACKEND_DIR / "data" / "avia_radar.db"
CLASSIFICATIONS = ("synthetic", "analyst_supplied", "unverified_external")
DEFAULT_CLASSIFICATION = "unverified_external"
DEFAULT_SOURCE = "csv_import"
EVENT_TYPES = ("new_route", "frequency_change", "promo", "news")

WEEKLY_COLUMNS = (
    "route_id", "airline_code", "airline_name", "week_start", "flights_per_week", "aircraft_type",
    "seats_per_week_assumed", "min_advertised_fare_usd", "source",
)
EVENT_COLUMNS = ("id", "date", "airline_code", "route_id", "type", "title", "summary", "source_name", "source_url")

ROUTE_RE = re.compile(r"^[A-Z]{3}-[A-Z]{3}$")
AIRLINE_RE = re.compile(r"^[A-Z0-9]{2}$")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
INT_RE = re.compile(r"^\d+$")


class ImportRefused(Exception):
    """The target path is not allowed (stable demo database, or it already exists)."""


class ValidationFailed(Exception):
    def __init__(self, errors: list[str]):
        super().__init__(f"{len(errors)} validation error(s)")
        self.errors = errors


@dataclass
class WeeklyRow:
    route_id: str
    airline_code: str
    airline_name: str
    week_start: str
    flights_per_week: int
    aircraft_type: str | None
    seats_per_week: int | float | None
    min_fare_usd: int | float | None
    source: str


@dataclass
class EventRow:
    id: int | None
    date: str
    airline_code: str
    route_id: str | None
    type: str
    title: str
    summary: str
    source_name: str
    source_url: str | None


# ---------------------------------------------------------------- parsing helpers

def _read(path: Path) -> tuple[bytes, list[dict[str, str]], list[str]]:
    data = path.read_bytes()
    reader = csv.DictReader(io.StringIO(data.decode("utf-8-sig"), newline=""))
    rows = list(reader)
    return data, rows, [c.strip() for c in (reader.fieldnames or [])]


def _cell(row: dict, key: str) -> str:
    v = row.get(key)
    return v.strip() if isinstance(v, str) else ""


def _valid_date(s: str) -> bool:
    if not DATE_RE.match(s):
        return False
    try:
        date.fromisoformat(s)
        return True
    except ValueError:
        return False


def _optional_number(s: str, label: str, where: str, errors: list[str]) -> int | float | None:
    """Blank = unknown (None). Otherwise a finite number >= 0."""
    if s == "":
        return None
    try:
        v = float(s)
    except ValueError:
        errors.append(f"{where}: {label} '{s}' is not a number (leave blank if unknown)")
        return None
    if not math.isfinite(v) or v < 0:
        errors.append(f"{where}: {label} must be a number >= 0, got '{s}'")
        return None
    return int(v) if v.is_integer() else v


def _check_columns(found: list[str], required: tuple[str, ...], label: str, errors: list[str]) -> bool:
    missing = [c for c in required if c not in found]
    if missing:
        errors.append(f"{label}: missing required column(s): {', '.join(missing)}")
        return False
    return True


# ---------------------------------------------------------------- validation

def validate_weekly(rows: list[dict[str, str]], columns: list[str], label: str) -> tuple[list[WeeklyRow], list[str]]:
    errors: list[str] = []
    if not _check_columns(columns, WEEKLY_COLUMNS, label, errors):
        return [], errors
    if not rows:
        return [], [f"{label}: no data rows"]
    out: list[WeeklyRow] = []
    seen: dict[tuple[str, str, str], int] = {}
    names: dict[str, str] = {}
    for n, raw in enumerate(rows, start=2):  # line 1 is the header
        where = f"{label} row {n}"
        if None in raw:  # more cells than header columns
            errors.append(f"{where}: more values than columns")
        route, airline, week = _cell(raw, "route_id"), _cell(raw, "airline_code"), _cell(raw, "week_start")
        ok = True
        if not ROUTE_RE.match(route) or route[:3] == route[4:]:
            errors.append(f"{where}: route_id '{route}' must be ORIGIN-DEST uppercase IATA codes, e.g. TAS-MOW")
            ok = False
        if not AIRLINE_RE.match(airline):
            errors.append(f"{where}: airline_code '{airline}' must be 2 uppercase letters/digits, e.g. HY")
            ok = False
        if not _valid_date(week):
            errors.append(f"{where}: week_start '{week}' is not an ISO date YYYY-MM-DD")
            ok = False
        flights_s = _cell(raw, "flights_per_week")
        flights = 0
        if not INT_RE.match(flights_s):
            what = "is required (use 0 for no flights)" if flights_s == "" else f"must be an integer >= 0, got '{flights_s}'"
            errors.append(f"{where}: flights_per_week {what}")
            ok = False
        else:
            flights = int(flights_s)
        seats = _optional_number(_cell(raw, "seats_per_week_assumed"), "seats_per_week_assumed", where, errors)
        fare = _optional_number(_cell(raw, "min_advertised_fare_usd"), "min_advertised_fare_usd", where, errors)
        name = _cell(raw, "airline_name") or airline
        if ok:
            key = (route, airline, week)
            if key in seen:
                errors.append(f"{where}: duplicate (route_id, airline_code, week_start) {key}, first seen in row {seen[key]}")
                continue
            seen[key] = n
            if names.setdefault(airline, name) != name:
                errors.append(f"{where}: airline_name '{name}' for {airline} differs from earlier '{names[airline]}'")
            out.append(WeeklyRow(route, airline, name, week, flights, _cell(raw, "aircraft_type") or None,
                                 seats, fare, _cell(raw, "source") or DEFAULT_SOURCE))
    if errors:
        return out, errors
    weeks = {r.week_start for r in out}
    if len(weeks) < BASELINE_WEEKS + 1:
        errors.append(f"{label}: {len(weeks)} distinct week(s); need at least {BASELINE_WEEKS + 1}"
                      f" ({BASELINE_WEEKS} baseline weeks + the latest week)")
    for route in dict.fromkeys(r.route_id for r in out):
        if not any(r.route_id == route and r.airline_code == OWN_CARRIER for r in out):
            errors.append(f"{label}: route {route} has no rows for own carrier {OWN_CARRIER}")
    return out, errors


def validate_events(rows: list[dict[str, str]], columns: list[str], label: str,
                    routes: set[str], airlines: set[str]) -> tuple[list[EventRow], list[str]]:
    errors: list[str] = []
    if not _check_columns(columns, EVENT_COLUMNS, label, errors):
        return [], errors
    out: list[EventRow] = []
    ids: dict[int, int] = {}
    for n, raw in enumerate(rows, start=2):
        where = f"{label} row {n}"
        if None in raw:
            errors.append(f"{where}: more values than columns")
        id_s, d, airline = _cell(raw, "id"), _cell(raw, "date"), _cell(raw, "airline_code")
        route, typ, title = _cell(raw, "route_id"), _cell(raw, "type"), _cell(raw, "title")
        eid = None
        if id_s:
            if not INT_RE.match(id_s) or int(id_s) == 0:
                errors.append(f"{where}: id '{id_s}' must be a positive integer (or blank)")
            elif int(id_s) in ids:
                errors.append(f"{where}: duplicate event id {id_s}, first seen in row {ids[int(id_s)]}")
            else:
                eid = int(id_s)
                ids[eid] = n
        if not _valid_date(d):
            errors.append(f"{where}: date '{d}' is not an ISO date YYYY-MM-DD")
        if typ not in EVENT_TYPES:
            errors.append(f"{where}: type '{typ}' must be one of {', '.join(EVENT_TYPES)}")
        if airline not in airlines:
            errors.append(f"{where}: airline_code '{airline}' does not appear in the weekly data")
        if route and route not in routes:
            errors.append(f"{where}: route_id '{route}' does not appear in the weekly data")
        if not title:
            errors.append(f"{where}: title is required")
        out.append(EventRow(eid, d, airline, route or None, typ, title, _cell(raw, "summary"),
                            _cell(raw, "source_name") or DEFAULT_SOURCE, _cell(raw, "source_url") or None))
    return out, errors


# ---------------------------------------------------------------- target path checks

def check_target(db: Path) -> Path:
    target = db.expanduser().resolve()
    if target == STABLE_DEMO_DB.resolve():
        raise ImportRefused(f"refusing to write the stable demo database {target}; choose another --db path")
    if target.exists():
        raise ImportRefused(f"{target} already exists; imports only create a fresh database, choose a new --db path")
    return target


# ---------------------------------------------------------------- import

def import_csv(weekly_path: Path, db: Path, events_path: Path | None = None,
               classification: str = DEFAULT_CLASSIFICATION, as_of: str | None = None) -> dict[str, str]:
    """Validate, build and atomically publish a new database. Returns the meta it recorded.

    Raises ImportRefused (bad target), ValidationFailed (bad input; nothing written).
    """
    if classification not in CLASSIFICATIONS:
        raise ValidationFailed([f"classification '{classification}' must be one of {', '.join(CLASSIFICATIONS)}"])
    target = check_target(db)

    errors: list[str] = []
    weekly_bytes, weekly_raw, weekly_cols = _read(weekly_path)
    weekly, errs = validate_weekly(weekly_raw, weekly_cols, weekly_path.name)
    errors += errs
    events: list[EventRow] = []
    events_bytes = b""
    if events_path is not None:
        events_bytes, events_raw, events_cols = _read(events_path)
        events, errs = validate_events(events_raw, events_cols, events_path.name,
                                       {r.route_id for r in weekly}, {r.airline_code for r in weekly})
        errors += errs
    latest = max((r.week_start for r in weekly), default=None)
    if as_of is not None and not _valid_date(as_of):
        errors.append(f"--as-of '{as_of}' is not an ISO date YYYY-MM-DD")
    elif as_of is not None and latest and as_of < latest:
        errors.append(f"--as-of {as_of} is earlier than the latest observation week {latest}")
    if errors:
        raise ValidationFailed(errors)

    as_of = as_of or (date.fromisoformat(latest) + timedelta(days=6)).isoformat()
    imported_at = now_iso()
    meta = {
        "data_mode": classification,
        "imported_at": imported_at,
        "last_updated": imported_at,
        "as_of": as_of,
        "observation_week_latest": latest,
        "observation_week_earliest": min(r.week_start for r in weekly),
        "observation_weeks": str(len({r.week_start for r in weekly})),
        "weekly_source_file": weekly_path.name,
        "weekly_sha256": hashlib.sha256(weekly_bytes).hexdigest(),
        "weekly_rows": str(len(weekly)),
        "events_source_file": events_path.name if events_path else "",
        "events_sha256": hashlib.sha256(events_bytes).hexdigest() if events_path else "",
        "events_rows": str(len(events)),
    }

    target.parent.mkdir(parents=True, exist_ok=True)
    tmp = target.with_name(f".{target.name}.{os.getpid()}.tmp")
    tmp.unlink(missing_ok=True)
    try:
        conn = connect(tmp)
        try:
            create_schema(conn)
            _insert(conn, weekly, events, meta)
            run_detection(conn, created_at=imported_at)
            meta["alerts"] = str(conn.execute("SELECT COUNT(*) FROM alerts").fetchone()[0])
            conn.execute("INSERT INTO meta(key, value) VALUES ('alerts', ?)", (meta["alerts"],))
            conn.commit()
        finally:
            conn.close()
        _publish(tmp, target)
    finally:
        tmp.unlink(missing_ok=True)
    return meta


def _insert(conn, weekly: list[WeeklyRow], events: list[EventRow], meta: dict[str, str]) -> None:
    names = {r.airline_code: r.airline_name for r in weekly}
    codes = sorted(names, key=lambda c: c != OWN_CARRIER)  # HY first, then first appearance
    conn.executemany(
        "INSERT INTO airlines(code, name, is_own, sort_order) VALUES (?, ?, ?, ?)",
        [(c, names[c], int(c == OWN_CARRIER), i) for i, c in enumerate(codes)],
    )
    routes = list(dict.fromkeys(r.route_id for r in weekly))
    conn.executemany(
        "INSERT INTO routes(id, origin, destination, city_name, sort_order) VALUES (?, ?, ?, ?, ?)",
        [(r, r[:3], r[4:], r[4:], i) for i, r in enumerate(routes)],  # city unknown: destination code
    )
    # Only rows present in the CSV are stored: a missing (route, airline, week) stays missing.
    conn.executemany(
        "INSERT INTO weekly_flights(route_id, airline_code, week_start, flights_per_week, aircraft_type,"
        " seats_per_week, source) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [(r.route_id, r.airline_code, r.week_start, r.flights_per_week, r.aircraft_type, r.seats_per_week, r.source)
         for r in weekly],
    )
    conn.executemany(
        "INSERT INTO prices(route_id, airline_code, date, min_fare_usd, source) VALUES (?, ?, ?, ?, ?)",
        [(r.route_id, r.airline_code, r.week_start, r.min_fare_usd, r.source) for r in weekly],
    )
    conn.executemany(
        "INSERT INTO events(id, date, airline_code, route_id, type, title, summary, source_url, source_name)"
        " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        [(e.id, e.date, e.airline_code, e.route_id, e.type, e.title, e.summary, e.source_url, e.source_name)
         for e in events],
    )
    conn.executemany("INSERT INTO meta(key, value) VALUES (?, ?)", list(meta.items()))


def _publish(tmp: Path, target: Path) -> None:
    """Move the finished file into place without ever overwriting an existing database."""
    try:
        os.link(tmp, target)  # atomic, fails if target appeared meanwhile
    except FileExistsError:
        raise ImportRefused(f"{target} appeared during the import; nothing was overwritten") from None
    except OSError:  # file system without hard links
        if target.exists():
            raise ImportRefused(f"{target} appeared during the import; nothing was overwritten") from None
        os.replace(tmp, target)


# ---------------------------------------------------------------- CLI

def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description="Import weekly competitor CSV into a new AVIA RADAR database.")
    p.add_argument("weekly", type=Path, help="weekly observations CSV (format of frontend/benchmark/weekly_synthetic.csv)")
    p.add_argument("--events", type=Path, help="optional events CSV (format of frontend/benchmark/events_synthetic.csv)")
    p.add_argument("--db", type=Path, required=True, help="NEW database file to create (must not exist)")
    p.add_argument("--classification", choices=CLASSIFICATIONS, default=DEFAULT_CLASSIFICATION,
                   help=f"data label shown as data_mode (default {DEFAULT_CLASSIFICATION})")
    p.add_argument("--as-of", help="reference date YYYY-MM-DD (default: latest week_start + 6 days)")
    a = p.parse_args(argv)
    for f in (a.weekly, a.events):
        if f is not None and not f.is_file():
            print(f"error: input file not found: {f}", file=sys.stderr)
            return 2
    try:
        meta = import_csv(a.weekly, a.db, a.events, a.classification, a.as_of)
    except ImportRefused as e:
        print(f"error: {e}", file=sys.stderr)
        return 2
    except ValidationFailed as e:
        print(f"error: input rejected, nothing written ({len(e.errors)} error(s)):", file=sys.stderr)
        for err in e.errors:
            print(f"  - {err}", file=sys.stderr)
        return 1
    print(f"Imported {meta['weekly_rows']} weekly rows and {meta['events_rows']} events into {a.db.resolve()}")
    print(f"data_mode={meta['data_mode']} as_of={meta['as_of']} latest_week={meta['observation_week_latest']}"
          f" alerts={meta['alerts']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

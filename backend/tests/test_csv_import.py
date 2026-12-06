"""Command-line CSV import (import_csv.py): validation, fresh-database rules, detection on imported data."""

import csv
import hashlib
import sqlite3

import pytest

import import_csv
from conftest import BACKEND

BENCH = BACKEND.parent / "frontend" / "benchmark"
WEEKLY = BENCH / "weekly_synthetic.csv"
EVENTS = BENCH / "events_synthetic.csv"
LATEST = "2026-11-30"


def read_rows(path=WEEKLY):
    with open(path, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def write_rows(path, rows, columns=None):
    columns = columns or list(rows[0].keys())
    with open(path, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=columns, extrasaction="ignore")
        w.writeheader()
        w.writerows(rows)
    return path


def alerts_of(db):
    conn = sqlite3.connect(db)
    try:
        return {r[0]: r[1:] for r in conn.execute(
            "SELECT route_id, airline_code, type, severity, threat_score FROM alerts")}
    finally:
        conn.close()


def summary_of(db):
    from app.core.db import connect
    from app.services import views

    conn = connect(db)
    try:
        return views.summary(conn)
    finally:
        conn.close()


def run_cli(*args):
    return import_csv.main([str(a) for a in args])


def assert_rejected(tmp_path, weekly, *extra):
    db = tmp_path / "out.db"
    assert run_cli(weekly, "--db", db, *extra) == 1
    assert not db.exists()
    assert not list(tmp_path.glob("*.tmp")) and not list(tmp_path.glob(".*.tmp"))


# a. benchmark import reproduces the demo alerts, computed by the engine
@pytest.mark.parametrize("classification", ["unverified_external", "analyst_supplied", "synthetic"])
def test_benchmark_import_reproduces_demo_alerts(tmp_path, classification):
    db = tmp_path / "imported.db"
    assert run_cli(WEEKLY, "--events", EVENTS, "--db", db, "--classification", classification) == 0
    assert alerts_of(db) == {
        "TAS-MOW": ("SU", "capacity_increase", "high", 72),
        "TAS-DXB": ("C6", "new_entrant", "medium", 61),
        "TAS-IST": ("TK", "capacity_cut", "opportunity", 10),
    }
    s = summary_of(db)
    assert s["data_mode"] == classification
    assert s["routes_monitored"] == 8 and s["open_alerts"] == {"high": 1, "medium": 1, "opportunity": 1}


def test_default_classification_is_unverified_external(tmp_path):
    db = tmp_path / "imported.db"
    assert run_cli(WEEKLY, "--db", db) == 0
    assert summary_of(db)["data_mode"] == "unverified_external"


def test_event_window_uses_as_of(tmp_path):
    """Without the SU events in the window, MOW loses its event points (computed, not hard-coded)."""
    db = tmp_path / "late.db"
    assert run_cli(WEEKLY, "--events", EVENTS, "--db", db, "--as-of", "2027-01-31") == 0
    assert alerts_of(db)["TAS-MOW"][3] < 72


# b. different observations give different alerts
def test_different_observations_give_different_alerts(tmp_path):
    rows = read_rows()
    for r in rows:
        if r["week_start"] != LATEST:
            continue
        if (r["route_id"], r["airline_code"]) == ("TAS-MOW", "SU"):
            r["flights_per_week"], r["seats_per_week_assumed"], r["min_advertised_fare_usd"] = "14", "3080", "209"
        if (r["route_id"], r["airline_code"]) == ("TAS-JED", "HH"):
            r["flights_per_week"], r["seats_per_week_assumed"] = "5", "1100"
        if (r["route_id"], r["airline_code"]) == ("TAS-ALA", "KC"):
            r["min_advertised_fare_usd"] = "110"
    weekly = write_rows(tmp_path / "changed.csv", rows)
    db = tmp_path / "changed.db"
    assert run_cli(weekly, "--events", EVENTS, "--db", db) == 0
    got = alerts_of(db)
    assert "TAS-MOW" not in got  # reverted to 14 flights at the baseline fare
    assert got["TAS-JED"][:2] == ("HH", "capacity_increase")
    assert got["TAS-ALA"][:2] == ("KC", "price_drop")
    assert got["TAS-DXB"] == ("C6", "new_entrant", "medium", 61)


# c. invalid input: non-zero exit, no database file
@pytest.mark.parametrize("field,value", [
    ("week_start", "2026-13-01"),
    ("week_start", "30/11/2026"),
    ("flights_per_week", "-3"),
    ("flights_per_week", ""),
    ("flights_per_week", "2.5"),
    ("route_id", "TASMOW"),
    ("route_id", "tas-mow"),
    ("airline_code", "SUX"),
    ("min_advertised_fare_usd", "-1"),
    ("seats_per_week_assumed", "abc"),
])
def test_invalid_row_rejected(tmp_path, field, value):
    rows = read_rows()
    rows[5][field] = value
    assert_rejected(tmp_path, write_rows(tmp_path / "bad.csv", rows))


def test_all_errors_reported_with_row_numbers(tmp_path):
    rows = read_rows()
    rows[0]["week_start"] = "bad"
    rows[3]["flights_per_week"] = "-1"
    weekly = write_rows(tmp_path / "bad.csv", rows)
    with pytest.raises(import_csv.ValidationFailed) as e:
        import_csv.import_csv(weekly, tmp_path / "out.db")
    text = "\n".join(e.value.errors)
    assert "row 2:" in text and "row 5:" in text
    assert not (tmp_path / "out.db").exists()


def test_missing_column_rejected(tmp_path):
    rows = read_rows()
    cols = [c for c in rows[0] if c != "flights_per_week"]
    assert_rejected(tmp_path, write_rows(tmp_path / "bad.csv", rows, cols))


def test_duplicate_key_rejected(tmp_path):
    rows = read_rows()
    rows.append(dict(rows[0]))
    assert_rejected(tmp_path, write_rows(tmp_path / "dup.csv", rows))


def test_own_carrier_required_on_every_route(tmp_path):
    rows = [r for r in read_rows() if not (r["route_id"] == "TAS-ICN" and r["airline_code"] == "HY")]
    assert_rejected(tmp_path, write_rows(tmp_path / "nohy.csv", rows))


@pytest.mark.parametrize("field,value", [
    ("type", "rumour"), ("date", "2026-12-32"), ("route_id", "TAS-XXX"), ("airline_code", "ZZ"),
])
def test_invalid_event_rejected(tmp_path, field, value):
    events = read_rows(EVENTS)
    events[0][field] = value
    ev = write_rows(tmp_path / "ev.csv", events)
    assert_rejected(tmp_path, WEEKLY, "--events", ev)


# d. insufficient history
def test_three_weeks_rejected(tmp_path):
    weeks = sorted({r["week_start"] for r in read_rows()})[-3:]
    rows = [r for r in read_rows() if r["week_start"] in weeks]
    db = tmp_path / "out.db"
    with pytest.raises(import_csv.ValidationFailed, match="validation") as e:
        import_csv.import_csv(write_rows(tmp_path / "short.csv", rows), db)
    assert any("3 distinct week" in m for m in e.value.errors)
    assert not db.exists()


# e. target path rules
def test_refuses_stable_demo_db(tmp_path):
    assert run_cli(WEEKLY, "--db", import_csv.STABLE_DEMO_DB) == 2
    with pytest.raises(import_csv.ImportRefused):
        import_csv.import_csv(WEEKLY, BACKEND / "data" / ".." / "data" / "avia_radar.db")


def test_refuses_existing_db(tmp_path):
    db = tmp_path / "exists.db"
    db.write_bytes(b"keep me")
    assert run_cli(WEEKLY, "--db", db) == 2
    assert db.read_bytes() == b"keep me"


# f. NULLs, sources, meta
def test_blank_values_null_and_provenance_kept(tmp_path):
    rows = read_rows()
    target = next(r for r in rows if r["route_id"] == "TAS-LED" and r["airline_code"] == "C6"
                  and r["week_start"] == "2026-10-05")
    target["min_advertised_fare_usd"] = ""
    target["seats_per_week_assumed"] = ""
    target["source"] = ""
    rows[0]["source"] = "analyst_sheet_v2"
    zero = next(r for r in rows if r["route_id"] == "TAS-DEL" and r["airline_code"] == "C6"
                and r["week_start"] == "2026-09-14")
    zero["flights_per_week"], zero["seats_per_week_assumed"] = "0", "0"
    weekly = write_rows(tmp_path / "w.csv", rows)
    db = tmp_path / "out.db"
    assert run_cli(weekly, "--events", EVENTS, "--db", db, "--as-of", "2026-12-05") == 0

    conn = sqlite3.connect(db)
    w = conn.execute("SELECT seats_per_week, source FROM weekly_flights WHERE route_id='TAS-LED'"
                     " AND airline_code='C6' AND week_start='2026-10-05'").fetchone()
    p = conn.execute("SELECT min_fare_usd, source FROM prices WHERE route_id='TAS-LED'"
                     " AND airline_code='C6' AND date='2026-10-05'").fetchone()
    assert w == (None, "csv_import") and p == (None, "csv_import")
    first = rows[0]
    assert conn.execute("SELECT source FROM weekly_flights WHERE route_id=? AND airline_code=? AND week_start=?",
                        (first["route_id"], first["airline_code"], first["week_start"])).fetchone()[0] == "analyst_sheet_v2"
    assert conn.execute("SELECT flights_per_week FROM weekly_flights WHERE route_id='TAS-DEL'"
                        " AND airline_code='C6' AND week_start='2026-09-14'").fetchone()[0] == 0
    # Missing observations stay missing: C6 on TAS-DXB has only its latest week.
    assert conn.execute("SELECT COUNT(*) FROM weekly_flights WHERE route_id='TAS-DXB' AND airline_code='C6'"
                        ).fetchone()[0] == 1
    assert conn.execute("SELECT is_own FROM airlines WHERE code='HY'").fetchone()[0] == 1
    meta = dict(conn.execute("SELECT key, value FROM meta"))
    conn.close()

    assert meta["weekly_sha256"] == hashlib.sha256(weekly.read_bytes()).hexdigest()
    assert meta["events_sha256"] == hashlib.sha256(EVENTS.read_bytes()).hexdigest()
    assert meta["weekly_source_file"] == "w.csv" and meta["weekly_rows"] == str(len(rows))
    assert meta["as_of"] == "2026-12-05" and meta["observation_week_latest"] == LATEST
    assert meta["imported_at"][:4].isdigit() and meta["imported_at"].endswith("+05:00")
    assert summary_of(db)["last_updated"] == meta["imported_at"]


def test_default_as_of_is_latest_week_plus_six(tmp_path):
    db = tmp_path / "out.db"
    meta = import_csv.import_csv(WEEKLY, db)
    assert meta["as_of"] == "2026-12-06"


def test_synthetic_demo_summary_unchanged(client):
    s = client.get("/api/summary").json()
    assert s["data_mode"] == "synthetic" and s["last_updated"] == "2026-12-05T08:00:00+05:00"

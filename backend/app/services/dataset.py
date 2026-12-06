"""In-memory snapshot of the market data in SQLite, with the derived measures detection and
the API both need (baseline, latest week, seat share). The data is small, so we load it all.
"""

from __future__ import annotations

import sqlite3
from dataclasses import dataclass

from app.core.numbers import round1
from app.services.generator import OWN_CARRIER
from app.services.scoring import BASELINE_WEEKS


@dataclass(frozen=True)
class Row:
    route_id: str
    airline_code: str
    week_start: str
    flights_per_week: int
    aircraft_type: str | None
    seats_per_week: int | None
    min_fare_usd: float | None


@dataclass
class Dataset:
    airlines: list[sqlite3.Row]  # declaration order
    routes: list[sqlite3.Row]  # plan order
    weeks: list[str]  # ascending
    rows: dict[tuple[str, str, str], Row]  # (route, airline, week) -> row
    events: list[sqlite3.Row]

    @property
    def latest(self) -> str:
        return self.weeks[-1]

    @property
    def baseline(self) -> list[str]:
        return self.weeks[-1 - BASELINE_WEEKS:-1]

    def airline_name(self, code: str) -> str:
        return next((a["name"] for a in self.airlines if a["code"] == code), code)

    def route(self, route_id: str) -> sqlite3.Row | None:
        return next((r for r in self.routes if r["id"] == route_id), None)

    def carriers_on(self, route_id: str) -> list[str]:
        """Every carrier with any row on the route: HY first, then declaration order."""
        present = {k[1] for k in self.rows if k[0] == route_id}
        codes = [a["code"] for a in self.airlines if a["code"] in present]
        return sorted(codes, key=lambda c: c != OWN_CARRIER)

    def get(self, route_id: str, airline: str, week: str) -> Row | None:
        return self.rows.get((route_id, airline, week))

    def seat_share(self, route_id: str, weeks: list[str]) -> float | None:
        """HY share of scheduled seats among monitored carriers (NOT passenger share).

        Averages each carrier's seats over `weeks` (0 for a week it did not fly).
        None if any carrier's seats are unknown.
        """
        hy = total = 0.0
        for code in self.carriers_on(route_id):
            vals = []
            for w in weeks:
                r = self.get(route_id, code, w)
                if r is None:
                    vals.append(0)
                elif r.seats_per_week is None:
                    return None
                else:
                    vals.append(r.seats_per_week)
            avg = sum(vals) / len(vals) if vals else 0
            total += avg
            if code == OWN_CARRIER:
                hy = avg
        return round1(hy / total * 100) if total > 0 else None


def load(conn: sqlite3.Connection) -> Dataset:
    airlines = conn.execute("SELECT * FROM airlines ORDER BY sort_order").fetchall()
    routes = conn.execute("SELECT * FROM routes ORDER BY sort_order").fetchall()
    rows: dict[tuple[str, str, str], Row] = {}
    for r in conn.execute(
        "SELECT w.route_id, w.airline_code, w.week_start, w.flights_per_week, w.aircraft_type, w.seats_per_week,"
        " p.min_fare_usd FROM weekly_flights w LEFT JOIN prices p"
        " ON p.route_id = w.route_id AND p.airline_code = w.airline_code AND p.date = w.week_start"
    ):
        fare = r["min_fare_usd"]
        if fare is not None and float(fare).is_integer():
            fare = int(fare)
        rows[(r["route_id"], r["airline_code"], r["week_start"])] = Row(
            r["route_id"], r["airline_code"], r["week_start"], r["flights_per_week"],
            r["aircraft_type"], r["seats_per_week"], fare,
        )
    weeks = sorted({k[2] for k in rows})
    events = conn.execute("SELECT * FROM events ORDER BY date DESC, id DESC").fetchall()
    return Dataset(airlines, routes, weeks, rows, events)

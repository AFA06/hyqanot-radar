"""Deterministic SYNTHETIC data (team plan section 2).

A line-by-line port of the frontend's generator (frontend/src/mock/generator.ts on
feat/frontend): same seed, same PRNG (mulberry32), same draw order. So every number the
backend serves equals the frontend's reference mocks. Real airline names and routes,
generated numbers. Carrier sets per route are a synthetic scenario, not real schedules.

Planted scenarios:
  1. TAS-MOW: SU 14 -> 18 weekly flights in the latest week, min fare about -18%.  -> high
  2. TAS-DXB: C6 launches the route (0 -> 4) plus a promo event.                  -> medium
  3. TAS-IST: TK 14 -> 10 weekly flights.                                         -> opportunity
  4. Other routes: fare noise within +/-2% only.                                  -> no alert
"""

from __future__ import annotations

import sqlite3
from dataclasses import dataclass, field
from datetime import date, timedelta

from app.core.numbers import js_round

SEED = 20261206
OWN_CARRIER = "HY"
FIRST_WEEK = date(2026, 9, 14)  # a Monday
N_WEEKS = 12

# Assumed seats per aircraft type: a synthetic ASSUMPTION, not airline configuration data.
SEATS_ASSUMPTION: dict[str, int] = {
    "A320": 180,
    "A320neo": 186,
    "A321": 220,
    "A321neo": 196,
    "B737 MAX 8": 174,
    "B787-8": 246,
}

AIRLINES: list[tuple[str, str, bool]] = [
    ("HY", "Uzbekistan Airways", True),
    ("SU", "Aeroflot", False),
    ("C6", "Centrum Air", False),
    ("HH", "Qanot Sharq", False),
    ("TK", "Turkish Airlines", False),
    ("FZ", "flydubai", False),
    ("KC", "Air Astana", False),
]


@dataclass
class CarrierPlan:
    code: str
    flights: int
    aircraft: str
    fare: float | None
    latest_flights: int | None = None
    latest_fare_factor: float | None = None
    latest_fare: float | None = None
    new_entrant: bool = False


@dataclass
class RoutePlan:
    id: str
    city: str
    carriers: list[CarrierPlan] = field(default_factory=list)


PLAN: list[RoutePlan] = [
    RoutePlan("TAS-MOW", "Moscow", [
        CarrierPlan("HY", 21, "A320neo", 210),
        CarrierPlan("SU", 14, "A321", 209, latest_flights=18, latest_fare_factor=0.82),
        CarrierPlan("C6", 7, "A320", 195),
        CarrierPlan("HH", 7, "A321", 188),
    ]),
    RoutePlan("TAS-LED", "Saint Petersburg", [
        CarrierPlan("HY", 7, "A320neo", 232),
        CarrierPlan("SU", 4, "A320", 226),
        CarrierPlan("C6", 3, "A320", 205),
    ]),
    RoutePlan("TAS-IST", "Istanbul", [
        CarrierPlan("HY", 14, "A321neo", 290),
        CarrierPlan("TK", 14, "A321neo", 280, latest_flights=10),
    ]),
    RoutePlan("TAS-DXB", "Dubai", [
        CarrierPlan("HY", 7, "A320neo", 260),
        CarrierPlan("FZ", 14, "B737 MAX 8", 236),
        CarrierPlan("C6", 0, "A320", None, new_entrant=True, latest_flights=4, latest_fare=199),
    ]),
    RoutePlan("TAS-ALA", "Almaty", [
        CarrierPlan("HY", 7, "A320neo", 150),
        CarrierPlan("KC", 7, "A320neo", 146),
    ]),
    RoutePlan("TAS-ICN", "Seoul", [
        CarrierPlan("HY", 7, "B787-8", 480),
        CarrierPlan("HH", 2, "A321", 432),
    ]),
    RoutePlan("TAS-DEL", "Delhi", [
        CarrierPlan("HY", 4, "A320neo", 240),
        CarrierPlan("C6", 2, "A320", 221),
    ]),
    RoutePlan("TAS-JED", "Jeddah", [
        CarrierPlan("HY", 5, "B787-8", 520),
        CarrierPlan("HH", 2, "A321", 497),
    ]),
]

# (id, date, airline, route, type, title, summary). All synthetic, labelled as such.
EVENTS: list[tuple[int, str, str, str | None, str, str, str]] = [
    (1, "2026-12-01", "SU", "TAS-MOW", "frequency_change",
     "Aeroflot увеличивает частоту Tashkent–Moscow",
     "Синтетическое событие: расписание на следующий период показывает 18 рейсов в неделю вместо 14."),
    (2, "2026-12-02", "SU", "TAS-MOW", "promo",
     "Aeroflot: акционные тарифы Tashkent–Moscow",
     "Синтетическое событие: снижены минимальные объявленные тарифы; условия багажа и возврата не указаны."),
    (3, "2026-12-03", "TK", "TAS-IST", "frequency_change",
     "Turkish Airlines сокращает Tashkent–Istanbul",
     "Синтетическое событие: 10 рейсов в неделю вместо 14 в следующем периоде."),
    (4, "2026-12-04", "C6", "TAS-DXB", "new_route",
     "Centrum Air launches Tashkent–Dubai",
     "Синтетическое событие: 4 рейса в неделю с 15 января, стартовые промо-тарифы."),
    (5, "2026-11-18", "KC", "TAS-ALA", "news",
     "Air Astana: обновление программы лояльности",
     "Синтетическое событие без изменения расписания или тарифов на маршруте."),
]

_M32 = 0xFFFFFFFF


def mulberry32(seed: int):
    """Exact port of the JS mulberry32 PRNG (32-bit unsigned arithmetic)."""
    a = seed & _M32

    def imul(x: int, y: int) -> int:
        return (x * y) & _M32

    def rand() -> float:
        nonlocal a
        a = (a + 0x6D2B79F5) & _M32
        t = imul(a ^ (a >> 15), 1 | a)
        t = (((t + imul(t ^ (t >> 7), 61 | t)) & _M32) ^ t) & _M32
        return ((t ^ (t >> 14)) & _M32) / 4294967296

    return rand


def week_starts() -> list[str]:
    return [(FIRST_WEEK + timedelta(weeks=i)).isoformat() for i in range(N_WEEKS)]


@dataclass
class WeeklyRow:
    route_id: str
    airline_code: str
    week_start: str
    flights_per_week: int
    aircraft_type: str | None
    seats_per_week: int | None
    min_fare_usd: float | None


def generate_rows(seed: int = SEED) -> list[WeeklyRow]:
    rand = mulberry32(seed)
    weeks = week_starts()
    rows: list[WeeklyRow] = []
    for route in PLAN:
        for c in route.carriers:
            seats = SEATS_ASSUMPTION.get(c.aircraft)
            for i, week in enumerate(weeks):
                is_latest = i == len(weeks) - 1
                noise = 1 + (rand() - 0.5) * 0.04  # +/-2% fare noise, drawn for EVERY row
                if c.new_entrant and not is_latest:
                    continue  # not operating yet
                flights = c.latest_flights if (is_latest and c.latest_flights is not None) else c.flights
                fare = None if c.fare is None else js_round(c.fare * noise)
                if is_latest and c.latest_fare is not None:
                    fare = c.latest_fare
                if is_latest and c.latest_fare_factor is not None and c.fare is not None:
                    fare = js_round(c.fare * c.latest_fare_factor)
                rows.append(WeeklyRow(
                    route_id=route.id,
                    airline_code=c.code,
                    week_start=week,
                    flights_per_week=flights,
                    aircraft_type=c.aircraft,
                    seats_per_week=None if seats is None else seats * flights,
                    min_fare_usd=fare,
                ))
    return rows


def populate(conn: sqlite3.Connection, seed: int = SEED) -> None:
    """Fill an empty schema with the synthetic dataset. Does not run detection."""
    rows = generate_rows(seed)
    used = {r.airline_code for r in rows}
    conn.executemany(
        "INSERT INTO airlines(code, name, is_own, sort_order) VALUES (?, ?, ?, ?)",
        [(code, name, int(own), i) for i, (code, name, own) in enumerate(AIRLINES) if code in used],
    )
    conn.executemany(
        "INSERT INTO routes(id, origin, destination, city_name, sort_order) VALUES (?, ?, ?, ?, ?)",
        [(r.id, "TAS", r.id.split("-")[1], r.city, i) for i, r in enumerate(PLAN)],
    )
    conn.executemany(
        "INSERT INTO weekly_flights(route_id, airline_code, week_start, flights_per_week, aircraft_type,"
        " seats_per_week, source) VALUES (?, ?, ?, ?, ?, ?, 'synthetic')",
        [(r.route_id, r.airline_code, r.week_start, r.flights_per_week, r.aircraft_type, r.seats_per_week)
         for r in rows],
    )
    conn.executemany(
        "INSERT INTO prices(route_id, airline_code, date, min_fare_usd, source) VALUES (?, ?, ?, ?, 'synthetic')",
        [(r.route_id, r.airline_code, r.week_start, r.min_fare_usd) for r in rows],
    )
    conn.executemany(
        "INSERT INTO events(id, date, airline_code, route_id, type, title, summary, source_url, source_name)"
        " VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 'synthetic')",
        EVENTS,
    )
    # Stable pair ids: routes in plan order, then carriers in airline declaration order
    # (the frontend numbers alerts the same way: TAS-MOW/SU = 1, TAS-IST/TK = 6, TAS-DXB/C6 = 7).
    order = {code: i for i, (code, _, _) in enumerate(AIRLINES)}
    pair_id = 0
    for route in PLAN:
        codes = sorted({c.code for c in route.carriers if c.code != OWN_CARRIER}, key=order.__getitem__)
        for code in codes:
            pair_id += 1
            conn.execute("INSERT INTO pairs(id, route_id, airline_code) VALUES (?, ?, ?)", (pair_id, route.id, code))

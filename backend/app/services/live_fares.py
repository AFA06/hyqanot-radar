"""REAL fares from the Aviasales Data API (Travelpayouts), shown SIDE BY SIDE with the
synthetic demo. They never touch the database, detection or alerts.

Endpoint: GET https://api.travelpayouts.com/v1/prices/calendar
  - Per departure date, the cheapest ticket that Aviasales users found recently
    (cached search results, not a live search).
  - Item fields: origin, destination, price, transfers, airline (IATA), flight_number,
    departure_at, return_at, expires_at.
We fold those into the lowest fare per airline for the month.

Caveats (stated in every response):
  - Cached prices from user searches, so dates and airlines can be missing.
  - Lowest advertised fare only; baggage and refund conditions are not compared.
  - Token is server-side only (TRAVELPAYOUTS_TOKEN in backend/.env), never in the browser.
"""

from __future__ import annotations

import json
import logging
import os
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone

from app.core.config import TASHKENT, now_iso

log = logging.getLogger("avia_radar.live_fares")

API_URL = "https://api.travelpayouts.com/v1/prices/calendar"
CACHE_TTL_S = 30 * 60  # the source is itself a cache; no need to hit it more often
TIMEOUT_S = 8

# Our route ids use the destination airport; Travelpayouts searches by city code.
# Seoul: ICN is the airport, SEL the city.
CITY_CODE = {"TAS-ICN": "SEL"}

NOTE = ("Реальные цены Aviasales (Travelpayouts Data API): минимальные цены из недавних поисков пользователей, "
        "кэш, не живой поиск. Даты и перевозчики могут отсутствовать. Условия тарифов (багаж, возврат) не "
        "сопоставлены. Эти данные не участвуют в расчёте сигналов.")


class UpstreamError(RuntimeError):
    pass


def token() -> str | None:
    return os.environ.get("TRAVELPAYOUTS_TOKEN") or None


def enabled() -> bool:
    return token() is not None


_cache: dict[tuple[str, str], tuple[float, dict]] = {}


def _http_get(url: str, headers: dict) -> dict:
    """GET JSON. Separate function so tests can replace it."""
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=TIMEOUT_S) as resp:  # noqa: S310 (fixed https URL)
        return json.loads(resp.read().decode("utf-8"))


def _fetch_calendar(origin: str, destination: str, month: str) -> dict:
    params = {
        "origin": origin,
        "destination": destination,
        "depart_date": month,  # YYYY-MM
        "calendar_type": "departure_date",
        "currency": "usd",
    }
    url = f"{API_URL}?{urllib.parse.urlencode(params)}"
    try:
        payload = _http_get(url, {"X-Access-Token": token() or "", "Accept": "application/json"})
    except urllib.error.HTTPError as exc:
        raise UpstreamError(f"Aviasales API HTTP {exc.code}") from exc
    except (urllib.error.URLError, TimeoutError, OSError, ValueError) as exc:
        raise UpstreamError(f"Aviasales API unreachable ({type(exc).__name__})") from exc
    if not isinstance(payload, dict) or payload.get("success") is False:
        raise UpstreamError(f"Aviasales API error: {payload.get('error') if isinstance(payload, dict) else 'bad payload'}")
    return payload


def _parse_dt(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def summarise(payload: dict, airline_names: dict[str, str], now: datetime | None = None) -> list[dict]:
    """Lowest fare per airline from a calendar payload. Skips expired and past offers."""
    now = now or datetime.now(timezone.utc)
    best: dict[str, dict] = {}
    data = payload.get("data") or {}
    items = data.values() if isinstance(data, dict) else data
    for item in items:
        if not isinstance(item, dict):
            continue
        price, airline = item.get("price"), item.get("airline")
        if not isinstance(price, (int, float)) or not airline:
            continue
        expires = _parse_dt(item.get("expires_at"))
        departs = _parse_dt(item.get("departure_at"))
        if (expires and expires < now) or (departs and departs < now):
            continue
        current = best.get(airline)
        if current is None or price < current["min_fare_usd"]:
            best[airline] = {
                "code": airline,
                "name": airline_names.get(airline, airline),
                "min_fare_usd": price,
                "departure_at": item.get("departure_at"),
                "transfers": item.get("transfers"),
                "flight_number": item.get("flight_number"),
            }
    return sorted(best.values(), key=lambda a: (a["min_fare_usd"], a["code"]))


def route_fares(route_id: str, airline_names: dict[str, str], month: str | None = None) -> dict:
    """Live lowest fares per airline for one route and month (cached for 30 minutes)."""
    month = month or datetime.now(TASHKENT).strftime("%Y-%m")
    origin, dest = route_id.split("-", 1)
    dest = CITY_CODE.get(route_id, dest)
    base = {
        "data_mode": "live",
        "source": "travelpayouts",
        "enabled": enabled(),
        "route_id": route_id,
        "month": month,
        "currency": "USD",
        "note": NOTE,
    }
    if not enabled():
        return {**base, "fetched_at": None, "airlines": [], "lowest_fare_usd": None,
                "error": "TRAVELPAYOUTS_TOKEN не задан: реальные цены отключены."}

    key = (route_id, month)
    hit = _cache.get(key)
    if hit and time.monotonic() - hit[0] < CACHE_TTL_S:
        return hit[1]

    payload = _fetch_calendar(origin, dest, month)
    airlines = summarise(payload, airline_names)
    result = {
        **base,
        "fetched_at": now_iso(),
        "airlines": airlines,
        "lowest_fare_usd": airlines[0]["min_fare_usd"] if airlines else None,
        "error": None if airlines else "Aviasales не вернул актуальных цен для этого маршрута и месяца.",
    }
    _cache[key] = (time.monotonic(), result)
    return result


def clear_cache() -> None:
    _cache.clear()

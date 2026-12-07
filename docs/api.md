# API reference

The backend exposes a JSON REST API under `/api`. Interactive OpenAPI documentation is available at
<http://localhost:8000/docs> when the server is running.

Base URL (local): `http://localhost:8000`

## Conventions

| Rule | Detail |
|---|---|
| Unknown values | `null`, never `0` or `""`. `0` is a real zero (for example 0 flights). |
| Percentages | Numbers in percent units with 1 decimal: `28.6` means +28.6%. |
| Money | USD, number without a currency symbol. |
| Dates | `date` and `week_start` are `YYYY-MM-DD`; `last_updated`, `created_at`, `decided_at` are ISO 8601. |
| Text | Plain text. The frontend never renders HTML from the API. |
| Errors | Non-2xx with `{"detail": "..."}`. `404` for an unknown route or alert, `422` for an invalid body, `502` for an upstream connector failure. |

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Service status, advisor mode (`llm` or `fallback`), provider and model |
| GET | `/api/summary` | KPIs: monitored routes, competitors, open alerts by severity, data mode |
| GET | `/api/routes` | All routes, sorted by highest threat score; routes without alerts last |
| GET | `/api/routes/{route_id}` | Carriers on the route (HY first), 12-week history, events, alerts |
| GET | `/api/events?route_id=&limit=20` | Market events, newest first (`limit` 1–1000) |
| GET | `/api/alerts?status=new` | Alerts sorted by score; `status` is `new`, `accepted` or `ignored` |
| POST | `/api/alerts/{id}/decision` | Record an analyst decision, returns the updated alert |
| POST | `/api/ask` | Ask the AI advisor a question |
| GET | `/api/live-fares?month=YYYY-MM` | Aviasales lowest fares for all routes (requires `TRAVELPAYOUTS_TOKEN`) |
| GET | `/api/live-fares/{route_id}` | Same, for one route |
| POST | `/api/demo/reset` | Rebuild the synthetic demo database (wipes decisions and scenario edits) |
| POST | `/api/demo/scenario` | Overwrite one carrier's latest week, re-run detection, return the resulting alert or `null` |

`/api/demo/*` are demonstration helpers. They are unauthenticated and must not be exposed outside localhost.

## Examples

### `GET /api/summary`

```json
{
  "data_mode": "synthetic",
  "last_updated": "2026-12-05T08:00:00",
  "routes_monitored": 8,
  "competitors_tracked": 6,
  "open_alerts": { "high": 1, "medium": 1, "opportunity": 1 }
}
```

`data_mode` is `synthetic` for the demo database, or the classification given at CSV import
(`analyst_supplied`, `unverified_external`, `synthetic`).

### `GET /api/routes`

```json
[
  {
    "route_id": "TAS-MOW",
    "city_name": "Moscow",
    "hy_flights_per_week": 21,
    "competitor_flights_per_week": 32,
    "hy_capacity_share_pct": 36.6,
    "hy_min_fare_usd": 214,
    "lowest_competitor_fare_usd": 171,
    "max_threat_score": 72,
    "status": "high"
  }
]
```

`hy_capacity_share_pct` is HY's share of **scheduled seats** among monitored carriers, not passenger share.

### `GET /api/routes/{route_id}`

```json
{
  "route_id": "TAS-MOW",
  "city_name": "Moscow",
  "airlines": [
    { "code": "HY", "name": "Uzbekistan Airways", "flights_per_week": 21, "min_fare_usd": 214, "aircraft_type": "A320neo" }
  ],
  "history": [
    { "week_start": "2026-09-14", "airline_code": "HY", "flights_per_week": 21, "min_fare_usd": 212, "seats_per_week": 3906 }
  ],
  "events": [],
  "alerts": []
}
```

`events` and `alerts` use the same item shapes as `/api/events` and `/api/alerts`.

### `GET /api/events`

```json
[
  {
    "id": 4,
    "date": "2026-12-04",
    "airline_code": "C6",
    "route_id": "TAS-DXB",
    "type": "new_route",
    "title": "Centrum Air launches Tashkent–Dubai",
    "summary": "…",
    "source_name": "synthetic",
    "source_url": null
  }
]
```

`type` is one of `new_route`, `frequency_change`, `promo`, `news`.

### `GET /api/alerts`

```json
[
  {
    "id": 1,
    "route_id": "TAS-MOW",
    "airline_code": "SU",
    "type": "capacity_increase",
    "severity": "high",
    "threat_score": 72,
    "metrics": {
      "flights_before": 14, "flights_after": 18, "flights_change_pct": 28.6,
      "fare_before_usd": 208.5, "fare_after_usd": 171, "fare_change_pct": -18,
      "hy_capacity_share_before_pct": 39.9, "hy_capacity_share_after_pct": 36.6
    },
    "score_components": { "capacity_part": 28.6, "price_part": 27, "share_part": 6.6, "event_part": 10 },
    "explanation": "…",
    "explanation_mode": "fallback",
    "recommendation": "…",
    "status": "new",
    "created_at": "2026-12-05T08:00:00",
    "decided_by": null,
    "decided_at": null,
    "note": null
  }
]
```

- `type`: `new_entrant`, `capacity_increase`, `capacity_cut`, `price_drop` (one alert per route and competitor).
- `severity`: `high`, `medium`, `low`, `opportunity`.
- `*_before` values are the average over the 4 baseline weeks; `*_after` values are the latest week.

### `POST /api/alerts/{id}/decision`

Request:

```json
{ "decision": "accepted", "note": "Check December sales on TAS-MOW", "user": "analyst" }
```

`decision` is `accepted` or `ignored`; `note` is optional (max 2000 characters); `user` is free text
(max 100 characters) and is **not** an authenticated identity. Response: the updated alert.

### `POST /api/ask`

Request:

```json
{ "question": "Что делают конкуренты на маршруте Ташкент–Москва?" }
```

Response:

```json
{
  "answer": "ФАКТЫ (из данных): …",
  "facts_used": [ { "type": "route", "id": "TAS-MOW" }, { "type": "alert", "id": 1 }, { "type": "event", "id": 1 } ],
  "mode": "llm"
}
```

`mode` is `llm` only when the text was produced by the LLM **and** passed the number guard; otherwise it is
`fallback` and the answer comes from a template. The question may refer to an alert (`#1`), a route by code
or city name (English, Russian or Uzbek), a carrier, or the market as a whole. See
[ai-integration.md](ai-integration.md).

### `POST /api/demo/scenario`

```json
{ "route_id": "TAS-MOW", "airline_code": "SU", "flights_per_week": 24, "min_fare_usd": 171, "seats_per_flight": 180 }
```

Overwrites the latest week for that carrier, re-runs detection and returns the resulting alert, or `null` if no
rule fires.

## Notes

- CORS allows the Vite dev server (`localhost:5173`) and preview server (`localhost:4173`).
- The field-level contract agreed between the frontend and backend during development, including the reasoning
  behind each addition, is kept in [`frontend/docs/CONTRACT_NOTES.md`](../frontend/docs/CONTRACT_NOTES.md).

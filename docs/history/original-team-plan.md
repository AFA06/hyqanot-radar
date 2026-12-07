# Original Ideathon specification

> **Historical document.** This is the data, API and scoring specification the team agreed at the start of
> AI Ideathon 2026, when the project's working title was *AVIA RADAR*. It is kept because code comments refer to
> its sections. Where it differs from the current implementation, the implementation and the current
> documentation are authoritative:
>
> - API: [../api.md](../api.md) (the implementation added `city_name`, `seats_per_week`, `score_components`,
>   `explanation_mode`, decision fields and the `/api/demo/*` helpers).
> - Scoring: [../methodology.md](../methodology.md) (a new entrant's capacity part is 40; one alert per route and
>   competitor). The example values below are illustrative; the actual TAS-MOW score is 72.
> - Frontend: built with React + TypeScript, not Streamlit as first planned.
>
> Sections 1 (task split) and 6–8 (hackathon timeline and working notes) of the original plan are omitted.

Track: Aviation · Task 5 — Competitors and the market (challenge set by Uzbekistan Airways).

## 2. Data (all demo data is SYNTHETIC and labelled as such)

Mentor confirmed: no real airline data will be given. Use real names, routes and aircraft,
but generated numbers. Every screen shows "Demo data — synthetic".

Our airline: `HY` (Uzbekistan Airways)

Competitors:
| code | name |
|---|---|
| SU | Aeroflot |
| C6 | Centrum Air |
| HH | Qanot Sharq |
| TK | Turkish Airlines |
| FZ | flydubai |
| KC | Air Astana |

Routes (8):
TAS-MOW, TAS-LED, TAS-IST, TAS-DXB, TAS-ALA, TAS-ICN, TAS-DEL, TAS-JED

History: 12 weeks of weekly data per (route, airline).

Planted demo scenarios (generator must create these so the demo is guaranteed):
1. TAS-MOW: SU goes from 14 to 18 weekly flights in the last week and cuts its minimum
   fare by about 18%. Expected: HIGH threat.
2. TAS-DXB: C6 launches the route (0 to 4 weekly flights) plus a promo event. Expected: MEDIUM.
3. TAS-IST: TK reduces from 14 to 10 weekly. Expected: OPPORTUNITY.
4. All other routes: normal noise only. Expected: no alert.

---

## 3. Database tables (SQLite)

```
airlines(code TEXT PK, name TEXT, is_own INTEGER)
routes(id TEXT PK, origin TEXT, destination TEXT, city_name TEXT)

weekly_flights(route_id, airline_code, week_start DATE, flights_per_week INT,
               aircraft_type TEXT, seats_per_week INT)

prices(route_id, airline_code, date DATE, min_fare_usd REAL, source TEXT)
  -- source = 'synthetic' for the demo; later 'travelpayouts' etc.

events(id INT PK, date DATE, airline_code, route_id NULL, type TEXT,
       title TEXT, summary TEXT, source_url TEXT, source_name TEXT)
  -- type in: new_route, frequency_change, promo, news

alerts(id INT PK, created_at, route_id, airline_code, type TEXT,
       severity TEXT, threat_score INT, metrics_json TEXT,
       explanation TEXT, recommendation TEXT,
       status TEXT DEFAULT 'new', decided_by TEXT NULL, decided_at NULL, note TEXT NULL)
  -- type in: capacity_increase, price_drop, new_entrant, capacity_cut
  -- severity in: high, medium, low, opportunity
  -- status in: new, accepted, ignored
```

---

## 4. API contract (backend implements, frontend consumes)

Base URL: `http://localhost:8000`

### GET /api/summary
```json
{
  "data_mode": "synthetic",
  "last_updated": "2026-12-06T08:00:00",
  "routes_monitored": 8,
  "competitors_tracked": 6,
  "open_alerts": {"high": 1, "medium": 1, "opportunity": 1}
}
```

### GET /api/routes
```json
[
  {
    "route_id": "TAS-MOW",
    "city_name": "Moscow",
    "hy_flights_per_week": 21,
    "competitor_flights_per_week": 32,
    "hy_capacity_share_pct": 39.6,
    "hy_min_fare_usd": 210,
    "lowest_competitor_fare_usd": 172,
    "max_threat_score": 82,
    "status": "high"
  }
]
```

### GET /api/routes/{route_id}
```json
{
  "route_id": "TAS-MOW",
  "airlines": [
    {"code": "HY", "name": "Uzbekistan Airways", "flights_per_week": 21,
     "min_fare_usd": 210, "aircraft_type": "A320neo"},
    {"code": "SU", "name": "Aeroflot", "flights_per_week": 18,
     "min_fare_usd": 172, "aircraft_type": "A321"}
  ],
  "history": [
    {"week_start": "2026-09-14", "airline_code": "SU", "flights_per_week": 14, "min_fare_usd": 209}
  ],
  "events": [ { "...": "same shape as /api/events items" } ],
  "alerts": [ { "...": "same shape as /api/alerts items" } ]
}
```

### GET /api/events?route_id=&limit=20
```json
[
  {"id": 7, "date": "2026-12-04", "airline_code": "C6", "route_id": "TAS-DXB",
   "type": "new_route", "title": "Centrum Air launches Tashkent–Dubai",
   "summary": "4 weekly flights from 15 January, launch promo fares.",
   "source_name": "synthetic", "source_url": null}
]
```

### GET /api/alerts?status=new
```json
[
  {
    "id": 1,
    "route_id": "TAS-MOW",
    "airline_code": "SU",
    "type": "capacity_increase",
    "severity": "high",
    "threat_score": 82,
    "metrics": {
      "flights_before": 14, "flights_after": 18, "flights_change_pct": 28.6,
      "fare_before_usd": 209, "fare_after_usd": 172, "fare_change_pct": -17.7,
      "hy_capacity_share_before_pct": 46.7, "hy_capacity_share_after_pct": 39.6
    },
    "explanation": "Aeroflot added 4 weekly flights and cut its lowest fare by 18%...",
    "recommendation": "Review fares on TAS-MOW; consider a promo on low-demand days...",
    "status": "new"
  }
]
```

### POST /api/alerts/{id}/decision
Request: `{"decision": "accepted" | "ignored", "note": "text", "user": "analyst"}`
Response: the updated alert object.

### POST /api/ask
Request: `{"question": "What are competitors doing on Tashkent–Moscow?"}`
Response:
```json
{
  "answer": "Short explanation in plain language...",
  "facts_used": [{"type": "alert", "id": 1}, {"type": "event", "id": 7}],
  "mode": "llm" 
}
```
`mode` is `"llm"` or `"fallback"`. The advisor may only use facts from the database.
It must never invent numbers. If data is missing, it says so.

---

## 5. Detection and scoring rules (simple, explainable)

Compare the latest week with the average of the previous 4 weeks, per (route, airline):

- capacity_increase: competitor flights up at least 20% or at least +3 per week
- capacity_cut: competitor flights down at least 20%  → opportunity
- price_drop: competitor min fare down at least 10%
- new_entrant: competitor had 0 flights before and more than 0 now

threat_score (0–100):
```
capacity_part = min(40, flights_change_pct * 1.0)          (only if positive)
price_part    = min(30, abs(fare_change_pct) * 1.5)        (only if fare dropped)
share_part    = min(20, (share_before - share_after) * 2)  (HY share loss, points)
event_part    = 10 if a matching event exists in the last 14 days else 0
threat_score  = round(capacity_part + price_part + share_part + event_part)
severity: >= 70 high, 40–69 medium, < 40 low; capacity_cut → opportunity
```


# AVIA RADAR — Team Plan & Shared Contract

Track: Aviation · Task 5 — Competitors and the market (Uzbekistan Airways)
Deadline: demo ready 11:00, submission 14:00 (Dec 6)

One sentence: Collects competitor flight frequencies, prices and market events in one place,
detects important changes, scores the threat to Uzbekistan Airways routes, and an AI advisor
explains what it means and suggests responses. The analyst makes the final decision.

---

## 1. Who does what

| Developer A — Frontend & Product (Isa) | Developer B — Backend & ML (teammate) |
|---|---|
| Dashboard (KPIs + route list) | Synthetic data generator |
| Route page: competitor comparison | SQLite database |
| Market event feed | Change detection (frequency, price) |
| Threat alerts list + approval (Accept / Ignore) | Threat scoring (0–100) |
| "Ask AI" chat box | AI advisor endpoint (LLM + fallback text) |
| 9-slide pitch + backup video | API endpoints (below) + tests |

Rule: the frontend starts on the mock JSON files from section 4 immediately.
When the backend is ready, switch the base URL. Neither waits for the other.

Recommended stack (both in Python, fastest for us):
- Backend: Python 3.11, FastAPI, SQLite, pandas
- Frontend: Streamlit (calls the FastAPI endpoints with `requests`)
- AI: Claude or OpenAI API with a template fallback, so the demo works without internet

---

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
The pitch can say: "The formula is transparent; with real data it can be calibrated or
replaced by a trained model."

---

## 6. Timeline (from now)

| Time | Developer A (frontend) | Developer B (backend) |
|---|---|---|
| 22:00–22:30 | Together: read this file, create GitHub repo, agree on the contract | same |
| 22:30–01:30 | Streamlit pages on mock JSON | Generator + DB + detection + endpoints |
| 01:30–02:30 | Integration: switch to the real API, fix mismatches | same |
| 02:30–04:00 | Ask-AI box, approve/ignore buttons, polish | LLM advisor + fallback + tests |
| 04:00–08:00 | Sleep (at least 3 hours) | Sleep |
| 08:00–10:30 | 9 slides, rehearsal, record 1-min backup video | Bug fixes, demo data check |
| 10:30 | Show the prototype to the mentor (book the slot) | |
| 11:00 | DEMO FROZEN, no new features | |
| 14:00 | Submit slides + demo link/video | |

Definition of done for the demo:
1. Dashboard opens and shows 8 routes with the synthetic badge.
2. TAS-MOW shows a HIGH alert with numbers and an explanation.
3. Analyst clicks Accept, the status changes and is saved.
4. "Ask AI" answers a question about TAS-MOW using only database facts.
5. Works with the internet off (fallback mode).

---

## 7. Prompt for Developer B (paste into Claude Code)

```
You are building the backend for "AVIA RADAR", a hackathon prototype for Uzbekistan Airways
(competitor monitoring). Read AVIA_RADAR_TEAM_PLAN.md in this repo and follow sections 2–5
exactly. The API contract in section 4 is fixed: do not rename fields.

Build in /backend:
1. generate_data.py: creates SQLite db with 12 weeks of synthetic data for the airlines and
   routes in section 2, including the 3 planted scenarios. Deterministic (fixed random seed).
2. detection.py: implements the rules and threat_score from section 5, writes alerts table.
3. advisor.py: answers questions using only DB facts. Use an LLM if an API key env var is
   set; otherwise a template-based fallback. Never invent numbers.
4. main.py: FastAPI app with all endpoints from section 4, CORS enabled.
5. tests/: pytest tests proving scenario 1 is high, scenario 2 is medium, scenario 3 is an
   opportunity, normal routes produce no alerts, and the decision endpoint persists status.
Use Python 3.11, FastAPI, pandas, SQLite. Provide README run commands. Run the tests.
```

## 8. Prompt for Developer A (paste into Claude Code)

```
You are building the frontend for "AVIA RADAR", a hackathon prototype for Uzbekistan Airways
(competitor monitoring). Read AVIA_RADAR_TEAM_PLAN.md in this repo. The API contract in
section 4 is fixed.

Build in /frontend with Streamlit (Python only):
1. A config flag USE_MOCK: when true, read JSON files from /frontend/mock/ that exactly match
   the contract examples in section 4 (create these mock files, including the 3 scenarios);
   when false, call http://localhost:8000.
2. Pages: Dashboard (KPI cards + route table sorted by threat score, colour by severity),
   Route detail (competitor table, 12-week line charts for flights and fares, events, alerts),
   Alerts (list with Accept / Ignore buttons calling the decision endpoint, optional note),
   Ask AI (text box calling /api/ask, shows answer and which facts were used).
3. A visible "Demo data — synthetic" badge on every page.
4. Clean professional look, no decorative effects. Interface text in Uzbek (Latin) or
   Russian; route and airline names in English.
Provide README run commands. Run it and check every button works in mock mode.
```

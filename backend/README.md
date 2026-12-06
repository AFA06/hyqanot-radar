# AVIA RADAR — Backend

FastAPI + SQLite service for the AVIA RADAR prototype (Uzbekistan Airways competitor monitoring).
It serves synthetic competitor data, detects changes, scores threats, records analyst decisions,
and answers questions through an AI advisor that falls back to templates offline.

**All data is synthetic.** Real airline names and routes, generated numbers.

## Run

Needs Python 3.11 or newer. Pick one of these two ways.

**With uv:**

```bash
cd backend
uv sync
uv run uvicorn main:app --port 8000
```

**With pip:**

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --port 8000
```

On first start the API creates `backend/data/avia_radar.db` with the synthetic data and runs detection.
On later starts it keeps the database, and all analyst decisions with it.

Check that it runs: <http://localhost:8000/health> and <http://localhost:8000/docs>.

### AI advisor (optional)

Without a key, `/api/ask` answers from templates (`"mode": "fallback"`). Everything works offline.
To use Claude, create `backend/.env` from `.env.example` and set:

```
ANTHROPIC_API_KEY=sk-ant-...
```

**Or Groq** (OpenAI-compatible, used for the Ideathon demo):

```
AVIA_LLM_PROVIDER=groq
GROQ_API_KEY=gsk_...
AVIA_LLM_MODEL=openai/gpt-oss-20b
```

The free Groq tier allows 8,000 tokens per minute (one brief uses about 1,350). On HTTP 429 the
advisor waits once if Groq asks for 3 s or less, otherwise it returns the template answer.

`.env` is gitignored; never commit it. The default model is `claude-opus-5-5` at low effort. Set
`AVIA_LLM_MODEL=claude-haiku-5-5` for faster answers. `AVIA_LLM_ENABLED=0` forces fallback mode
even when a key is present. `/health` shows which mode is active.

### Real fares from Aviasales (optional)

`GET /api/live-fares` (all routes) and `GET /api/live-fares/{route_id}` return **real** lowest fares
per airline from the Aviasales Data API (Travelpayouts, endpoint `/v1/prices/calendar`, USD).
They are shown **side by side** with the demo and never change the synthetic data, detection or alerts.
`?month=YYYY-MM` picks the month (default: the current month).

To switch them on:
1. Register at travelpayouts.com and connect the Aviasales program to get an API token.
2. Put the token in `backend/.env` as `TRAVELPAYOUTS_TOKEN=...`. It stays on the server and must never
   go into the frontend's `VITE_*` variables.

Without a token, the endpoints answer `"enabled": false`. If Aviasales is unreachable or rejects the
token, they return HTTP 502. Results are cached for 30 minutes.

These are cached prices from recent Aviasales user searches, not a live search, so some dates or
airlines can be missing. It is the lowest advertised fare only; baggage and refund conditions are
not compared. Aviasales has no schedule data, so flights per week and seats still need another
source (e.g. OAG, Cirium, AeroDataBox).

### Reset the demo

```bash
python generate_data.py
```

You can also call `POST /api/demo/reset`. Either way the database is rebuilt and all decisions and
scenario edits are wiped.

## Tests

```bash
uv run pytest
```

or `python -m pytest` inside the venv. The tests cover:
- the three planted scenarios with their exact scores, and no alerts on quiet routes;
- every response compared with the frontend's reference mocks (`tests/fixtures/frontend_mock/`);
- decisions persisting across a restart, and the re-detection rules;
- the advisor's offline answers and its number guard;
- the live-fares client, using a sample payload (no network).

## Endpoints

| Method | Path | Notes |
|---|---|---|
| GET | `/api/summary` | KPIs; `open_alerts` counts `status = new` by severity |
| GET | `/api/routes` | Sorted by `max_threat_score`; routes without alerts last (`null`, `"normal"`) |
| GET | `/api/routes/{route_id}` | Carriers (HY first), 12-week history with `seats_per_week`, events, alerts. 404 if unknown |
| GET | `/api/events?route_id=&limit=20` | Newest first |
| GET | `/api/alerts?status=new` | Sorted by `threat_score`. Adds `score_components` and `explanation_mode` |
| POST | `/api/alerts/{id}/decision` | `{"decision": "accepted" \| "ignored", "note": "...", "user": "analyst"}` → updated alert |
| POST | `/api/ask` | `{"question": "..."}` → `{answer, facts_used, mode}` |
| GET | `/api/live-fares?month=YYYY-MM` | Real Aviasales lowest fares per airline for all routes (needs `TRAVELPAYOUTS_TOKEN`) |
| GET | `/api/live-fares/{route_id}` | Same, for one route |
| POST | `/api/demo/reset` | Rebuild the database → `{"ok": true}` |
| POST | `/api/demo/scenario` | `{route_id, airline_code, flights_per_week, min_fare_usd, seats_per_flight}` → overwrites the latest week, re-runs detection, returns that alert or `null` |

Shapes follow `AVIA_RADAR_TEAM_PLAN.md` section 4 and `frontend/docs/CONTRACT_NOTES.md`.
CORS allows the Vite dev server (`localhost:5173`) and preview (`localhost:4173`).

## How it works

- **Data** (`app/services/generator.py`): a Python port of the frontend's generator (same seed and
  PRNG), so the numbers equal the frontend's mocks exactly. There are 8 routes, 7 carriers, 12 weeks
  and 5 market events. The demo clock is fixed at 2026-12-05 08:00 (Tashkent).
- **Detection** (`app/services/detection.py`, `scoring.py`): the latest week is compared with the
  average of the 4 weeks before it, per route and competitor, using the plan's section 5 formula.
  The agreed additions: a new entrant scores 40 for capacity; there is one alert per route and
  competitor; type priority is new_entrant > capacity_cut > capacity_increase > price_drop.
  Results: TAS-MOW 72 (high), TAS-DXB 61 (medium), TAS-IST 10 (opportunity).
- **Alert identity and decisions**: an alert's id stays fixed for its route and competitor.
  Re-running detection on unchanged data keeps the alert and its decision. If a scenario edit
  changes the alert's numbers, the alert reopens as `new`, because the earlier decision was made
  on different facts.
- **Advisor** (`app/services/advisor.py`): first it picks the facts the question is about (alert
  `#N`, a route by code or city name in English, Russian or Uzbek, an airline, or an overview).
  Then it asks Claude to explain only those facts. After that, every number in Claude's answer is
  checked against the facts. If any number is not found there, the answer is discarded and the
  template answer is returned instead. Timeouts, errors and refusals also fall back to the template.

## Known limitations

- Capacity alerts look at **frequency** (flights per week). A competitor that switches to a larger
  aircraft at the same frequency adds seats but raises no alert. The seat share still shows the change.
- Seat counts per aircraft type are assumptions, not airline configuration data.
- Sales, load factor and revenue are not in the data. The advisor says so instead of guessing.

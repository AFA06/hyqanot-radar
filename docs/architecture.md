# Architecture

HYQANOT RADAR has two parts: a Python backend that owns the data, the detection engine and the AI advisor,
and a React frontend that the analyst works in. The frontend can also run without the backend, as a
browser-only simulation (this is how the public demo works).

```mermaid
flowchart TB
    subgraph Ingestion
        GEN["generate_data.py<br/>synthetic generator (fixed seed)"]
        CSV["import_csv.py<br/>analyst CSV, validated"]
    end
    subgraph Backend["backend/ · FastAPI + SQLite"]
        DB[(SQLite database)]
        DET["detection.py<br/>latest week vs 4-week baseline"]
        SCO["scoring.py<br/>rules + 0–100 score"]
        ADV["advisor.py<br/>fact selection · LLM · number guard · templates"]
        VIEWS["views.py<br/>API response shapes"]
        API["FastAPI routes<br/>/api/*"]
    end
    subgraph Frontend["frontend/ · React 19 + TypeScript + Vite"]
        HTTP["api/client.ts<br/>server mode"]
        MOCK["mock/ + domain/<br/>local simulation"]
        PAGES["pages/<br/>Overview · Route · Signals · AI analyst · Scenario · Settings · Report"]
    end
    LLM[("Groq / Anthropic")]

    GEN --> DB
    CSV --> DB
    DB --> DET
    DET --> SCO
    SCO -->|alerts| DB
    DB --> VIEWS --> API
    DB --> ADV
    ADV <-->|selected facts| LLM
    ADV --> API
    API <--> HTTP --> PAGES
    MOCK --> PAGES
```

## Backend (`backend/`)

| Module | Responsibility |
|---|---|
| `main.py`, `app/api/app.py` | FastAPI application, CORS for the Vite dev and preview servers, `/health` |
| `app/api/routes.py` | REST endpoints under `/api` (see [api.md](api.md)) |
| `app/core/config.py` | Settings from environment variables; fixed demo clock (2026-12-05 08:00, Tashkent) |
| `app/core/db.py` | SQLite schema and sessions |
| `app/services/generator.py` | Deterministic synthetic dataset with three planted scenarios |
| `app/services/dataset.py` | Loads observations into an in-memory view (weeks, baseline, seat share) |
| `app/services/detection.py` | Runs the rules for every route and competitor and maintains the alerts table |
| `app/services/scoring.py` | Pure functions: rule evaluation, score components and severity |
| `app/services/advisor.py` | Fact selection, LLM call, number guard, template fallback |
| `app/services/templates.py` | Offline explanation and recommendation texts |
| `app/services/lifecycle.py` | Build or reset the database, apply analyst scenarios |
| `app/services/live_fares.py` | Optional Aviasales (Travelpayouts) fare connector, inactive without a token |
| `import_csv.py` | Command-line CSV import into a separate database |

### Data model (SQLite)

| Table | Contents |
|---|---|
| `airlines` | Carrier code, name, whether it is the own carrier (HY) |
| `routes` | Route id (`TAS-MOW`), origin, destination, city name |
| `weekly_flights` | Per route, carrier and week: flights, aircraft type, scheduled seats, `source` |
| `prices` | Per route, carrier and week: lowest advertised one-way fare in USD, `source` |
| `events` | Dated market events (new route, frequency change, promo, news) with source fields |
| `pairs` | Stable id per (route, competitor); used as the alert id |
| `alerts` | Signal type, severity, score, metrics, score components, texts, decision status, analyst, time, note |
| `meta` | Import metadata: data classification, import time, file SHA-256, row counts, reference date |

### Alert lifecycle

1. Detection evaluates every (route, competitor) pair. The alert id is the pair's id, so it never moves.
2. If the alert's type and metrics are unchanged on a re-run, the alert and its decision are kept as they are.
3. If the facts change (for example after a scenario edit), the alert is recomputed and reopened as `new`,
   because the earlier decision was made on different facts.
4. If no rule fires any more, the alert is removed.
5. A decision (`accepted` or `ignored`) stores the analyst name as typed, a timestamp and an optional note.

## Frontend (`frontend/`)

| Directory | Responsibility |
|---|---|
| `src/api/` | Contract types and the HTTP client (server mode) |
| `src/mock/` | Synthetic generator and a mock client with the same interface (local simulation, `localStorage`) |
| `src/domain/` | Pure logic shared by the simulation: detection, scoring, templates, offline advisor, CSV export |
| `src/state/` | Application state, explicit data-mode switch, hash router |
| `src/pages/` | Overview, Route, Alert workspace, Alerts journal, Scenario editor, AI analyst, Settings, Report |
| `src/ui/` | Shared components: charts, route map (pre-projected basemap), answer rendering, brand |
| `src/i18n/ru.ts` | Interface strings (Russian) |
| `scripts/build-basemap.mjs` | Projects Natural Earth 1:110m data at build time into `src/ui/basemap.generated.ts` |

## Runtime modes

| Mode | How it is selected | Data | AI |
|---|---|---|---|
| **Server mode** | *Данные и настройки → Сервер аналитики*, or `VITE_DATA_MODE=api` | Backend API | LLM if a key is configured on the server, otherwise templates |
| **Local simulation** | Default for `npm run dev`; forced in the public build (`VITE_PUBLIC_DEMO=1`) | Generated in the browser, stored in `localStorage` | Templates only, labelled |

In server mode a backend failure produces a visible error. The frontend never substitutes simulated data for
server data.

## Design decisions

- **The engine is authoritative.** Facts tables and score breakdowns come from deterministic code. The LLM only
  writes commentary and is checked against the facts.
- **Two scoring implementations.** Scoring exists in Python (backend) and TypeScript (browser simulation) so the
  public demo works without a server. Tests keep the two aligned on the reference scenarios; a production
  version would keep a single implementation.
- **Secrets stay on the server.** LLM and connector keys are read from `backend/.env`. No key is ever placed in a
  `VITE_*` variable, because those are embedded in the browser bundle.
- **Localhost only.** The development servers bind to localhost. The prototype has no authentication and must
  not be exposed to a network (see [limitations.md](limitations.md)).

# HYQANOT RADAR

A commercial-intelligence, triage and decision-support prototype for airline revenue-management and
network analysts, built for AI Ideathon 2026 (challenge partner: Uzbekistan Airways, HY).

It works on **competitor observations**: weekly flights and lowest advertised fares per competitor on HY's
routes from Tashkent. It flags material changes, ranks threats with a transparent and configurable
heuristic, and an LLM drafts a commercial brief. An analyst reviews the evidence and accepts or rejects
each signal with a comment. The system never changes fares or schedules.

It is a working prototype, **not a production system**. It does not collect market data itself and does
not replace existing airline intelligence tools. All demo data is synthetic.

## What works today

| Area | Status |
|---|---|
| Change detection (latest week vs average of the 4 previous weeks) | Working, deterministic, offline |
| Priority score 0–100 with full breakdown | Working; **uncalibrated** heuristic (see Scoring limitations) |
| Opportunities (competitor capacity cuts) | Shown as a separate category, not ranked by score |
| LLM commercial brief (Groq `openai/gpt-oss-20b`, or Anthropic) | Working; number-checked; labelled LLM or template |
| Offline fallback | Template brief, labelled as such |
| Analyst decisions (accept / reject, comment) | Stored in SQLite, survive restarts; **no authenticated identity** |
| Scenario editor ("what if") | Recalculates in the browser; labelled as an analyst hypothesis |
| CSV import (command line) | Working; builds a separate database; see below |
| Aviasales / Travelpayouts connector | Prepared, **inactive** (no token), not used in scoring |
| Public backup demo (GitHub Pages) | Browser-only simulation, no server, no LLM |
| Geographic route map | Natural Earth 1:110m, pre-projected at build time; offline; schematic great-circle lines, not flown tracks or live aircraft |

## Architecture

```
frontend/   React 19 + TypeScript (Vite). Overview, signal workspace, AI analyst, scenario editor, settings.
backend/    Python FastAPI + SQLite. Generator, CSV import, detection, scoring, AI advisor, decisions API.
docs/       Benchmark protocol and materials.
```

- **Engine (authoritative):** detection and scoring are plain Python. The facts table and score breakdown
  on each signal page come from the engine; these are the numbers that count.
- **AI advisor (commentary):** selects the database facts relevant to the question and asks the LLM for
  four sections: facts, hypotheses, missing information, next steps. Every number in the answer must
  appear in those facts or in the method constants (baseline weeks, thresholds, event window); otherwise
  the template brief is shown. Numbers typed by the user are **not** trusted facts.
- **Two frontend modes:** server mode (FastAPI) or local simulation (browser only). In server mode a
  failure shows an error; the app never silently substitutes simulated data.
- Scoring exists twice (Python backend and TypeScript simulation). Tests keep the baseline aligned; a
  pilot would keep one implementation.

## Start

```bash
./start-demo.sh
```

Open <http://localhost:5173>. The server runs at <http://localhost:8000> (`/health`). Both bind to
`127.0.0.1` only. The first run creates `backend/.venv`, installs dependencies and copies
`backend/.env.example` to `backend/.env`. If the header shows "Режим: локальная симуляция", choose
**Сервер аналитики** in **Данные и настройки**.

Reset the demo (wipes decisions): `curl -X POST localhost:8000/api/demo/reset`.
Full walkthrough and verification results: [FINAL_DEMO.md](FINAL_DEMO.md).

## AI configuration

In `backend/.env` (gitignored; keys stay on the server, never in `VITE_*` variables):

| Variable | Notes |
|---|---|
| `AVIA_LLM_PROVIDER` | `groq` (demo) or `anthropic` |
| `GROQ_API_KEY`, `AVIA_LLM_MODEL=openai/gpt-oss-20b` | Groq, OpenAI-compatible API |
| `ANTHROPIC_API_KEY` | if `AVIA_LLM_PROVIDER=anthropic` |
| `TRAVELPAYOUTS_TOKEN` | optional, Aviasales connector |

Without a key everything runs on labelled template briefs.

## Data provenance

- **Demo data:** synthetic. Real airline names and route codes, generated numbers; seat counts per aircraft
  are assumptions. Every row has a `source` value (`synthetic`, `analyst_scenario`, or the CSV's source).
- **CSV import:** observations supplied by an analyst. Classified `unverified_external` by default (or
  `analyst_supplied` / `synthetic`). The UI labels imported data "не проверены" and never as verified
  airline data. Import time, file SHA-256 and the reference date are stored in the database.
- **Not in the data:** sales, load factor, revenue, fare conditions (baggage, refunds). Seat share is a
  share of **scheduled seats**, not passengers.

## CSV import (command line)

```bash
cd backend
.venv/bin/python import_csv.py weekly.csv [--events events.csv] --db data/imported.db \
    [--classification unverified_external|analyst_supplied|synthetic] [--as-of YYYY-MM-DD]
AVIA_DB_PATH=data/imported.db .venv/bin/uvicorn main:app --port 8001
```

Same format as `frontend/benchmark/weekly_synthetic.csv`. The import validates columns, codes, dates,
non-negative numbers, duplicate keys and at least 5 weeks of history; it collects all errors and writes
nothing on failure. It only creates a fresh database and refuses the demo database. Blank fare or seats
stay unknown. A carrier row that is missing in a week is treated by the unchanged engine as 0 flights,
so gaps in a file can look like capacity changes. There is no upload screen. Do not call
`/api/demo/reset` on a server running an imported database (it rebuilds the synthetic demo).
Details: [backend/README.md](backend/README.md).

## AI limitations

- The number check blocks invented or user-supplied numbers. It does **not** catch wrong meaning made of
  correct numbers (a reversed direction, the wrong airline, an unjustified causal claim). The engine's
  tables are authoritative and the analyst reviews every brief.
- Answers with outcome claims (revenue or passenger loss) are discouraged by the prompt, not blocked.
- Groq's free tier allows a few briefs per minute; beyond that the labelled template is shown.

## Scoring limitations

The score is an **uncalibrated, configurable triage heuristic**:
`min(40, frequency growth %) + min(30, |fare cut %| × 1.5) + min(20, HY seat-share loss p.p. × 2) + 10 if a
related event in 14 days`; high ≥ 70, medium ≥ 40. Weights are placeholders until calibrated against an
airline's historical decisions. Known problem cases (tested on the engine, deliberately **not** tuned away):

| Case | Result | Problem |
|---|---|---|
| Competitor adds 1 weekly flight on a thin route (2 → 3) | 50, medium | Small absolute change scores high |
| Competitor halves its fare, no schedule change, no event | 30, low | Fare-only signals are capped at 30 |
| Same fare halving on Moscow | 40, medium | Reaches medium only via the event bonus |
| Competitor upgauges 180 → 400 seats at the same frequency | no signal | Capacity is measured in flights only |
| Competitor leaves the route entirely | opportunity, score 10 | Opportunity size is not measured |

Calibration requirements for a pilot: analyst labels per signal (useful / false alarm / missed),
seat-based capacity, absolute as well as relative thresholds, fare signals that stand alone, and an
opportunity measure.

## Security limitations

Prototype only: no login, no roles, decisions record a typed name (not an authenticated identity), no
rate limit on `/api/ask`, and `/api/demo/reset` is unauthenticated. The demo is bound to `127.0.0.1` and
must not be exposed. A pilot requires SSO, role-based access, an authenticated decision history, rate
limiting, internal hosting and data-governance agreements.

## Benchmark

`docs/benchmark/` holds a counterbalanced protocol (manual vs app-assisted, two comparable exercises),
instructions, timing sheet, accuracy checklist, a separate answer key and a results template.
**No results have been measured yet.** Any result will be reported with its sample size and labelled
indicative; it is not a measurement of airline employee productivity or company savings.

## What we claim, and what we do not

| We can claim | We do not claim |
|---|---|
| Deterministic detection and a transparent score that works offline | Real-time or real market data |
| A real LLM brief, labelled, with numbers checked against the database | That the AI never hallucinates |
| Decisions persist across restarts | An audit-ready or authenticated decision trail |
| A visible error instead of substituted data when the server fails | Active Aviasales integration |
| Works offline with labelled templates | Calibrated or commercially validated scoring |
| CSV import of analyst-supplied observations into a separate database | Measured productivity gains or savings |
| Tests for logic and API contracts (on synthetic data) | Replacing existing airline intelligence systems |

## Proposed pilot (8–12 weeks)

| Weeks | Work |
|---|---|
| 0–2 | Data agreement; file import from the airline's licensed schedule and fare exports; SSO, roles, authenticated decision history, rate limiting, internal hosting |
| 2–6 | Shadow mode: 2–3 analysts use it alongside the current process and label every signal |
| 6–10 | Calibrate weights and thresholds on those labels; engine renders all facts and the LLM writes commentary only; one scoring implementation |
| 10–12 | Measure time per reviewed signal, false-alarm and miss rates, brief accuracy; go / no-go |

Success criteria agreed before the start: lower time per reviewed signal, miss rate no worse than the
current process, no numeric errors in saved decisions.

## Public backup demo and branches

- <https://afa06.github.io/hyqanot-radar/> (`gh-pages`): browser-only simulation, no server, no LLM.
- `main` release; tag `demo-stable` marks the release before the premium UI (rollback point).
- `feat/frontend`, `feat/data-ai`: original branches. `integration/final-demo`: first integration.

Map data: Natural Earth (public domain) via `world-atlas`; regenerate with `node frontend/scripts/build-basemap.mjs 110m`.

Never commit API keys, tokens, `.env` files or database files.

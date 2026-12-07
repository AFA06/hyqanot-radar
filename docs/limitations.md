# Data sources, limitations and claims

HYQANOT RADAR is a working prototype. This page lists what it does and does not do today, so that the
product can be evaluated on accurate terms.

## Data provenance

| Source | Status | Notes |
|---|---|---|
| **Synthetic demo dataset** | Active | Real airline names and route codes, generated numbers. Deterministic (fixed seed). Seats per aircraft are assumptions. Every row has `source = synthetic`. |
| **CSV import** (command line) | Active | Analyst-supplied observations in a separate database. Classified `unverified_external` (default), `analyst_supplied` or `synthetic`. Imported data is never labelled as verified. Import time, file SHA-256, row counts and the reference date are stored. |
| **Aviasales / Travelpayouts** fare connector | Prepared, inactive | `/api/live-fares` works with a `TRAVELPAYOUTS_TOKEN`. No token is configured, it has no screen, and it never feeds detection or scoring. Its data would be a 30-minute cache of user searches, not real-time fares, with no schedule data. |
| **Live airline schedule or fare feeds** (OAG, Cirium, airline exports) | Not implemented | The pilot plan starts with file import from licensed exports. The prototype does not scrape websites. |

The demo data covers 8 routes from Tashkent, HY plus 6 competitors, 12 weeks of history and 5 market events.

### Not in the data

- Sales, bookings, load factor and revenue. The AI says so instead of guessing.
- Fare conditions (baggage, refunds, change fees). Fares are the **lowest advertised one-way** fares.
- Passenger numbers. Seat share is the share of **scheduled seats** among monitored carriers.

## Analytical limitations

- The priority score is an **uncalibrated heuristic** for review order, not a probability or a forecast.
  Known weak cases are listed in [methodology.md](methodology.md#known-weak-cases).
- Capacity signals look at flights per week. An aircraft upgauge at the same frequency raises no signal.
- Missing rows in imported data count as zero flights and can look like capacity changes.
- Detection quality has only been demonstrated on planted scenarios. It needs real data and analyst labels to
  be evaluated.
- Scoring exists in two implementations (Python and TypeScript). Tests keep them aligned on the reference
  scenarios.

## AI limitations

- The number guard rejects invented numbers, but not wrong meaning made of correct numbers.
- Outcome claims are discouraged by the prompt, not blocked by code.
- The public demo has no LLM; its answers are labelled templates.
- Free-tier LLM rate limits cause template answers under load.

Details: [ai-integration.md](ai-integration.md).

## Security limitations

The prototype is designed to run on a single machine for demonstration:

- No authentication, no roles, no session management.
- Decisions record a **typed name**, not an authenticated identity. Only the current decision is stored, not a
  multi-step audit trail.
- No rate limiting on `/api/ask`.
- `/api/demo/reset` and `/api/demo/scenario` are unauthenticated.
- Development servers bind to localhost and must not be exposed to a network.

A pilot requires SSO, role-based access, an authenticated and append-only decision history, rate limiting,
internal hosting, and data-governance agreements. See [roadmap.md](roadmap.md).

## Product limitations

- The interface is in Russian; route and airline names are in English. String tables are separated
  (`frontend/src/i18n/ru.ts`) so other languages can be added.
- No upload screen for CSV import.
- No scheduled ingestion, notifications or exports to other systems.

## What we claim, and what we do not

| We can claim | We do not claim |
|---|---|
| Deterministic detection and a transparent score that work offline | Real-time or real market data |
| A real LLM brief, labelled, with numbers checked against the database | That the AI never makes mistakes |
| Decisions persist across reloads and server restarts | An audit-ready or authenticated decision trail |
| A visible error instead of substituted data when the server fails | An active Aviasales integration |
| Labelled template answers when no LLM is available | Calibrated or commercially validated scoring |
| CSV import of analyst-supplied observations into a separate database | Measured productivity gains or savings |
| Automated tests for logic and API contracts (on synthetic data) | Replacing existing airline intelligence systems |
| Winning the aviation track of AI Ideathon 2026 | Adoption by, or partnership with, any airline |

## Benchmark status

A counterbalanced manual vs app-assisted protocol is prepared in [benchmark/](benchmark/). **No results have
been measured.** Any future result will be reported with its sample size and labelled indicative.

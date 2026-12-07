<div align="center">

# HYQANOT RADAR

**Aviation competitive intelligence and commercial decision support for airline revenue and network teams.**

[![AI Ideathon 2026](https://img.shields.io/badge/AI_Ideathon_2026-Aviation_track_winner-0f766e?style=flat-square)](#recognition)
[![Live demo](https://img.shields.io/badge/Live_demo-GitHub_Pages-1e3a5f?style=flat-square)](https://afa06.github.io/hyqanot-radar/)
[![CI](https://github.com/AFA06/hyqanot-radar/actions/workflows/ci.yml/badge.svg)](https://github.com/AFA06/hyqanot-radar/actions/workflows/ci.yml)
![Python 3.11+](https://img.shields.io/badge/Python-3.11+-3776AB?style=flat-square&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white)
![React 19](https://img.shields.io/badge/React_19-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)

[**Open the live demo**](https://afa06.github.io/hyqanot-radar/) · [Architecture](docs/architecture.md) · [Methodology](docs/methodology.md) · [API](docs/api.md) · [Roadmap](docs/roadmap.md)

<br>

<a href="https://afa06.github.io/hyqanot-radar/"><img src="docs/assets/hero.webp" alt="HYQANOT RADAR market overview: monitored routes, signals awaiting a decision, and a geographic route map from Tashkent" width="100%"></a>

<sub>Market overview of the released application (dark mode, synthetic demo data). The interface is in Russian.</sub>

</div>

---

## Overview

HYQANOT RADAR watches what competitors do on an airline's routes, flags the changes that matter, ranks
them with a transparent score, and helps an analyst decide what to do about them. Each decision is
recorded together with the evidence it was based on.

The workflow:

```text
Collect observations → Detect changes → Prioritize signals → AI interpretation → Human review → Record decision
```

The system recommends and explains; the analyst decides. It never changes fares or schedules.

> **Status: working prototype.** It runs end to end on synthetic data. It is not a production system,
> it does not collect market data on its own, and its scoring has not been calibrated against real airline
> decisions. See [Current limitations](#current-limitations).

## Recognition

HYQANOT RADAR won the **aviation track of AI Ideathon 2026**. The track's challenge
(competitors and the market) was set by Uzbekistan Airways (IATA code `HY`), so the prototype measures
every metric from HY's point of view. HYQANOT RADAR is an independent team project. It is not affiliated
with Uzbekistan Airways and has not been adopted by the airline.

## Live demonstration

**<https://afa06.github.io/hyqanot-radar/>**

The public demo is a **browser-only build** of the same React application. It differs from the full
prototype in important ways:

| | Public demo (GitHub Pages) | Full prototype (this repository) |
|---|---|---|
| Runs on | Your browser only, no server | FastAPI backend + React frontend |
| Data | Synthetic, generated in the browser | Synthetic demo database, or analyst CSV imports |
| Detection and scoring | Same rules, TypeScript implementation | Python engine (authoritative) |
| AI answers | **Template-based**, labelled as templates | **Real LLM** (Groq or Anthropic), number-checked, labelled |
| Decisions | Stored in the browser's local storage | Stored in SQLite on the server |

Suggested path: open **TAS-MOW** under *Требуют решения* (awaiting a decision), review the evidence and the
score breakdown, generate the commercial brief, then accept or reject the signal with a comment.

## The business problem

Revenue-management and network analysts track competitor moves every week: new routes, added
frequencies, fare cuts, promotions. The raw data is usually available from schedule and fare sources.
The hard part is elsewhere:

- **Volume.** Many routes, many carriers, weekly changes. Most of them are noise.
- **Prioritization.** Deciding which change deserves attention first, and being able to say why.
- **Interpretation.** Turning a table of numbers into a short commercial assessment, without overstating
  what the data shows.
- **Accountability.** Recording who reviewed a change, what they decided, and on which facts.

## Our approach

HYQANOT RADAR is a triage, explanation and decision layer that sits on top of competitor observations.
It does not replace schedule or fare data providers.

The contribution is not a display of airline data, and it is not a chatbot. It is the combination of four
layers, each with a clear responsibility:

| Layer | Responsibility | Implementation |
|---|---|---|
| **Deterministic analytics** | Detect material changes against a baseline | Plain Python rules, offline, fully tested |
| **Configurable scoring** | Rank signals by priority with a visible breakdown | Named weights, caps and thresholds; 0–100 score |
| **AI-assisted interpretation** | Draft a commercial brief from the stored facts | The LLM writes commentary; every number is checked against the database |
| **Human decision tracking** | Keep the analyst in charge and record the outcome | Accept or reject with a comment, persisted on the server |

The numbers that count always come from the engine. The language model only writes commentary on top of
them, and its output is rejected if it contains a number the database does not hold.

## Product capabilities

- **Market overview.** KPIs for monitored routes and competitors, signals awaiting a decision,
  a geographic route map from Tashkent, a route priority table and a market events feed.
- **Competitor monitoring per route.** Carriers, aircraft, weekly flights, scheduled seats, seat share,
  lowest advertised fares, and a 12-week trend by flights, seats or fares.
- **Change detection.** New entrants, capacity increases, capacity cuts and fare drops, measured as the
  latest week against a 4-week baseline.
- **Transparent prioritization.** A 0–100 score with every component, formula and threshold shown on the
  signal page. Competitor pull-backs are shown separately as opportunities.
- **Commercial brief.** Four sections: facts from the data, hypotheses that need checking, missing
  information, and suggested next steps. Each brief is labelled as an LLM answer or an offline template.
- **AI analyst.** Free-form questions about a route, a carrier or the market, answered from the selected
  database facts in the same four-section structure.
- **Analyst decisions.** Accept or reject each signal with a comment; the decision survives page reloads and
  server restarts.
- **Scenario editor.** "What if" changes to a competitor's latest week, with the score recalculated
  immediately and the edited data labelled as an analyst hypothesis.
- **CSV import.** A command-line tool that builds a separate database from analyst-supplied observations
  and runs the same detection on it.

## Screenshots

All screenshots were taken from the released application with its synthetic demo dataset.
The *Синтетические данные* (synthetic data) badge is visible on every full screen.

### Market overview

<img src="docs/assets/screenshots/market-overview.webp" alt="Market overview with the route priority table and the market events feed" width="100%">

Route priority table for all eight monitored routes and the market events feed.

### Route analysis: Tashkent – Moscow

<img src="docs/assets/screenshots/route-analysis.webp" alt="TAS-MOW route analysis showing Aeroflot growing from 14 to 18 weekly flights and a fare cut" width="100%">

The main demo scenario. Aeroflot moves from 14 to 18 weekly flights (+28.6%) and cuts its lowest advertised
fare from $208.5 to $171 (−18%). HY's share of scheduled seats falls from 39.9% to 36.6%.

### Competitor monitoring: Tashkent – Dubai

<img src="docs/assets/screenshots/competitor-monitoring.webp" alt="TAS-DXB competitor monitoring showing a new carrier entering the route" width="100%">

A new carrier (Centrum Air, 0 → 4 weekly flights) enters the route, together with the related market event.

### Signal review and prioritization

<img src="docs/assets/screenshots/threat-detection.webp" alt="Signal workspace with the signal queue, evidence table, related events, missing data and score breakdown" width="100%">

Signal queue, evidence against the 4-week baseline, related market events, an explicit list of what the data
does not contain, and the score breakdown.

<table>
<tr>
<td width="50%" valign="top">

**Score breakdown**

<img src="docs/assets/screenshots/score-breakdown.webp" alt="Score of 72 broken down into frequency, fare, seat share and event components">

72 = 28.6 (frequency) + 27 (fare) + 6.6 (seat share) + 10 (related event), with the formula for each part.

</td>
<td width="50%" valign="top">

**AI analyst**

<img src="docs/assets/screenshots/ai-analyst.webp" alt="AI analyst page answering a question about Tashkent–Moscow from database facts">

A free-form question answered by the LLM from database facts, with the facts used listed underneath.

</td>
</tr>
</table>

### Commercial brief and recorded decision

<img src="docs/assets/screenshots/ai-brief-and-decision.webp" alt="LLM commercial brief above the analyst decision form with the saved accepted status" width="100%">

The LLM brief (labelled *Ответ LLM*) separates facts, hypotheses, missing information and next steps.
Below it, the analyst's decision is saved with status, name, time and comment.

## System architecture

```mermaid
flowchart LR
    subgraph Sources
        G[Synthetic generator]
        C[CSV import<br/>analyst observations]
    end
    subgraph Backend["Backend · FastAPI + SQLite"]
        DB[(SQLite)]
        D[Detection<br/>latest week vs 4-week baseline]
        S[Scoring<br/>0–100 with breakdown]
        A[AI advisor<br/>fact selection + number guard]
        API[REST API]
    end
    subgraph Frontend["Frontend · React + TypeScript"]
        UI[Overview · Routes · Signals<br/>AI analyst · Scenarios]
    end
    LLM[(LLM provider<br/>Groq or Anthropic)]
    G --> DB
    C --> DB
    DB --> D --> S --> DB
    DB --> A
    A <-->|facts only| LLM
    DB --> API
    A --> API
    API <--> UI
    UI -->|accept / reject + comment| API
```

- **Backend** (`backend/`): Python, FastAPI and SQLite. Data generation, CSV import, detection, scoring,
  the AI advisor and the decisions API.
- **Frontend** (`frontend/`): React 19, TypeScript and Vite. Runs either against the backend (*server mode*) or
  entirely in the browser (*local simulation*, used for the public demo). In server mode a backend failure
  shows an error; the app never silently substitutes simulated data.
- **Engine first.** Detection and scoring are deterministic and work offline. The AI layer is optional;
  without an API key every answer comes from a labelled template.

Details: [docs/architecture.md](docs/architecture.md) · API reference: [docs/api.md](docs/api.md)

## Technical implementation

| Area | Implementation |
|---|---|
| Data model | SQLite: airlines, routes, weekly flights, fares, market events, alerts with decisions, import metadata |
| Detection | Per route and competitor, latest week vs the average of the 4 preceding weeks |
| Scoring | Pure functions with named constants; the same rules in Python (backend) and TypeScript (browser) |
| Alert lifecycle | Stable alert ids; a decision is kept while the facts are unchanged and reopened if they change |
| AI advisor | Fact selection by route, carrier or alert; LLM call with timeout; number guard; template fallback |
| Provenance | Every row carries a `source`; imports store file SHA-256, row counts and the reference date |
| Route map | Natural Earth 1:110m, projected at build time, works offline |
| Public demo | Static Vite build (`VITE_PUBLIC_DEMO=1`) deployed to GitHub Pages from the `gh-pages` branch |

## AI integration and its actual role

The LLM is used for one job: **writing a short commercial interpretation of facts the engine has already
established.** It does not detect changes, compute scores or make decisions.

1. **Fact selection.** The advisor picks the database facts relevant to the question (an alert, a route,
   a carrier or the whole market) plus the method's own constants (baseline length, thresholds).
2. **Constrained generation.** The model receives only those facts and is instructed to answer in four
   sections: facts, hypotheses, missing information and next steps. It is told not to calculate new
   numbers and not to state revenue or passenger effects as facts.
3. **Number guard, enforced in code.** Every number in the answer must match a number in the supplied
   facts. Numbers typed by the user in the question are *not* trusted. If any number fails the check,
   the LLM answer is discarded and a labelled template answer is returned.
4. **Fallback.** No API key, timeout, provider error or rate limit → template answer, labelled as such.
5. **Human review.** The analyst reads the brief next to the engine's evidence table and decides.

Supported providers: **Groq** (OpenAI-compatible API; `openai/gpt-oss-20b` was used for the Ideathon demo)
and **Anthropic**. The API key stays on the server and is never sent to the browser.

What the guard does **not** catch: wrong meaning built from correct numbers (a reversed direction, the wrong
carrier, an unjustified causal claim). That is why the engine's tables stay authoritative and every brief is
reviewed by a person. More: [docs/ai-integration.md](docs/ai-integration.md).

## Detection and scoring methodology

**Detection** compares the latest week with the average of the four previous weeks for each route and
competitor:

| Signal | Rule |
|---|---|
| New entrant | 0 flights in the baseline, more than 0 in the latest week |
| Capacity increase | Weekly flights up by ≥ 20% or by ≥ 3 flights |
| Capacity cut | Weekly flights down by ≥ 20% (shown as an **opportunity**) |
| Fare drop | Lowest advertised fare down by ≥ 10% |

**Priority score (0–100)**, built from four visible components:

```text
score = min(40, frequency growth %)                    # only if frequency rose; a new entrant scores 40
      + min(30, |fare change %| × 1.5)                 # only if the fare fell
      + min(20, HY seat-share loss in p.p. × 2)        # only if HY's share fell
      + 10 if a related market event occurred within 14 days

severity: high ≥ 70 · medium ≥ 40 · low < 40 · capacity cut → opportunity
```

The score is an **uncalibrated, configurable triage heuristic**: it orders the review queue. It is not a
probability or a financial forecast. The weights are placeholders until they are calibrated against an
airline's historical decisions. Known weak cases are documented and tested, not hidden. See
[docs/methodology.md](docs/methodology.md).

Reference results on the demo dataset: **TAS-MOW 72 (high)**, **TAS-DXB 61 (medium)**,
**TAS-IST opportunity**. Quiet routes produce no alerts.

## Technology stack

| Layer | Technologies |
|---|---|
| Backend | Python 3.11+, FastAPI, Uvicorn, SQLite, Pydantic |
| AI | Groq (OpenAI-compatible HTTP API) or the Anthropic Python SDK; offline template fallback |
| Frontend | React 19, TypeScript, Vite, Recharts, Lucide icons |
| Maps | Natural Earth via `world-atlas`, `d3-geo`, `topojson-client` (build-time projection) |
| Quality | pytest, httpx, Vitest, oxlint, TypeScript type checking |
| Hosting (demo) | GitHub Pages (static build) |

## Getting started

**Requirements:** Python 3.11+, Node.js 20.19+ or 22.12+, and npm.

```bash
git clone https://github.com/AFA06/hyqanot-radar.git
cd hyqanot-radar
./start-demo.sh
```

The script creates `backend/.venv`, installs dependencies, copies `backend/.env.example` to `backend/.env`,
and starts both services on localhost:

- Frontend: <http://localhost:5173>
- Backend: <http://localhost:8000/health>, interactive API docs at <http://localhost:8000/docs>

If the header shows *Локальная симуляция* (local simulation), choose *Сервер аналитики* (analytics server) in
*Данные и настройки* (data and settings).

**Enable the LLM (optional).** In `backend/.env`:

```bash
AVIA_LLM_PROVIDER=groq            # or: anthropic
GROQ_API_KEY=...                  # or: ANTHROPIC_API_KEY=...
AVIA_LLM_MODEL=openai/gpt-oss-20b
```

Without a key, everything works with labelled template answers. Manual setup, environment variables,
CSV import and the GitHub Pages build are described in [docs/development.md](docs/development.md).

## Testing

```bash
# Backend: detection scenarios, API contract, decisions, AI guard, CSV import, connectors
cd backend && .venv/bin/python -m pytest

# Frontend: type check, lint, unit tests and production build
cd frontend && npm run check

# Public demo build (browser-only)
cd frontend && npm run build:pages
```

Current status: **91 backend tests** and **27 frontend tests** pass; the production and public builds succeed.
The tests make no network calls. All of these checks run on every push and pull request through
[GitHub Actions](https://github.com/AFA06/hyqanot-radar/actions/workflows/ci.yml).

## Current limitations

- **Data.** All demo data is synthetic: real airline names and route codes, generated numbers. There is no
  live airline feed. Real observations can be loaded only through the command-line CSV import.
- **Data scope.** Sales, load factor, revenue and fare conditions (baggage, refunds) are not in the data.
  Seat share means the share of *scheduled seats* among monitored carriers, not passengers.
- **Scoring.** Uncalibrated. Capacity is measured in flights, so an aircraft upgauge at the same frequency
  raises no signal; fare-only changes are capped at 30 points.
- **AI.** The number guard blocks invented numbers but not wrong interpretations. The public demo has no LLM.
- **Security.** No authentication, roles or rate limiting; decisions record a typed name. The prototype is
  meant to run on localhost only.
- **Connectors.** An Aviasales (Travelpayouts) fare connector exists but is inactive without a token and is
  not used by detection or scoring.
- **Language.** The interface is in Russian; route and airline names are in English.
- **Impact.** No productivity or financial benefit has been measured. A benchmark protocol is prepared in
  [docs/benchmark/](docs/benchmark/).

Full list with data-source and security details: [docs/limitations.md](docs/limitations.md).

## Roadmap

A proposed 8–12 week pilot with an airline:

| Phase | Work |
|---|---|
| Weeks 0–2 | Data agreement and file import from licensed schedule and fare exports; SSO, roles, authenticated decision history, rate limiting, internal hosting |
| Weeks 2–6 | Shadow mode: 2–3 analysts use the system alongside the current process and label every signal |
| Weeks 6–10 | Calibrate weights and thresholds on those labels; a single scoring implementation |
| Weeks 10–12 | Measure time per reviewed signal, false-alarm and miss rates, brief accuracy; go / no-go |

Product directions after the pilot: seat-based capacity signals, standalone fare signals, an opportunity
size measure, scheduled data ingestion, an English interface and a multi-step audit trail.
Details: [docs/roadmap.md](docs/roadmap.md).

## Documentation

| Document | Contents |
|---|---|
| [docs/architecture.md](docs/architecture.md) | Components, data model, runtime modes, alert lifecycle |
| [docs/api.md](docs/api.md) | REST endpoints, request and response shapes |
| [docs/methodology.md](docs/methodology.md) | Detection rules, scoring, known weak cases, calibration plan |
| [docs/ai-integration.md](docs/ai-integration.md) | AI advisor design, number guard, providers, limits |
| [docs/development.md](docs/development.md) | Setup, configuration, CSV import, tests, public demo build |
| [docs/limitations.md](docs/limitations.md) | Data provenance, data-source limits, security, claims |
| [docs/roadmap.md](docs/roadmap.md) | Pilot plan and product roadmap |
| [docs/demo-guide.md](docs/demo-guide.md) | Demo walkthrough, verification record, common questions |
| [docs/glossary.md](docs/glossary.md) | Domain terms used across the code and documentation |
| [docs/benchmark/](docs/benchmark/) | Manual vs assisted benchmark protocol (no results measured yet) |

## Team

HYQANOT RADAR was built for AI Ideathon 2026 by a team of three:

| Contributor | Contribution |
|---|---|
| **Abdurashid Fattokhov** ([@AFA06](https://github.com/AFA06)) | Product lead. Frontend and UI, frontend–backend integration, backend extensions (Groq LLM provider, AI number guard, CSV import), documentation, public demo, pitch presentation |
| **Muhammadamin Esaev** ([@Talibdev27](https://github.com/Talibdev27)) | Initial backend: synthetic data generator, detection, scoring, AI advisor, API, Aviasales connector |
| **Axmad Hasanov** | Pitch presentation: presented the project to the jury and helped prepare the presentation |

## Acknowledgements

- The AI Ideathon 2026 organisers, and Uzbekistan Airways for the aviation track's challenge.
- Map data: [Natural Earth](https://www.naturalearthdata.com/) (public domain) via
  [`world-atlas`](https://github.com/topojson/world-atlas).

## License

Copyright © 2026 Abdurashid Fattokhov, Muhammadamin Esaev and Axmad Hasanov. **All rights reserved.**
The repository is published for review and evaluation only; no licence to use, copy or modify it is granted.
For pilots, partnerships or research use, contact the authors through [@AFA06](https://github.com/AFA06).
See [LICENSE](LICENSE).

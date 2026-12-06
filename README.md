# HYQANOT RADAR

Competitor-monitoring assistant for Uzbekistan Airways (HY), built for AI Ideathon 2026.

It watches competitors' flights per week and lowest advertised fares on HY's routes from Tashkent. It
flags meaningful changes, scores each change for how urgently an analyst should look at it, and uses an
LLM to write a short commercial brief. An analyst accepts or rejects each signal, with a comment, and the
decision is stored. The system never changes fares or schedules itself.

**All market data is synthetic:** real airline names and routes, generated numbers.

## Architecture

```
frontend/   React + TypeScript (Vite). Market overview, signal page, scenario editor, "Ask AI", report export.
backend/    Python FastAPI + SQLite. Data generator, change detection, scoring, AI advisor, decisions API.
docs/       Project documentation.
```

- **Data:** 8 routes, 7 carriers, 12 weeks of synthetic schedules and fares, and 5 market events. The demo
  clock is fixed at 2026-12-05 08:00 Tashkent time, so the scores are reproducible.
- **Detection:** each competitor's latest week is compared with the average of the 4 weeks before it.
  The signal types are new entrant, capacity increase or cut, and price drop.
- **Scoring:** a transparent 0–100 priority indicator that adds up to four parts: frequency growth,
  fare cut, HY seat-share loss and a related event in the last 14 days. It is a priority for review,
  not a probability. The baseline results are TAS-MOW 72 (high), TAS-DXB 61 (medium) and TAS-IST 10
  (opportunity).
- **AI advisor:** picks the facts from the database that the question is about, and asks the LLM to
  explain only those, in four sections: facts, hypotheses, what is missing and next steps. Every number
  in the answer is checked against the facts. If any number is not there, or the call fails, the
  advisor shows a template answer instead. The page labels every answer as LLM output or template.
- **Decisions:** accept or reject, with a comment and the analyst's name, stored in SQLite.
- **Two frontend modes:** **backend mode** (FastAPI) or **local simulation** (synthetic data computed in
  the browser, used for the public demo). In backend mode, a backend failure shows an error. It never
  quietly switches to local data.

## Start

```bash
./start-demo.sh
```

Then open <http://localhost:5173>. The backend runs at <http://localhost:8000>, with `/health` and `/docs`.
On the first run the script creates `backend/.venv`, installs the dependencies and copies
`backend/.env.example` to `backend/.env`. If the page header shows "локальная симуляция", switch to
**Бэкенд FastAPI** in **Данные и настройки**.

To reset the demo to the three baseline signals: `curl -X POST localhost:8000/api/demo/reset`.

The startup commands, the 60-second walkthrough and the verified test results are in
[FINAL_DEMO.md](FINAL_DEMO.md). Backend details are in [backend/README.md](backend/README.md).

## AI configuration

Set these in `backend/.env`. The file is gitignored and never committed. Keys stay on the server and never
go into `VITE_*` variables.

| Variable | Notes |
|---|---|
| `AVIA_LLM_PROVIDER` | `groq` (used for the demo) or `anthropic` |
| `GROQ_API_KEY`, `AVIA_LLM_MODEL=openai/gpt-oss-20b` | Groq, OpenAI-compatible API |
| `ANTHROPIC_API_KEY` | Claude, if `AVIA_LLM_PROVIDER=anthropic` |
| `TRAVELPAYOUTS_TOKEN` | Optional. Aviasales fare lookups at `/api/live-fares` |

With no key, everything runs on the template answers.

## Limitations

- The market data is synthetic. Seat counts per aircraft type are assumptions.
- Capacity signals look at flights per week only. A larger aircraft at the same frequency raises no signal.
- Sales, load factor and revenue are not in the data, and the AI says so instead of guessing.
- Fares are the lowest advertised fares only. Baggage and refund conditions are not compared.
- The Groq free tier allows about 5 briefs a minute. Past that, the template answer is shown and
  labeled as a template.
- Aviasales fares (Travelpayouts `/v1/prices/calendar`) are a 30-minute cache of recent user searches,
  not real-time prices. They need a token, are kept apart from the synthetic data, never affect the
  scores and have no screen in the frontend yet.

## Public backup demo

<https://afa06.github.io/hyqanot-radar/> (`gh-pages` branch) runs in the browser in local-simulation mode.
It has no backend and no LLM: its AI answers are templates.

## Branches

- `main`: released version (frontend and backend)
- `integration/final-demo`: the tested integration branch
- `feat/frontend`, `feat/data-ai`: the original frontend and backend branches
- `gh-pages`: public backup demo

## Security

Never commit API keys, tokens, passwords, `.env` files or database files. Use `.env.example` as a template.

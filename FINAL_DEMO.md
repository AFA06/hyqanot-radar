# HYQANOT RADAR — Final demo

Branch: `integration/final-demo` (frontend `feat/frontend` + backend `feat/data-ai`). All data is synthetic.

## Start

```bash
./start-demo.sh
```

This starts the FastAPI backend on <http://localhost:8000> and the frontend in backend mode on
<http://localhost:5173>. The first run creates `backend/.venv`, installs the dependencies and copies
`backend/.env.example` to `backend/.env`.

If the page header shows "Режим: локальная симуляция", open **Данные и настройки** and pick
**Бэкенд FastAPI**. The browser remembers the last mode.

Manual start, in two terminals:

```bash
cd backend && .venv/bin/uvicorn main:app --port 8000
cd frontend && VITE_DATA_MODE=api npx vite --port 5173
```

Reset the demo (wipes decisions): `curl -X POST localhost:8000/api/demo/reset`.

## Environment (`backend/.env`, gitignored, server-side only)

| Variable | Demo value | Purpose |
|---|---|---|
| `AVIA_LLM_PROVIDER` | `groq` | `groq` or `anthropic` |
| `GROQ_API_KEY` | temporary Ideathon key | Groq API key |
| `AVIA_LLM_MODEL` | `openai/gpt-oss-20b` | model |
| `GROQ_BASE_URL` | `https://api.groq.com/openai/v1` | Groq endpoint |
| `AVIA_LLM_TIMEOUT` | `20` | seconds before the template answer is used |
| `ANTHROPIC_API_KEY` | empty | only for `AVIA_LLM_PROVIDER=anthropic` |
| `TRAVELPAYOUTS_TOKEN` | empty | Aviasales fares; off without it |

No key goes into the frontend. `VITE_*` variables are public.

Check the mode: `curl localhost:8000/health` shows
`"advisor_mode":"llm","provider":"groq","model":"openai/gpt-oss-20b"`.

## 60-second demo

1. **Обзор рынка**: 8 routes, 3 open signals. TAS-MOW 72 HIGH, TAS-DXB 61 MEDIUM, TAS-IST 10 OPPORTUNITY.
2. Open **TAS-MOW**. Aeroflot went from 14 to 18 flights a week (+28.6%) and its lowest fare from
   $208.5 to $171 (−18%). HY's seat share fell from 39.9% to 36.6%. The score is shown part by part:
   28.6 + 27 + 6.6 + 10 = 72.
3. **Сформировать коммерческий бриф** (or **Сформировать заново**). Groq answers in about 1 second,
   labeled **"Ответ LLM"**. It has four parts: facts, hypotheses, what's missing and next steps.
   Every number in it is checked against the database.
4. Type a comment and click **Принять к проработке**. Refresh the page: the decision is stored in SQLite.
5. **Экспорт брифа (печать / PDF)**.
6. Optional: **Сценарий события**. Change a competitor's flights or fare and a new signal is scored live.

## AI status (verified on 2026-12-06)

- **A real LLM is working:** Groq `openai/gpt-oss-20b`. A Moscow brief was requested through the
  frontend and came back in LLM mode. All of its numbers match the database: 14→18, +28.6%,
  $208.5→$171, −18%, 39.9%→36.6%, −3.3 p.p.
- **Latency:** 0.7–1.6 s per brief.
- **Number guard:** the advisor rejects any LLM answer that contains a number not found in the facts, and
  shows the template answer instead, labeled **"Офлайн-шаблон (не LLM)"**. Timeouts, HTTP errors and
  truncated answers fall back the same way.
- **Rate limit:** the free Groq tier allows 8,000 tokens per minute and a brief uses about 1,350, so
  that's about 5 briefs a minute. If the limit is hit, the advisor waits once (up to 3 s). After that it
  uses the template answer, labeled as a template. Don't click "regenerate" many times in a row.
- **Anthropic** is still supported (`AVIA_LLM_PROVIDER=anthropic` with `ANTHROPIC_API_KEY`).
- **Offline mode:** with no key, everything runs on templates.

## Aviasales status

- The code calls `GET https://api.travelpayouts.com/v1/prices/calendar` (USD), with a 30-minute
  server-side cache.
- **It is not active in this demo:** `TRAVELPAYOUTS_TOKEN` is not set, so `/api/live-fares` returns
  `"enabled": false`.
- The data is a cached copy of prices from recent Aviasales user searches, **not real-time prices**. It's
  the lowest fare only, and fare conditions are not compared.
- It is kept apart from the synthetic data and is never used in scores. The frontend has no screen for
  it yet. It's only available through the API.

## Test results (2026-12-06)

| Check | Result |
|---|---|
| Backend pytest | 54 passed (44 original + 10 Groq/provider) |
| Frontend typecheck, lint, vitest, build | pass (24 tests, 1 skipped) |
| Baseline scores | TAS-MOW 72 high, TAS-DXB 61 medium, TAS-IST 10 opportunity |
| Browser: dashboard → alert → LLM brief → accept with comment → refresh | pass, persisted |
| Backend stopped | visible red error, no silent switch to mock data |
| Errors | unknown route 404, invalid decision 422, CORS for :5173 |
| Secrets | no key in git history, logs or frontend bundles |
| Browser console | no errors |

## Known limitations

- All market data is synthetic: real airline names, generated numbers.
- Capacity alerts look at flights per week only. A bigger aircraft at the same frequency raises no alert.
- Sales, load factor and revenue are not in the data, and the AI says so.
- On the Groq free tier, many quick requests fall back to the template, which is labeled as such.
- Aviasales fares need a token and have no screen in the frontend.

## Backup demo

If the laptop or backend fails, use the public GitHub Pages demo (unchanged, `gh-pages` branch):
<https://afa06.github.io/hyqanot-radar/>. It runs entirely in the browser on synthetic data, and the AI
answers there are templates, not LLM output.

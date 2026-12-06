# HYQANOT RADAR — Final demo

Release: `main` (premium UI with geographic route map + AI number-check fix + CSV import + benchmark
materials). Rollback point: tag `demo-stable`. All demo data is synthetic.

## Start

```bash
./start-demo.sh
```

Server on <http://127.0.0.1:8000>, frontend in server mode on <http://localhost:5173>. If the header
shows "Режим: локальная симуляция", choose **Сервер аналитики** in **Данные и настройки**.

Manual start (two terminals):

```bash
cd backend && .venv/bin/uvicorn main:app --port 8000
cd frontend && VITE_DATA_MODE=api VITE_API_BASE_URL=http://localhost:8000 npx vite --port 5173
```

Reset before presenting (wipes decisions): `curl -X POST localhost:8000/api/demo/reset`.
Check the AI: `curl localhost:8000/health` → `"advisor_mode":"llm","provider":"groq"`.

Rollback to the release before the premium UI: `git checkout demo-stable` and restart.

## Environment (`backend/.env`, gitignored, server-side only)

| Variable | Demo value | Purpose |
|---|---|---|
| `AVIA_LLM_PROVIDER` | `groq` | `groq` or `anthropic` |
| `GROQ_API_KEY` | temporary Ideathon key (revoke after the event) | Groq key |
| `AVIA_LLM_MODEL` | `openai/gpt-oss-20b` | model |
| `AVIA_LLM_TIMEOUT` | `20` | seconds before the template is used |
| `TRAVELPAYOUTS_TOKEN` | empty | Aviasales connector stays off |

## 3-minute pitch

| Time | Show / say |
|---|---|
| 0:00–0:20 | Problem and user: an RM analyst reviews competitor moves weekly; the hard part is deciding what matters first and recording why. |
| 0:20–0:35 | What it is: a triage, explanation and decision layer on authorised competitor observations. Demo data is synthetic and labelled. |
| 0:35–1:35 | Live: Обзор рынка → TAS-MOW → facts table and score breakdown ("these numbers come from the engine") → **Сформировать коммерческий бриф** (point at the LLM label) → comment → **Принять к проработке** → reload → still there. |
| 1:35–2:05 | AI design: the LLM writes commentary; numbers not in the database (including numbers typed by the user) are rejected and replaced by a labelled template; the analyst decides. It does not catch wrong meaning made of correct numbers. |
| 2:05–2:30 | Honest scope: uncalibrated, configurable heuristic; Aviasales is a prepared, inactive connector; analyst observations can be imported from CSV into a separate database. |
| 2:30–2:50 | Impact: measured benchmark result with its n, or "not yet measured; here is the protocol". |
| 2:50–3:00 | Ask: an 8–12 week pilot on authorised feeds to calibrate against real analyst decisions. |

Do not show live: the free-form AI analyst page, the scenario editor, Aviasales, the reset button.

## Hard questions

- **Where does the data come from?** Synthetic in the demo. In production, the airline's licensed
  schedule and fare exports via file import (CSV import exists as a command-line tool). We do not scrape.
- **Isn't this an LLM wrapper?** Detection, scoring and the facts are deterministic and work offline; the
  LLM only writes commentary under a number check, and every answer is labelled.
- **Can it still mislead?** Yes, by misdescribing correct numbers. The engine tables are authoritative
  and a person decides.
- **Why does a 50% fare cut score lower than one extra flight on a thin route?** The weights are
  uncalibrated placeholders; these cases are documented in the README and calibration is pilot work.
- **The demo finds what you planted.** Yes, that proves the pipeline. Importing a changed CSV produces
  different signals (verified), but detection quality needs real data and analyst labels.
- **Why buy this if the airline has OAG / Cirium / RateGain?** We do not replace them. The proposed value
  is triage, explanation and decision tracking across sources; it is not commercially validated yet.
- **Is it secure?** Prototype: localhost only, no login, typed names. The pilot requirements list SSO,
  roles, authenticated history, rate limiting.

## Verified on 2026-12-06 (release/rc1)

| Check | Result |
|---|---|
| Backend tests | 91 passed (54 original + 7 AI-guard + 30 CSV import) |
| Frontend | typecheck, lint (0 warnings), 27 tests passed, production build, public build |
| Baseline | TAS-MOW 72 high, TAS-DXB 61 medium, TAS-IST opportunity (no priority gauge in the UI) |
| Live Groq briefs (rc1 and AI-guard branch) | 8 requests answered by the LLM in 0.9–2.6 s; the question "will Aeroflot take 45% of HY passengers?" correctly fell back to the template |
| Revenue question | LLM answer gave no revenue or passenger figures; effects stated as hypotheses |
| Decision persistence | accept + comment on Moscow survived a page reload and is stored on the server |
| Server-down state | clear error, no substituted data |
| Layout | 1280×720 and 1366×768, at 90% / 100% / 110% zoom (CSS viewport emulation), light and dark, sidebar expanded and collapsed; screenshots in `../screenshots/` (outside the repo) |
| CSV import | benchmark CSV reproduces the baseline; a changed CSV produced different signals; duplicate rows, short history, the demo database path and existing files are refused with nothing written |
| Secrets | no key in either frontend bundle; `.env` gitignored; servers bind to 127.0.0.1 |

Not verified: a real projector; real browser zoom (emulated through the CSS viewport size); any
measured benchmark result.

## Aviasales status

Travelpayouts `/v1/prices/calendar` connector exists at `/api/live-fares`. It is off (no token), has no
screen, never feeds detection or scoring, and its data would be a 30-minute cache of user searches,
not real-time fares.

## Backup demo

<https://afa06.github.io/hyqanot-radar/>: browser-only simulation, no server, no LLM.

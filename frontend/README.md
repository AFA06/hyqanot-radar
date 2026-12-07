# HYQANOT RADAR — Frontend

React + TypeScript + Vite client for the HYQANOT RADAR prototype (AI Ideathon 2026, Uzbekistan Airways, task #5).
The interface is in Russian; route and airline names are in English. **All demo data is synthetic.**

## Run

```bash
cd frontend
npm install
npm run dev          # http://localhost:5173
npm test             # unit tests (scoring, detection, persistence, reset, advisor)
npm run build        # type-check + production build into dist/
npm run lint         # oxlint (typescript-eslint does not support TypeScript 7 yet)
npm run check        # typecheck + lint + tests + build
npm run build:pages  # public static demo (local simulation only) into dist-pages/
```

By default the app runs in **local simulation mode** and needs no backend and no internet.
To use the FastAPI backend, start it on `http://localhost:8000`, then choose "Сервер аналитики" under
"Данные и настройки". You can also set `VITE_DATA_MODE=api` in `.env.local` (see `.env.example`).

## Demo

A presenter walkthrough is in [`docs/demo-guide.md`](../docs/demo-guide.md). Step by step:

1. **Обзор рынка:** 8 routes, TAS-MOW is at the top with a **high** alert. Point at the "Демо-данные — синтетические" badge.
2. **Click the TAS-MOW alert** (click 1). The page walks through event → detected change → priority → AI → decision.
   - Facts: Aeroflot 14 → 18 flights/week (+28.6%), lowest advertised fare −18%, HY scheduled-seat share 39.9% → 36.6%.
   - Priority 72/100 with the full breakdown (28.6 + 27 + 6.6 + 10).
3. **"Сформировать коммерческий бриф"** (click 2): facts, hypotheses, missing data, next steps. The badge shows
   "Офлайн-шаблон (не LLM)" or "Ответ LLM".
4. Type a note and click **"Принять к проработке"** (click 3). Reload the page; the decision is still there.
5. **Сценарий события:** change Aeroflot's flights (18 → 24 gives 92/high; 18 → 15 gives 46/medium price drop) and watch
   the score and severity recalculate. Click "Применить событие к демо-данным" and the overview and alerts update.
6. Supporting examples: TAS-DXB (Centrum Air new entrant, **medium**, no division by zero) and TAS-IST
   (Turkish Airlines cut, **opportunity**).
7. **"Сбросить демо"** restores the original dataset.

## Structure

```
src/api/        contract types (section 4) + HTTP client (connected mode)
src/mock/       deterministic synthetic generator + mock client (local mode, localStorage)
src/domain/     pure logic: section 5 scoring, detection, offline text templates, fallback advisor
src/state/      app state, explicit mode switch, hash router
src/pages/      Overview, Route, Alert (main workflow), Alerts journal, Scenario, Ask AI, Settings, Report
src/i18n/ru.ts  UI strings (add uz.ts / en.ts with the same shape)
mock/*.json     example responses for the backend developer (npm run mock:export)
benchmark/*.csv synthetic dataset for the manual-vs-assisted benchmark
docs/           CONTRACT_NOTES.md (frontend–backend contract notes)
```

## Explicit limitations

- All numbers are synthetic. Carrier sets per route and seats per aircraft are assumptions, not airline data.
- "Доля HY в запланированных креслах" is **scheduled seat share among monitored carriers**, not passenger market share.
- Fares are **lowest advertised one-way fares**; baggage and refund conditions are not normalised.
- The threat score is a **configurable prioritisation indicator** (section 5 formula), not a probability or financial forecast.
- Local mode never calls an LLM. All AI text there is an offline template and is labelled that way.
- Accepting an alert means passing it on for investigation; nothing changes fares or schedules automatically.
- "Apply scenario" and "Сбросить демо" work in local simulation only. The backend has `/api/demo/reset` and
  `/api/demo/scenario` endpoints, but the frontend does not call them yet; use `curl` in server mode.
- No time or money savings are claimed. See [`docs/benchmark/`](../docs/benchmark/) for how to measure them.
- HYQANOT RADAR is positioned as a possible complement to existing tools (e.g. RateGain AirGain), not a replacement.

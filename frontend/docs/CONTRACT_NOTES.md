# Frontend ↔ Backend integration notes

**Source of truth:** `AVIA_RADAR_TEAM_PLAN.md`, section 4 (API contract) and section 5 (detection and scoring).
The frontend uses those endpoint and field names unchanged. Everything below marked **PROPOSED** needs the
backend developer's approval before either side depends on it.

## 1. How the frontend connects

| Setting | Where | Default |
|---|---|---|
| Base URL | `VITE_API_BASE_URL` in `frontend/.env.local` | `http://localhost:8000` |
| Initial mode | `VITE_DATA_MODE` = `local` or `api` | `local` |
| Switch at runtime | "Данные и настройки" page | saved in the browser |

- All HTTP calls go through `src/api/client.ts` (`HttpApiClient`).
- **Mock mode** (`src/mock/mockClient.ts`) computes the same response shapes from a deterministic synthetic
  dataset using the section 5 rules. Example outputs are in `frontend/mock/*.json` (`npm run mock:export`).
- **No silent fallback.** If the backend fails in connected mode, the UI shows an error and a "Бэкенд недоступен"
  badge. It never substitutes synthetic data.
- The backend must enable CORS for `http://localhost:5173` (and the deployed demo origin, if any).

## 2. Endpoints the frontend calls (all from section 4)

| Call | Used on |
|---|---|
| `GET /api/summary` | Top bar ("данные на"), Overview KPIs, nav counter |
| `GET /api/routes` | Overview route table, scenario route selector |
| `GET /api/routes/{route_id}` | Route page, alert page (events), scenario editor |
| `GET /api/events?limit=8` | Overview event feed |
| `GET /api/alerts` (no filter) and `?status=new` | Overview, alerts journal, alert page (find by id) |
| `POST /api/alerts/{id}/decision` | Accept / Ignore buttons. Body `{"decision","note","user"}` |
| `POST /api/ask` | "Сформировать коммерческий бриф" on the alert page, and the "Спросить AI" page |

The alert page sends this question to `/api/ask` (the backend can detect it by the `Сигнал #<id>` prefix):
`Сигнал #1: объясни, что изменилось на TAS-MOW у SU, какие цифры это подтверждают, чего не хватает и что проверить аналитику.`

## 3. Field expectations and clarifications (please confirm)

1. **Unknown values are `null`, never `0`.** E.g. `lowest_competitor_fare_usd: null` when there is no fare.
2. **New entrant (zero baseline):** `metrics.flights_change_pct` must be `null` when `flights_before == 0`
   (no division by zero). The frontend shows "новый" instead of a percentage.
3. **`max_threat_score`** is `null` for routes without alerts, and `status` is `"normal"`.
   (The section 4 example only shows a route with an alert.)
4. **`hy_capacity_share_pct`** — we assume it is computed from **`seats_per_week`** (scheduled seats) among the
   carriers on that route, not from flights and not passenger share. Please confirm.
5. **`flights_before` / `fare_before_usd`** = average of the previous 4 weeks (section 5), rounded to 1 decimal.
   Percentages also rounded to 1 decimal. The score is computed from the rounded metrics.
6. **Event match for `event_part`:** same `route_id` **and** `airline_code`, event date within 14 days before
   `last_updated`.
7. **Alert type when several rules fire** (frontend mock): `new_entrant` > `capacity_cut` > `capacity_increase`
   > `price_drop`. TAS-MOW (frequency + price) is therefore `capacity_increase` with both metrics, as in the example.
8. **Decision response:** please include `decided_by`, `decided_at` (ISO 8601, ideally with timezone) and `note`
   in the alert object (they exist in the `alerts` table).

## 4. PROPOSED additions (not implemented on the frontend until approved)

| # | Proposal | Why |
|---|---|---|
| P1 | **New-entrant capacity part = 40** (the cap) when `flights_before == 0` | Section 5 does not define it. With this rule TAS-DXB scores 61 (MEDIUM) as the plan expects. The frontend mock uses it. |
| P2 | `alerts[].explanation_mode: "llm" \| "fallback"` | Correction 10: show whether the explanation came from an LLM or a template. The frontend already displays it if present. |
| P3 | `history[].seats_per_week` in `GET /api/routes/{id}` | Lets the route page and the scenario editor show seat capacity and share. Optional; the UI shows "н/д" without it. |
| P4 | `alerts[].score_components: {capacity_part, price_part, share_part, event_part}` | Lets the UI display the backend's own breakdown. Today the UI recomputes it from the metrics and warns if it differs from `threat_score`. |
| P5 | `POST /api/demo/reset` | Repeatable reset in connected mode (re-run the generator). Without it, reset = restart the backend with a fresh DB. |
| P6 | `POST /api/demo/scenario` body `{route_id, airline_code, flights_per_week, min_fare_usd, seats_per_flight}` → recompute alerts | Judges change inputs and see recalculated alerts on the real backend. Without it, the scenario page calculates locally in connected mode. |

## 5. What the frontend computes itself (and what moves to the backend)

| Responsibility | Mock mode | Connected mode |
|---|---|---|
| Detection + threat score | `src/domain/detection.ts`, `scoring.ts` | **Backend** (authoritative) |
| Explanation / recommendation text | `src/domain/templates.ts` (offline template) | **Backend** |
| Ask AI / brief | `src/domain/advisor.ts` (`mode: "fallback"`) | **Backend** (LLM or fallback) |
| Decision persistence | browser `localStorage` | **Backend** (`alerts` table) |
| Score breakdown display | recomputed with the section 5 formula | recomputed; mismatch is flagged |
| Scenario "what-if" | recomputed, can be applied to the mock data | recomputed locally only (until P6) |

## 6. Quick integration checklist

1. `uvicorn main:app --port 8000` with CORS enabled.
2. `cd frontend && npm run dev`, open "Данные и настройки", choose "Бэкенд FastAPI".
3. The overview should show 8 routes, and TAS-MOW should be at the top with a `high` alert.
4. Open the alert, click "Сформировать коммерческий бриф". The badge must say "Ответ LLM" or "Офлайн-шаблон".
5. Click "Принять к проработке", reload the page, and check that the status is still accepted.
6. Compare the backend responses with `frontend/mock/*.json` for field names and types.

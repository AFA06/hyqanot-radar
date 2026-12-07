# Backend handoff — what the frontend expects

For the backend developer. You should be able to implement and integrate without reading frontend code.

> Written during the Ideathon as the frontend-to-backend handoff. All **PROPOSED** items (P1–P6) were implemented
> by the backend; the frontend does not call P5 and P6 yet. The current API reference is
> [`docs/api.md`](../../docs/api.md).

- **Source of truth:** `docs/history/original-team-plan.md`, section 4 (API) and section 5 (scoring).
  The frontend uses those endpoint and field names **unchanged**.
- **Reference outputs:** `frontend/mock/*.json` are produced by the frontend's own implementation of sections 2–5.
  If your responses have the same fields, types and (for the planted scenarios) values, integration works.
- Items marked **PROPOSED** are not in the agreed contract. The frontend works without them. Please accept or reject.

---

## 1. Integration in 5 commands

```bash
# terminal 1 — backend (your side)
cd backend && uvicorn main:app --reload --port 8000        # CORS must allow http://localhost:5173

# terminal 2 — frontend
git fetch && git checkout feat/frontend
cd frontend && npm install && npm run dev                  # http://localhost:5173
# In the app: "Данные и настройки" → "Бэкенд FastAPI".
# Or create frontend/.env.local with:  VITE_DATA_MODE=api   (and VITE_API_BASE_URL if not :8000)

# compare your output with the reference
curl -s localhost:8000/api/alerts?status=new | python3 -m json.tool | diff - frontend/mock/alerts.json
```

The `diff` will show text differences (explanations) and possibly ids. Field names, types and the numbers
for the 3 planted alerts should match (see §4).

CORS for FastAPI:

```python
from fastapi.middleware.cors import CORSMiddleware
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173"], allow_methods=["*"], allow_headers=["*"])
```

If the backend is down, the frontend shows an error banner ("Бэкенд недоступен"). It **never** falls back to
synthetic data in connected mode. That is intentional.

---

## 2. General rules

| Rule | Detail |
|---|---|
| Unknown = `null` | Never `0` or `""` for an unknown number. `0` means a real zero (e.g. 0 flights). |
| Percentages | Numbers in percent units, 1 decimal: `28.6` means +28.6 %. |
| Money | USD numbers, no currency symbol. Up to 1 decimal is fine. |
| Dates | `date` and `week_start` are `YYYY-MM-DD`. `last_updated` and `decided_at` are ISO 8601. A timezone is preferred (`2026-12-06T08:00:00+05:00`); without one the browser assumes local time. |
| Text | Plain text only. The frontend never renders HTML from the API. |
| Errors | Non-2xx with JSON `{"detail": "..."}` (FastAPI default). Use 404 for an unknown route/alert and 422 for an invalid body. |

---

## 3. Endpoints (exact shapes the frontend reads)

### GET /api/summary

```json
{
  "data_mode": "synthetic",
  "last_updated": "2026-12-05T08:00:00",
  "routes_monitored": 8,
  "competitors_tracked": 6,
  "open_alerts": {"high": 1, "medium": 1, "opportunity": 1}
}
```

- `open_alerts` counts alerts with `status == "new"` per severity. Include `"low"` if any exist (the UI shows it only when > 0).
  Missing keys are treated as 0.
- `data_mode` is shown in the UI and printed on the report. Keep it `"synthetic"` for the demo.

### GET /api/routes

Sorted by `max_threat_score` descending; routes without alerts last.

```json
[
  {"route_id": "TAS-MOW", "city_name": "Moscow", "hy_flights_per_week": 21, "competitor_flights_per_week": 32,
   "hy_capacity_share_pct": 36.6, "hy_min_fare_usd": 214, "lowest_competitor_fare_usd": 171,
   "max_threat_score": 72, "status": "high"},
  {"route_id": "TAS-ALA", "city_name": "Almaty", "hy_flights_per_week": 7, "competitor_flights_per_week": 7,
   "hy_capacity_share_pct": 50, "hy_min_fare_usd": 147, "lowest_competitor_fare_usd": 147,
   "max_threat_score": null, "status": "normal"}
]
```

| Field | Nullable | Meaning |
|---|---|---|
| `hy_flights_per_week`, `competitor_flights_per_week` | yes | Latest week. Competitor flights = sum over all competitors on the route. |
| `hy_capacity_share_pct` | yes | **Scheduled seat share** in the latest week: HY `seats_per_week` ÷ sum of `seats_per_week` of all carriers on the route × 100. Not passenger share. `null` if any carrier's seats are unknown. |
| `hy_min_fare_usd`, `lowest_competitor_fare_usd` | yes | Lowest advertised fare in the latest week. Lowest competitor fare = min over competitors that fly that week. |
| `max_threat_score` | **yes** | `null` when the route has no alert (please don't use 0). |
| `status` | no | Severity of the top alert, or `"normal"` when there is none. |

### GET /api/routes/{route_id}

```json
{
  "route_id": "TAS-MOW",
  "city_name": "Moscow",
  "airlines": [
    {"code": "HY", "name": "Uzbekistan Airways", "flights_per_week": 21, "min_fare_usd": 214, "aircraft_type": "A320neo"},
    {"code": "SU", "name": "Aeroflot", "flights_per_week": 18, "min_fare_usd": 171, "aircraft_type": "A321"}
  ],
  "history": [
    {"week_start": "2026-09-14", "airline_code": "HY", "flights_per_week": 21, "min_fare_usd": 212, "seats_per_week": 3906},
    {"week_start": "2026-09-14", "airline_code": "SU", "flights_per_week": 14, "min_fare_usd": 208, "seats_per_week": 3080}
  ],
  "events": [ "…same shape as /api/events items…" ],
  "alerts": [ "…same shape as /api/alerts items…" ]
}
```

- `airlines`: every carrier on the route, **HY first**. Values come from the latest week.
- `history`: 12 weeks × each carrier, sorted by `week_start`. If a carrier did not fly in a week, either omit the
  row or send `flights_per_week: 0`. A new entrant (C6 on TAS-DXB) has rows only for the weeks it flies.
- `city_name` is **PROPOSED** (the UI uses it for the page title when present).
- `seats_per_week` in history is **PROPOSED** (P3). Without it, the route table shows "н/д" for seats and the
  scenario editor cannot compute the share.
- Unknown route → 404.

### GET /api/events?route_id=&limit=20

The frontend calls `?limit=8` (overview) and reads events from the route detail.

```json
[
  {"id": 4, "date": "2026-12-04", "airline_code": "C6", "route_id": "TAS-DXB", "type": "new_route",
   "title": "Centrum Air launches Tashkent–Dubai",
   "summary": "Синтетическое событие: 4 рейса в неделю с 15 января, стартовые промо-тарифы.",
   "source_name": "synthetic", "source_url": null}
]
```

Sorted by `date` descending. `route_id` and `source_url` are nullable. `type` ∈ `new_route | frequency_change | promo | news`.

### GET /api/alerts and GET /api/alerts?status=new

The frontend calls **both**: without a filter (journal, alert page) and with `status=new` (overview).
There is no `GET /api/alerts/{id}`; the alert page fetches the list and finds the id.

```json
{
  "id": 1, "route_id": "TAS-MOW", "airline_code": "SU", "type": "capacity_increase", "severity": "high",
  "threat_score": 72,
  "metrics": {
    "flights_before": 14, "flights_after": 18, "flights_change_pct": 28.6,
    "fare_before_usd": 208.5, "fare_after_usd": 171, "fare_change_pct": -18,
    "hy_capacity_share_before_pct": 39.9, "hy_capacity_share_after_pct": 36.6
  },
  "explanation": "…plain text, facts only…",
  "recommendation": "…plain text, steps to investigate…",
  "status": "new",
  "created_at": "2026-12-05T08:00:00", "decided_by": null, "decided_at": null, "note": null
}
```

| Field | Nullable | Notes |
|---|---|---|
| `metrics.*` | yes, each | Send all 8 keys. Use `null` when unknown. |
| `metrics.flights_change_pct` | **must be `null` when `flights_before == 0`** | New entrant: no division by zero. UI shows "новый". |
| `metrics.fare_before_usd` / `fare_change_pct` | `null` if no earlier fare | e.g. new entrant. |
| `created_at`, `decided_by`, `decided_at`, `note` | yes | From the `alerts` table. Shown in the journal and report. |
| `explanation_mode` | **PROPOSED** (P2) | `"llm"` or `"fallback"`. Without it the UI says "метод не указан бэкендом". |

Sort by `threat_score` descending.

### POST /api/alerts/{id}/decision

Request (exactly what the frontend sends):

```json
{"decision": "accepted", "note": "Передать в отдел управления доходами", "user": "analyst"}
```

- `decision` ∈ `accepted | ignored`, otherwise 422. Unknown id → 404.
- `note` may be `""` (the quick buttons in the journal send an empty note). The UI limits it to 500 characters.
- Response: the **full updated alert object** with `status`, `decided_by` (= `user`), `decided_at`, `note`.
- Must persist (SQLite). The UI re-fetches after the call, and the decision must still be there after a backend restart.

### POST /api/ask

Request: `{"question": "..."}`. Response:

```json
{"answer": "…plain text…", "facts_used": [{"type": "alert", "id": 1}, {"type": "event", "id": 1}], "mode": "fallback"}
```

- `mode` **must** be `"llm"` only when an LLM actually produced the text, and `"fallback"` otherwise.
  The UI shows "Ответ LLM" or "Офлайн-шаблон (не LLM)" based on this field alone.
- **Alert brief (primary use):** the alert page sends exactly this question:

  `Сигнал #1: объясни, что изменилось на TAS-MOW у SU, какие цифры это подтверждают, чего не хватает и что проверить аналитику.`

  Detect `Сигнал #(\d+)` and answer about that alert. The frontend's offline answer
  (`frontend/mock/alert_brief_1.json`) uses four sections; please keep them so the brief separates facts from
  hypotheses: **ФАКТЫ** (numbers from the alert and events only), **ГИПОТЕЗЫ** (labelled as needing checks),
  **ЧЕГО НЕ ХВАТАЕТ** (actual sales, load factor and revenue are not in the data; fare conditions are not
  compared), **ПРЕДЛАГАЕМЫЕ ШАГИ**.
- The free-question page sends any user text (≤ 500 characters). Empty → 422.
- The answer must never contain numbers that are not in the database.

---

## 4. Scoring — expected values for the planted scenarios

Section 5 formula. Baseline = average of the previous 4 weeks. The share uses `seats_per_week`.
The score uses metrics rounded to 1 decimal; the final score is `round()` of the sum.

| Alert | Inputs | capacity_part | price_part | share_part | event_part | **score** | severity |
|---|---|---|---|---|---|---|---|
| TAS-MOW · SU | flights 14 → 18 (+28.6 %), fare 208.5 → 171 (−18 %), HY share 39.9 → 36.6 | 28.6 | min(30, 18 × 1.5) = 27 | min(20, 3.3 × 2) = 6.6 | 10 | **72** | high |
| TAS-DXB · C6 | flights 0 → 4 (new), fare — → 199, share 34.8 → 29.2 | **40 (P1)** | 0 | min(20, 5.6 × 2) = 11.2 | 10 | **61** | medium |
| TAS-IST · TK | flights 14 → 10 (−28.6 %), fare ≈ flat, share 50 → 58.3 | 0 | 0 | 0 (share gained) | 10 | **10** | opportunity |
| other 5 routes | constant flights, fare noise within ±2 % | — | — | — | — | no alert | — |

How the seat shares are built (synthetic seats per aircraft: A320 180, A320neo 186, A321 220, A321neo 196,
B737 MAX 8 174, B787-8 246):

- TAS-MOW before: HY 21 × 186 = 3,906; SU 14 × 220 = 3,080; C6 7 × 180 = 1,260; HH 7 × 220 = 1,540 → 3,906 / 9,786 = **39.9 %**.
  After: SU 18 × 220 = 3,960 → 3,906 / 10,666 = **36.6 %**.
- TAS-DXB before: HY 7 × 186 = 1,302; FZ 14 × 174 = 2,436 → **34.8 %**. After: + C6 4 × 180 = 720 → **29.2 %**.

Rules the frontend applies (please match or tell us):

1. **Alert type when several rules fire:** `new_entrant` > `capacity_cut` > `capacity_increase` > `price_drop`.
   One alert per (route, competitor). TAS-MOW is `capacity_increase` and carries the fare metrics too.
2. **capacity_increase:** change ≥ 20 % **or** `flights_after − flights_before ≥ 3`.
3. **Severity:** `capacity_cut` → `opportunity` regardless of score; otherwise ≥ 70 high, ≥ 40 medium, else low.
4. **event_part:** 10 if an event exists with the same `route_id` **and** `airline_code`, dated within 14 days
   on or before `last_updated`.
5. **share_part:** only when HY's share fell; `capacity_part` only when flights rose; `price_part` only when the fare fell.
6. **P1 (PROPOSED):** new entrant → `capacity_part = 40` (the cap). Section 5 doesn't define it because the % is
   undefined from 0. Without this rule TAS-DXB would score 21 and be `low`, not the `medium` the plan expects.

The UI recomputes this breakdown from `metrics` and shows a warning if the sum differs from `threat_score`.
**PROPOSED P4:** return `score_components` so the UI can show your breakdown directly.

---

## 5. PROPOSED additions (need your yes/no)

| # | Proposal | Without it |
|---|---|---|
| P1 | New-entrant `capacity_part = 40` | TAS-DXB is `low` instead of `medium`. |
| P2 | `alerts[].explanation_mode: "llm" \| "fallback"` | UI shows "метод не указан бэкендом" for the explanation (the brief is still labelled via `/api/ask` `mode`). |
| P3 | `history[].seats_per_week` and `city_name` in `/api/routes/{id}` | No seat column, and the scenario editor can't compute shares in connected mode. |
| P4 | `alerts[].score_components` | UI recomputes the breakdown itself. |
| P5 | `POST /api/demo/reset` → regenerate the DB, return `{"ok": true}` | Reset = re-run `generate_data.py` and restart. |
| P6 | `POST /api/demo/scenario` body `{route_id, airline_code, flights_per_week, min_fare_usd, seats_per_flight}` → overwrite the latest week, re-run detection, return the updated alert or `null` | The scenario page calculates locally in connected mode; "apply" works only in local mode. |

---

## 6. What the frontend does in each mode

| Responsibility | Local simulation (no backend) | Connected (backend) |
|---|---|---|
| Detection and threat score | `src/domain/detection.ts`, `scoring.ts` | **backend** (authoritative) |
| Explanation / recommendation | `src/domain/templates.ts` (offline template) | **backend** |
| Brief / Ask AI | `src/domain/advisor.ts`, always `mode: "fallback"` | **backend** (LLM or fallback) |
| Decision persistence | browser localStorage | **backend** (`alerts` table) |
| Score breakdown | recomputed from metrics | recomputed; mismatch flagged |
| Scenario editor | recompute and apply to local data | recompute only (until P6) |

The public GitHub Pages demo is built with `VITE_PUBLIC_DEMO=1` and is locked to local simulation.

---

## 7. Integration checklist (tick together)

- [ ] `GET /api/summary` → 8 routes, 6 competitors, `open_alerts` = 1 high / 1 medium / 1 opportunity.
- [ ] Overview lists TAS-MOW first (72, high), then TAS-DXB (61, medium), then TAS-IST (opportunity). Quiet routes show "—" and "Нет сигнала".
- [ ] The TAS-MOW alert page shows 14 → 18, −18 %, 39.9 % → 36.6 %, and the breakdown sums to the score with **no mismatch warning**.
- [ ] The TAS-DXB alert shows "новый" (no NaN or Infinity anywhere).
- [ ] "Сформировать коммерческий бриф" returns an answer; the badge matches `mode`; facts_used lists alert #1 and its events.
- [ ] "Принять к проработке" with a note → status changes, the overview counter drops, and both survive a page reload **and** a backend restart.
- [ ] Stop the backend → the UI shows the error banner, no synthetic numbers.
- [ ] Internet off → the brief still works (`mode: "fallback"`).

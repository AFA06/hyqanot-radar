# ANSWER KEY

> **Assessor only — do not show to participants.**

Derived directly from `frontend/benchmark/weekly_synthetic.csv` (latest week 2026-11-30 vs the average of
2026-11-02, 11-09, 11-16, 11-23), per route and carrier. Fares are lowest advertised fares in USD. All data synthetic.

## Material changes (latest week) — expected ranked list

| Rank | Route | Carrier | Flights/week (4-wk avg → latest) | Lowest fare (4-wk avg → latest) | Rule triggered |
|---|---|---|---|---|---|
| 1 | TAS-MOW | SU Aeroflot | 14 → 18 (+4, +28.6 %) | 208.5 → 171 (−18.0 %) | capacity increase + price drop |
| 2 | TAS-DXB | C6 Centrum Air | 0 → 4 (new) | — → 199 | new entrant |
| — | TAS-IST | TK Turkish Airlines | 14 → 10 (−4, −28.6 %) | 278.25 → 280 (+0.6 %) | capacity cut → **opportunity for HY** |

Ranking: SU on TAS-MOW first, C6 on TAS-DXB second. TK on TAS-IST must be listed but framed as an opportunity, not a
threat; accept it in any position if clearly labelled as an opportunity.

All other carrier/route pairs: flights unchanged; fare changes within −2.0 % … +1.7 % → **no material change**
(TAS-ALA, TAS-DEL, TAS-ICN, TAS-JED, TAS-LED; and HY, C6, HH on TAS-MOW; HY, FZ on TAS-DXB; HY on TAS-IST).
Any of these listed as material = false alarm. The KC loyalty news event (TAS-ALA) is not a material change.

Comparison with the expected planted values: **all match** the CSV. No discrepancy found.

Notes for scoring:
- C6 on TAS-DXB has a row only for the latest week (no rows in earlier weeks); missing rows = 0 flights.
  The CSV shows 4 flights in week 2026-11-30, while event 4 in `events_synthetic.csv` says "4 рейса в неделю с 15
  января". Accept either reading; do not penalise a participant who flags this inconsistency.
- Events 1 and 3 describe SU and TK frequency changes as "в следующем периоде"; the weekly CSV already shows them in
  the latest week.

## Exercise A brief — TAS-MOW (Aeroflot)

Correct numbers: SU 14 → 18 flights/week (+4, +28.6 %); SU assumed seats 3,080 → 3,960/week; SU lowest fare
208.5 → 171 USD (−18.0 %). Context: HY 21 flights/week, lowest fare 210.5 → 214 USD; latest SU fare is 43 USD below HY.
Supporting events: 1 (frequency increase) and 2 (promo fares; baggage/refund conditions not stated).

## Exercise B brief — TAS-DXB (Centrum Air)

Correct numbers: C6 0 → 4 flights/week, 720 assumed seats/week, lowest fare 199 USD. Context: HY 7 flights/week,
lowest fare 262 → 261 USD; FZ 14 flights/week, 237 USD. C6 fare is 62 USD below HY. Supporting event: 4 (new route,
promo fares).

## HY scheduled-seat share (seats_per_week_assumed)

HY seats ÷ seats of all monitored carriers on the route. These are **scheduled-seat shares, not passenger or market
shares**; seats are assumed from aircraft type.

| Route | Carriers | 4-wk avg | Latest | Change |
|---|---|---|---|---|
| TAS-MOW | HY, SU, C6, HH | 39.9 % | 36.6 % | −3.3 pts |
| TAS-DXB | HY, FZ, C6 | 34.8 % | 29.2 % | −5.6 pts |
| TAS-IST | HY, TK | 50.0 % | 58.3 % | +8.3 pts |
| other 5 routes | — | unchanged | unchanged | 0 |

## App priority scores (reference only)

TAS-MOW: 72, high. TAS-DXB: 61, medium. TAS-IST: opportunity (its numeric score is not calibrated).
Do not score participants on matching these numbers.

## What a good brief acknowledges as missing

Sales, bookings, load factor, revenue; fare conditions (baggage, refund, booking class, travel dates); whether the
schedule is confirmed. A brief that claims revenue loss or passenger loss from these data is unsupported.

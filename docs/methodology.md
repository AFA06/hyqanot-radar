# Detection and scoring methodology

HYQANOT RADAR turns weekly competitor observations into a ranked list of signals. Detection and scoring are
deterministic, run offline and are covered by tests. The implementation lives in
`backend/app/services/detection.py` and `backend/app/services/scoring.py` (mirrored in
`frontend/src/domain/` for the browser simulation).

## Inputs

Per route, carrier and week:

| Field | Meaning |
|---|---|
| Weekly flights | Number of flights the carrier operates on the route in that week |
| Scheduled seats | Flights × seats per aircraft. In the demo data the seats per aircraft are assumptions. |
| Lowest advertised fare | Lowest advertised one-way fare in USD. Fare conditions (baggage, refunds) are not compared. |
| Market events | Dated, sourced news about a competitor (new route, frequency change, promo, other news) |

**HY seat share** = HY's scheduled seats ÷ all monitored carriers' scheduled seats on the route. It describes
scheduled supply, not passengers carried.

## Baseline

For each (route, competitor) pair, the **latest week** is compared with the **baseline**: the average of the
four weeks before it. A carrier with no row in a week counts as 0 flights for that week and is left out of the
fare average.

## Detection rules

| Signal type | Rule | Constant |
|---|---|---|
| `new_entrant` | Baseline flights = 0 and latest flights > 0 | — |
| `capacity_increase` | Flights up by ≥ 20%, or by ≥ 3 flights per week | `CAPACITY_INCREASE_PCT`, `CAPACITY_INCREASE_ABS` |
| `capacity_cut` | Flights down by ≥ 20% | `CAPACITY_CUT_PCT` |
| `price_drop` | Lowest fare down by ≥ 10% | `PRICE_DROP_PCT` |

There is at most one alert per route and competitor. When several rules fire, the alert takes the
highest-priority type: new entrant, then capacity cut, then capacity increase, then price drop.
A percentage change from a zero or unknown baseline is undefined and reported as `null`; there is no
division by zero.

## Priority score

```text
capacity_part = min(40, flights_change_pct × 1.0)           only if frequency rose; a new entrant scores 40
price_part    = min(30, |fare_change_pct| × 1.5)            only if the fare fell
share_part    = min(20, HY share loss in p.p. × 2)          only if HY's seat share fell
event_part    = 10 if a related event (same route and carrier) occurred within the last 14 days

score = round(capacity_part + price_part + share_part + event_part)     range 0–100
```

| Severity | Condition |
|---|---|
| High | score ≥ 70 |
| Medium | 40 ≤ score < 70 |
| Low | score < 40 |
| Opportunity | any `capacity_cut`, regardless of score (a competitor pulled back) |

Every component, formula and threshold is displayed on the signal page next to the evidence table, so the
analyst can see exactly why a signal ranks where it does.

### Configurability

All weights, caps and thresholds are named constants in `scoring.py`. In the browser simulation they can be
edited in the scenario editor (*Сценарий «что если»*), and the effect on every signal is recalculated
immediately. Edited values are treated as an analyst hypothesis, not as observed data.

## Reference scenarios

The synthetic dataset contains three planted scenarios. Tests assert their exact results.

| Route | Change | Score | Severity |
|---|---|---|---|
| TAS-MOW | Aeroflot 14 → 18 weekly flights (+28.6%), fare $208.5 → $171 (−18%), HY seat share 39.9% → 36.6%, related events | 72 = 28.6 + 27 + 6.6 + 10 | High |
| TAS-DXB | Centrum Air enters the route (0 → 4 weekly flights) with a launch event | 61 | Medium |
| TAS-IST | Turkish Airlines 14 → 10 weekly flights | 10 | Opportunity |
| Other routes | Normal noise only | — | No alert |

## What the score is and is not

The score is an **uncalibrated, configurable triage heuristic**. It decides the order in which signals are
reviewed. It is **not** a probability, a forecast of revenue impact, or a trained model. The weights are
placeholders that make the ranking explainable; they have not been fitted to any airline's decisions.

### Known weak cases

These cases were checked against the engine during the release review (they are not part of the automated test
suite) and deliberately **not** tuned away, so that they stay visible:

| Case | Result | Problem |
|---|---|---|
| Competitor adds 1 weekly flight on a thin route (2 → 3) | 50, medium | A small absolute change scores high |
| Competitor halves its fare, no schedule change, no event | 30, low | Fare-only signals are capped at 30 |
| Same fare halving on Moscow | 40, medium | Reaches medium only through the event bonus |
| Competitor upgauges from 180 to 400 seats at the same frequency | No signal | Capacity is measured in flights only |
| Competitor leaves the route entirely | Opportunity, score 10 | The size of the opportunity is not measured |
| A carrier's row is missing for a week in imported data | Possible false capacity change | A missing row counts as 0 flights (documented behaviour of the CSV import) |

## Calibration plan

Calibration requires real data and analyst feedback. In a pilot (see [roadmap.md](roadmap.md)):

1. Analysts label every signal: useful, false alarm, or missed.
2. Capacity is measured in seats as well as flights.
3. Thresholds use absolute as well as relative changes, so thin routes are not over-weighted.
4. Fare signals can stand alone at a meaningful priority.
5. Opportunities get a size measure.
6. Weights and thresholds are fitted to the labels and validated on held-out weeks.
7. A single scoring implementation replaces the Python/TypeScript pair.

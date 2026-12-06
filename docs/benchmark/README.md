# HYQANOT RADAR — manual vs assisted benchmark

## Purpose

Measure whether the HYQANOT RADAR prototype shortens the time needed to turn weekly competitor data into a
checked commercial brief, without losing accuracy. The organisers' formula is applied only to measured times
(see `results-template.md`).

## Honest scope

- The data is **synthetic** (`frontend/benchmark/weekly_synthetic.csv`, `frontend/benchmark/events_synthetic.csv`):
  8 routes from Tashkent, carriers HY (Uzbekistan Airways, own) and SU, C6, HH, TK, FZ, KC, 12 weeks.
- It measures a **prototype workflow** on a planted dataset, not airline productivity.
- n is small (2 participants). Results are **indicative**, not statistically validated.
- If the only participants are the two developers (who know the data and the answer key), the result must be labelled
  **"internal prototype benchmark"** and must not be presented as employee productivity.
- No result exists until the protocol has been run. Do not quote savings before that.

## Design (counterbalanced)

Two comparable exercises on the same dataset. Each also asks the participant to **list and rank all material
competitor changes in the latest week**.

| Exercise | Assigned brief |
|---|---|
| A | TAS-MOW signal (Aeroflot, SU) |
| B | TAS-DXB signal (Centrum Air, C6, new entrant) |

| Participant | First run | Second run |
|---|---|---|
| P1 | Exercise A — manual | Exercise B — assisted |
| P2 | Exercise A — assisted | Exercise B — manual |

Each participant sees each arm once and each exercise once, so neither the arm nor the exercise is confounded with
order for the pair as a whole. Prefer participants who have **not** seen the answer key and have commercial
experience; record both in the results table.

## Measures

| Measure | Definition |
|---|---|
| Total completion time | Timer start to stop, per instructions (minutes). |
| Review / verification time | Assisted arm only: time spent checking the generated brief against the facts table. It is part of the total, not added on top. |
| Missed findings | Planted material changes absent from the ranked list. |
| False alarms | Items listed as material that are not material under the detection rules. |
| Numeric errors in the brief | Numbers in the brief that do not match the data. |
| Evidence accuracy | Share of numbers claimed in the brief that are traceable to the data (%). |

Detection rules used for scoring (from `AVIA_RADAR_TEAM_PLAN.md` §5): latest week vs average of the previous 4 weeks,
per route and carrier — capacity increase ≥ +20 % or ≥ +3 flights/week; capacity cut ≤ −20 % (opportunity for HY);
lowest advertised fare ≤ −10 %; new entrant 0 → > 0 flights.

## Files

| File | Who uses it |
|---|---|
| `manual-instructions.md` | Participant, manual arm |
| `assisted-instructions.md` | Participant, assisted arm |
| `timing-sheet.md` | Organiser (timekeeper) |
| `accuracy-checklist.md` | Assessor |
| `answer-key/ANSWER_KEY.md` | Assessor only — never show to participants |
| `results-template.md` | Organiser, after scoring |

## Running order

1. Give the participant only the instructions for their current arm and exercise.
2. Time with `timing-sheet.md`.
3. Collect the ranked list and the brief (manual) or the saved decision and generated brief (assisted).
4. After both runs, the assessor scores each output with `accuracy-checklist.md` and the answer key.
5. Enter the results in `results-template.md`; report n with any figure.

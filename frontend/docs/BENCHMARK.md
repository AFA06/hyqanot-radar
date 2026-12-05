# Business impact benchmark — protocol (no results yet)

Organisers' formula: **monthly operations × (manual time − assisted time) = monthly hours saved.**
No result has been measured. Do not quote any saving until this protocol has been run.
Money figures stay hypothetical unless measured hours are multiplied by a validated cost rate.

## Dataset (identical for both runs)

| File | Content |
|---|---|
| `frontend/benchmark/weekly_synthetic.csv` | 12 weeks × 8 routes × each carrier: flights, aircraft, assumed seats, lowest advertised fare. Empty cell = unknown. |
| `frontend/benchmark/events_synthetic.csv` | 5 synthetic market events. |

The same files can be downloaded in the app ("Данные и настройки" → "Датасет для бенчмарка") and regenerated with
`npm run mock:export`. They are deterministic (seed 20261206) and match what the app analyses after "Сбросить демо".

## Task given to the analyst (both runs)

> Using the data provided, (1) list the competitor changes in the latest week that deserve commercial attention and
> rank them, and (2) write a short commercial brief for the most important one: what changed, the supporting numbers,
> what is missing, and what to check next.

## Procedure

1. Recruit at least 2 participants who know airline commercial work. One person running both arms learns the data;
   if that is unavoidable, run the manual arm **first** and note it.
2. **Arm A — manual:** give the two CSV files and a spreadsheet tool. Start a timer. Stop it when the ranked list and
   the brief are written.
3. **Arm B — assisted:** click "Сбросить демо", open the app, start the timer. The participant reviews the alerts,
   generates the brief, checks it against the data (the review time counts), and records a decision. Stop the timer
   when the decision is saved.
4. Score both outputs against the answer key below. Count missed changes, false alarms and numeric errors in the brief.
5. Record everything in the table. Repeat with a second participant, with the arm order swapped if possible.

## Answer key (what is planted in the dataset)

| Route | Carrier | Change in the latest week |
|---|---|---|
| TAS-MOW | SU | 14 → 18 flights/week; lowest advertised fare about −18 % |
| TAS-DXB | C6 | new on the route: 0 → 4 flights/week, fare 199 |
| TAS-IST | TK | 14 → 10 flights/week (a possible opportunity for HY) |
| other 5 routes | — | no material change (fare noise only) |

## Results table (fill in — leave blank until measured)

| Date | Participant | Arm | Observations reviewed | Total time (min) | of which review (min) | Missed changes | False alarms | Numeric errors | Notes |
|---|---|---|---|---|---|---|---|---|---|
| | | A manual | | | | | | | |
| | | B assisted | | | | | | | |

Enter the measured averages under "Данные и настройки → Измерение эффекта" to compute monthly hours saved.
Report the number of participants with the result. Two people give an indicative result, not a validated one.

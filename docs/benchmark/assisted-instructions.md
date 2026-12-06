# Assisted arm — participant instructions

Exercise: **A (TAS-MOW, Aeroflot)** or **B (TAS-DXB, Centrum Air)** — the organiser tells you which.
Do not open the CSV files directly. The app UI is in Russian; labels to click are quoted.

## Before the timer (organiser)

1. Reset the demo: `curl -X POST http://localhost:8000/api/demo/reset` or run `./start-demo.sh`
   (or "Данные и настройки" → "Сбросить демо").
2. Open http://localhost:5173 in the browser.

## Task

1. **Start the timer.**
2. Open "Сигналы и решения" and review the signal queue. Write down (or keep) the ranked list of material competitor
   changes in the latest week, as the app shows them, adding or removing anything you disagree with.
3. Open the signal for your assigned route (A: TAS-MOW; B: TAS-DXB).
4. Check the facts table and the score breakdown.
5. Click "Сформировать бриф".
6. **Verify the brief against the facts table.** Every number in the brief must match a fact. Note any mismatch,
   unsupported claim or missing caveat. Ask the organiser to mark the start and end of this review —
   it counts as part of your time.
7. Record a decision (for example "Принять к проработке") with a short comment: your view, and what to check next.
8. **Stop the timer** when the decision is saved.

Hand over: your ranked list, the generated brief with your corrections, and the decision comment.

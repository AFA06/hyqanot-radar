# Roadmap

The prototype shows the full workflow on synthetic data. The next step is to test it on real data with real
analysts, and to calibrate it against their decisions. Nothing on this page is implemented unless it is marked
as done.

## Proposed pilot (8–12 weeks)

| Weeks | Work |
|---|---|
| 0–2 | Data agreement. File import from the airline's licensed schedule and fare exports. SSO, roles, authenticated decision history, rate limiting, internal hosting. |
| 2–6 | **Shadow mode.** 2–3 analysts use the system alongside their current process and label every signal: useful, false alarm, or missed. |
| 6–10 | **Calibration.** Fit weights and thresholds to the labels. The engine renders all facts and the LLM writes commentary only. One scoring implementation. |
| 10–12 | **Evaluation.** Measure time per reviewed signal, false-alarm and miss rates, and brief accuracy. Go / no-go decision. |

Success criteria, agreed before the start:

- lower time per reviewed signal than the current process;
- a miss rate no worse than the current process;
- no numeric errors in saved decisions.

## Production readiness

| Area | Current state | Required |
|---|---|---|
| Data ingestion | Synthetic generator, command-line CSV import | Scheduled ingestion from licensed sources, upload screen, data-quality checks |
| Identity and access | None; typed analyst name | SSO, roles, authenticated identity on every decision |
| Decision history | Current decision per signal | Append-only audit trail with the facts version each decision was based on |
| API protection | Localhost only | Rate limiting, authenticated demo/admin endpoints, internal hosting |
| Scoring | Uncalibrated heuristic, two implementations | Calibrated on analyst labels, one implementation, monitored drift |
| AI | Number guard, labelled output | Evaluation set for brief accuracy, provider and data-residency review |
| Interface | Russian | Additional languages (English, Uzbek) |

## Product directions

- **Seat-based capacity signals** so aircraft upgauges are detected, not only frequency changes.
- **Absolute and relative thresholds** to avoid over-weighting thin routes.
- **Standalone fare signals** that can reach high priority without a schedule change.
- **Opportunity sizing** for competitor pull-backs and exits.
- **Notifications and exports** to existing revenue-management workflows.
- **Benchmark execution:** run the prepared protocol in [benchmark/](benchmark/) and publish results with sample
  size.

# Demo guide

How to run and present HYQANOT RADAR, what to expect on screen, and answers to the questions most often asked
about it. All demo data is synthetic.

## Options

| Option | Use when | AI |
|---|---|---|
| Public demo: <https://afa06.github.io/hyqanot-radar/> | No setup, any browser | Labelled templates |
| Full prototype: `./start-demo.sh` | Showing the real backend and LLM briefs | LLM if a key is configured in `backend/.env`, otherwise templates |

Before presenting the full prototype:

```bash
curl -X POST localhost:8000/api/demo/reset   # restore the reference dataset (wipes decisions)
curl localhost:8000/health                   # "advisor_mode": "llm" confirms the LLM is configured
```

Use a browser window of at least 1366 × 768. In the public demo, use *Сбросить демо* (reset demo) in
*Данные и настройки* (data and settings).

## Walkthrough (about 60 seconds)

| Step | Action | What it shows |
|---|---|---|
| 1 | *Обзор рынка* (market overview) | 8 monitored routes, 3 signals awaiting a decision, TAS-MOW at the top. The synthetic-data badge is visible. |
| 2 | Open the **TAS-MOW** signal (score 72) | Aeroflot 14 → 18 weekly flights (+28.6%), lowest advertised fare −18%, HY scheduled-seat share 39.9% → 36.6%. Scheduled capacity, not passengers. |
| 3 | *Почему такой приоритет* (why this priority) | 72 = 28.6 (frequency) + 27 (fare) + 6.6 (share loss) + 10 (related event). A transparent formula for review order, not a probability. |
| 4 | *Сформировать коммерческий бриф* (generate brief) | Facts, hypotheses, missing data and next steps. The label shows whether an LLM or the offline template wrote it. Sales and revenue are not in the data, and the brief says so. |
| 5 | Type a comment, click *Принять к проработке* (accept for review) | The analyst decides. Nothing changes fares or schedules automatically. Reload the page: the decision is still there. |

Supporting examples: **TAS-DXB** (Centrum Air enters the route 0 → 4, medium, no division by zero) and **TAS-IST**
(Turkish Airlines cuts flights, shown as an opportunity, not a threat).

### "What if" scenarios

Open *Сценарий «что если»* and change Aeroflot's weekly flights on TAS-MOW:

| Change | Result |
|---|---|
| 18 → **24** flights | Score 92, high (the frequency part is capped at 40) |
| 18 → **15** flights | The frequency rule no longer fires, but the fare cut does: 46, medium, price drop |
| **14** flights and fare back to **209** | No rule fires, no alert |

*Применить событие к демо-данным* (apply to demo data) pushes the change through the whole app; an orange label
marks the edited week as analyst input. *Сбросить демо* restores everything.

## Verification record (release, 2026-12-06)

| Check | Result |
|---|---|
| Backend tests | 91 passed |
| Frontend | Type check, lint (0 warnings), 27 tests, production build, public build |
| Reference scenarios | TAS-MOW 72 high, TAS-DXB 61 medium, TAS-IST opportunity |
| Live Groq briefs | 8 requests answered by the LLM in 0.9–2.6 s; a question containing an invented passenger-share figure correctly fell back to the template |
| Revenue question | The LLM answer gave no revenue or passenger figures; effects were stated as hypotheses |
| Decision persistence | Accept with comment on TAS-MOW survived a page reload and is stored on the server |
| Server-down state | Clear error, no substituted data |
| Layout | 1280×720 and 1366×768 at 90/100/110% zoom (CSS viewport emulation), light and dark themes, sidebar expanded and collapsed |
| CSV import | The benchmark CSV reproduces the reference results; a changed CSV produced different signals; invalid input is refused with nothing written |
| Secrets | No key in either frontend bundle; `.env` gitignored; servers bound to localhost |

Not verified: a real projector, real browser zoom (emulated through viewport size), and any measured benchmark
result.

## Frequently asked questions

**Where does the data come from?**
The demo data is synthetic. In a pilot, the airline's licensed schedule and fare exports would be loaded through
file import (the CSV import already exists as a command-line tool). The prototype does not scrape websites.

**Is this just an LLM wrapper?**
No. Detection, scoring and the facts are deterministic and work offline. The LLM only writes commentary, every
number it writes is checked against the database, and every answer is labelled.

**Can the AI still mislead?**
Yes, by misdescribing correct numbers. That is why the engine's tables are authoritative and a person decides.

**Why does a 50% fare cut score lower than one extra flight on a thin route?**
The weights are uncalibrated placeholders. These cases are documented in [methodology.md](methodology.md) and
calibration is the core of the pilot.

**The demo finds the scenarios that were planted in it.**
Yes; that demonstrates the pipeline end to end. Importing a changed CSV produces different signals, but detection
quality can only be judged on real data with analyst labels.

**Why use this if an airline already has OAG, Cirium or RateGain?**
It does not replace them. The proposed value is triage, explanation and decision tracking on top of existing
sources. That value has not been commercially validated yet.

**Is it secure?**
It is a prototype: localhost only, no login, typed names. The pilot requirements include SSO, roles, an
authenticated decision history and rate limiting. See [limitations.md](limitations.md#security-limitations).

**Is the Aviasales integration live?**
No. The Travelpayouts connector exists at `/api/live-fares` but is off without a token, has no screen, and never
feeds detection or scoring.

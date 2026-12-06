# 60-second demo script (real application, local simulation)

**Before you start:** open the app → "Сбросить демо" → go back to "Обзор рынка". The browser window should be
at least 1366 × 768. Use the public backup link if the laptop setup fails.

| Time | Click / action | What to say (short) |
|---|---|---|
| 0–10 s | Show "Обзор рынка" | "8 routes are monitored. The data is synthetic, and the label says so. Three changes need attention; Moscow is at the top." |
| 10–25 s | **Click 1:** the TAS-MOW alert (score 72) | "Aeroflot went from 14 to 18 weekly flights, its lowest advertised fare dropped about 18 %, and our share of scheduled seats fell from 39.9 % to 36.6 %. This is scheduled capacity, not passengers." |
| 25–35 s | Point at "3. Оценка приоритета" | "Priority 72 out of 100 is a transparent formula: 28.6 for frequency, 27 for the fare, 6.6 for share loss and 10 for a confirmed event. It ranks what to check first; it is not a probability." |
| 35–50 s | **Click 2:** "Сформировать коммерческий бриф" | "The brief separates facts, hypotheses and missing data. Actual sales and revenue are not in the data, and the brief says so. This badge shows it came from the offline template; with the backend it shows when an LLM wrote it." |
| 50–60 s | Type a short note → **Click 3:** "Принять к проработке" | "The analyst decides. Accepting sends it for investigation; nothing changes fares automatically. The decision is saved." |

**If a judge asks "what if…":** open "Сценарий события" and change Aeroflot's weekly flights (values verified in the build):

- 18 → **24**: score rises to **92**, high (the frequency part is capped at 40).
- 18 → **15**: the frequency rule no longer fires, but the fare cut still does: **46**, medium, "price drop".
- **14** flights **and** fare back to **209**: no rule fires, so there is no alert.

Click "Применить событие к демо-данным" to push the change through the whole app; an orange label then marks the
edited week as analyst input, not an observation. "Сбросить демо" restores everything.

**Supporting examples, only if asked:** TAS-DXB (Centrum Air enters the route: 0 → 4, medium, no division by zero)
and TAS-IST (Turkish Airlines cuts flights: shown as an opportunity, not a threat).

**Do not claim:** real airline data, measured time savings, revenue impact, or that the product replaces AirGain.

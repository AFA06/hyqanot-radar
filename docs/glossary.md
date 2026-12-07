# Glossary

Domain terms used in the HYQANOT RADAR code and documentation. HYQANOT RADAR watches what competitors do on HY's (Uzbekistan Airways) routes, flags changes that matter, and helps an analyst decide what to do about them. All demo data is synthetic.

## Language

### Market

**Own carrier**:
Uzbekistan Airways, code `HY`. The airline whose position every metric is measured from.
_Avoid_: Our airline, home carrier

**Competitor**:
Any carrier other than HY that operates (or starts operating) on a monitored route.
_Avoid_: Rival, other airline

**Route**:
A monitored origin–destination pair out of Tashkent, identified like `TAS-MOW`. Direction is not distinguished.
_Avoid_: Market, city pair, line

**Frequency**:
Number of flights a carrier operates on a route in one week.
_Avoid_: Capacity (when you mean flights)

**Seat share**:
HY's scheduled seats on a route in a week divided by all carriers' scheduled seats on that route that week. It is scheduled supply, not passengers carried. The contract field `hy_capacity_share_pct` means this.
_Avoid_: Market share, capacity share, passenger share

**Fare**:
The lowest advertised one-way fare in USD for a carrier on a route in a week. Fare conditions (baggage, refunds) are not part of it.
_Avoid_: Price, ticket price, yield

**Market event**:
A dated, sourced piece of news about a competitor (new route, frequency change, promo, other news), optionally tied to a route.
_Avoid_: News item, signal

### Detection

**Latest week**:
The most recent week of data; every change is measured in it.

**Baseline**:
The average of a value over the four weeks before the latest week, per route and carrier.
_Avoid_: Before, previous value

**Alert**:
One flagged change by one competitor on one route in the latest week, with its metrics, threat score and severity. There is at most one alert per route and competitor; when several rules fire, the alert takes the highest-priority type (new entrant, then capacity cut, then capacity increase, then price drop).
_Avoid_: Signal (except in Russian UI text, where it is «Сигнал»), warning, notification

**New entrant**:
A competitor with zero frequency in the baseline and non-zero frequency in the latest week.

**Capacity increase / Capacity cut**:
A competitor's frequency rising (by at least 20% or at least 3 flights) or falling (by at least 20%) against its baseline. Despite the name, these are about frequency, not seats: a bigger aircraft at the same frequency raises no alert.

**Price drop**:
A competitor's fare falling at least 10% against its baseline.

**Threat score**:
A 0–100 number saying how much an alert endangers HY on that route, built from four visible parts: frequency rise, fare drop, seat-share loss, and a matching recent market event.
_Avoid_: Risk score, priority

**Severity**:
The band an alert falls in: high (score ≥ 70), medium (40–69), low (< 40), or opportunity. A capacity cut is always an opportunity, whatever its score.

**Opportunity**:
An alert where a competitor pulled back, so HY may gain. It is not a threat, even though it carries a score.

### Decisions

**Analyst**:
The person at HY who reviews alerts and owns the final decision. The system only recommends.

**Decision**:
The analyst's verdict on an alert, either accepted (taken forward for work) or ignored, with an optional note. An alert without a decision is open.
_Avoid_: Approval, resolution

**Advisor**:
The question-answering assistant that explains alerts and market events. It may state only facts held in the data, and says so when something is missing.
_Avoid_: Chatbot, AI agent

**Fact**:
A stored alert or market event that the advisor cites in an answer.

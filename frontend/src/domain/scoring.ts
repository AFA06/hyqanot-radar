// Detection rules and threat score — docs/history/original-team-plan.md, section 5.
// Pure functions. The threat score is a configurable PRIORITISATION INDICATOR (0–100),
// not a probability and not a financial prediction.
// In connected mode the backend is authoritative; this module powers mock mode and the
// "what-if" scenario editor, and lets the UI show how a score is composed.

import type { AlertMetrics, AlertType, Severity } from '../api/types';

export interface ScoringConfig {
  baselineWeeks: number; // compare latest week with the average of N previous weeks
  capacityIncreasePct: number; // ≥ 20 %
  capacityIncreaseAbs: number; // or ≥ +3 flights/week
  capacityCutPct: number; // ≥ 20 % down → opportunity
  priceDropPct: number; // ≥ 10 % down
  capacityWeight: number; // 1.0
  capacityCap: number; // 40
  priceWeight: number; // 1.5
  priceCap: number; // 30
  shareWeight: number; // 2
  shareCap: number; // 20
  eventPoints: number; // 10
  eventWindowDays: number; // 14
  highThreshold: number; // ≥ 70
  mediumThreshold: number; // ≥ 40
  /**
   * PROPOSED (needs backend agreement): capacity part for a new entrant.
   * flights_change_pct is undefined from a zero baseline, so we do not divide by zero;
   * the capacity part is set to this value instead.
   */
  newEntrantCapacityPart: number; // 40 (= capacityCap)
}

export const DEFAULT_CONFIG: ScoringConfig = {
  baselineWeeks: 4,
  capacityIncreasePct: 20,
  capacityIncreaseAbs: 3,
  capacityCutPct: 20,
  priceDropPct: 10,
  capacityWeight: 1.0,
  capacityCap: 40,
  priceWeight: 1.5,
  priceCap: 30,
  shareWeight: 2,
  shareCap: 20,
  eventPoints: 10,
  eventWindowDays: 14,
  highThreshold: 70,
  mediumThreshold: 40,
  newEntrantCapacityPart: 40,
};

export function round1(x: number): number {
  return Math.round(x * 10) / 10;
}

/** Percentage change. Returns null when the baseline is 0 or unknown (no division by zero). */
export function pctChange(before: number | null, after: number | null): number | null {
  if (before === null || after === null || before === 0) return null;
  return round1(((after - before) / before) * 100);
}

export interface ScenarioInput {
  flights_before: number | null;
  flights_after: number | null;
  fare_before_usd: number | null;
  fare_after_usd: number | null;
  hy_capacity_share_before_pct: number | null;
  hy_capacity_share_after_pct: number | null;
  has_recent_event: boolean;
}

export interface ScoreComponents {
  capacity_part: number;
  price_part: number;
  share_part: number;
  event_part: number;
}

export interface Evaluation {
  /** null = no rule fired, no alert. */
  type: AlertType | null;
  severity: Severity | null;
  threat_score: number | null;
  metrics: AlertMetrics;
  components: ScoreComponents;
  /** Human-readable rule trace, shown to the analyst. */
  rules: string[];
}

export function evaluate(input: ScenarioInput, c: ScoringConfig = DEFAULT_CONFIG): Evaluation {
  const fb = input.flights_before;
  const fa = input.flights_after;
  const flightsPct = pctChange(fb, fa);
  const farePct = pctChange(input.fare_before_usd, input.fare_after_usd);
  const sb = input.hy_capacity_share_before_pct;
  const sa = input.hy_capacity_share_after_pct;

  const metrics: AlertMetrics = {
    flights_before: fb,
    flights_after: fa,
    flights_change_pct: flightsPct,
    fare_before_usd: input.fare_before_usd,
    fare_after_usd: input.fare_after_usd,
    fare_change_pct: farePct,
    hy_capacity_share_before_pct: sb,
    hy_capacity_share_after_pct: sa,
  };

  const rules: string[] = [];
  const isNewEntrant = fb === 0 && fa !== null && fa > 0;
  const isIncrease =
    !isNewEntrant &&
    fb !== null &&
    fa !== null &&
    ((flightsPct !== null && flightsPct >= c.capacityIncreasePct) || fa - fb >= c.capacityIncreaseAbs);
  const isCut = flightsPct !== null && flightsPct <= -c.capacityCutPct;
  const isPriceDrop = farePct !== null && farePct <= -c.priceDropPct;

  if (isNewEntrant) rules.push(`new_entrant: было 0 рейсов, стало ${fa}`);
  if (isIncrease)
    rules.push(
      `capacity_increase: ${fmtSigned(flightsPct)}% (порог ≥ ${c.capacityIncreasePct}% или ≥ +${c.capacityIncreaseAbs} рейса/нед.)`,
    );
  if (isCut) rules.push(`capacity_cut: ${fmtSigned(flightsPct)}% (порог ≤ −${c.capacityCutPct}%)`);
  if (isPriceDrop) rules.push(`price_drop: ${fmtSigned(farePct)}% (порог ≤ −${c.priceDropPct}%)`);

  let capacity_part = 0;
  if (isNewEntrant) capacity_part = c.newEntrantCapacityPart;
  else if (flightsPct !== null && flightsPct > 0) capacity_part = Math.min(c.capacityCap, flightsPct * c.capacityWeight);
  const price_part = farePct !== null && farePct < 0 ? Math.min(c.priceCap, Math.abs(farePct) * c.priceWeight) : 0;
  const shareLoss = sb !== null && sa !== null ? sb - sa : 0;
  const share_part = shareLoss > 0 ? Math.min(c.shareCap, shareLoss * c.shareWeight) : 0;
  const event_part = input.has_recent_event ? c.eventPoints : 0;
  const components = {
    capacity_part: round1(capacity_part),
    price_part: round1(price_part),
    share_part: round1(share_part),
    event_part,
  };

  let type: AlertType | null = null;
  if (isNewEntrant) type = 'new_entrant';
  else if (isCut) type = 'capacity_cut';
  else if (isIncrease) type = 'capacity_increase';
  else if (isPriceDrop) type = 'price_drop';

  if (type === null) {
    rules.push('Ни одно правило не сработало — сигнал не создаётся');
    return { type, severity: null, threat_score: null, metrics, components, rules };
  }

  const threat_score = Math.round(capacity_part + price_part + share_part + event_part);
  let severity: Severity;
  if (type === 'capacity_cut') severity = 'opportunity';
  else if (threat_score >= c.highThreshold) severity = 'high';
  else if (threat_score >= c.mediumThreshold) severity = 'medium';
  else severity = 'low';

  return { type, severity, threat_score, metrics, components, rules };
}

function fmtSigned(x: number | null): string {
  if (x === null) return '—';
  return x > 0 ? `+${x}` : `${x}`;
}

export function validateConfig(c: ScoringConfig): string[] {
  const errors: string[] = [];
  const nonNeg = Object.entries(c).filter(([, v]) => typeof v !== 'number' || !Number.isFinite(v) || v < 0);
  if (nonNeg.length) errors.push(`Некорректные значения: ${nonNeg.map(([k]) => k).join(', ')}`);
  if (c.mediumThreshold >= c.highThreshold) errors.push('Порог «средний» должен быть ниже порога «высокий»');
  if (!Number.isInteger(c.baselineWeeks) || c.baselineWeeks < 1 || c.baselineWeeks > 11)
    errors.push('Базовый период: от 1 до 11 недель');
  return errors;
}

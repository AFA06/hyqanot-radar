// Change detection over the weekly dataset (section 5) and assembly of contract-shaped
// responses for mock mode. Every number is derived from the dataset; nothing is hardcoded.

import type {
  Alert,
  AlertMetrics,
  AlertStatus,
  RouteAirline,
  RouteDetail,
  RouteSummary,
  Severity,
  Summary,
} from '../api/types';
import type { Dataset, WeeklyRow } from './dataset';
import { OWN_CARRIER } from './dataset';
import { DEFAULT_CONFIG, evaluate, round1, type Evaluation, type ScoringConfig } from './scoring';
import { explain, recommend } from './templates';

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function rowsFor(ds: Dataset, routeId: string, airline: string): Map<string, WeeklyRow> {
  const m = new Map<string, WeeklyRow>();
  for (const r of ds.weekly) if (r.route_id === routeId && r.airline_code === airline) m.set(r.week_start, r);
  return m;
}

export function carriersOn(ds: Dataset, routeId: string): string[] {
  const set = new Set<string>();
  for (const r of ds.weekly) if (r.route_id === routeId) set.add(r.airline_code);
  // Own carrier first, then the order airlines are declared in.
  return ds.airlines.map((a) => a.code).filter((c) => set.has(c)).sort((a, b) => (a === OWN_CARRIER ? -1 : b === OWN_CARRIER ? 1 : 0));
}

/** HY share of scheduled seats among monitored carriers on the route. NOT passenger share. */
function seatShare(ds: Dataset, routeId: string, weeks: string[]): number | null {
  let hy = 0;
  let total = 0;
  for (const code of carriersOn(ds, routeId)) {
    const rows = rowsFor(ds, routeId, code);
    const vals: number[] = [];
    for (const w of weeks) {
      const r = rows.get(w);
      if (!r) vals.push(0); // carrier did not operate that week
      else if (r.seats_per_week === null) return null; // unknown capacity → share unknown
      else vals.push(r.seats_per_week);
    }
    const a = avg(vals) ?? 0;
    total += a;
    if (code === OWN_CARRIER) hy = a;
  }
  return total > 0 ? round1((hy / total) * 100) : null;
}

export interface PairEvaluation extends Evaluation {
  route_id: string;
  airline_code: string;
  /** Stable id derived from the route/airline position in the dataset. */
  pair_id: number;
}

export function evaluatePair(
  ds: Dataset,
  routeId: string,
  airline: string,
  config: ScoringConfig = DEFAULT_CONFIG,
): Omit<PairEvaluation, 'pair_id'> {
  const latest = ds.weeks[ds.weeks.length - 1];
  const baseline = ds.weeks.slice(-1 - config.baselineWeeks, -1);
  const rows = rowsFor(ds, routeId, airline);

  const flightsBefore = avg(baseline.map((w) => rows.get(w)?.flights_per_week ?? 0));
  const flightsAfter = rows.get(latest)?.flights_per_week ?? 0;
  const faresBefore = baseline.map((w) => rows.get(w)?.min_fare_usd).filter((x): x is number => x != null);
  const fareBefore = avg(faresBefore);
  const fareAfter = rows.get(latest)?.min_fare_usd ?? null;

  const asOf = new Date(ds.as_of).getTime();
  const windowMs = config.eventWindowDays * 86400000;
  const hasRecentEvent = ds.events.some(
    (e) =>
      e.route_id === routeId &&
      e.airline_code === airline &&
      asOf - new Date(e.date).getTime() <= windowMs &&
      new Date(e.date).getTime() <= asOf,
  );

  const ev = evaluate(
    {
      flights_before: flightsBefore === null ? null : round1(flightsBefore),
      flights_after: flightsAfter,
      fare_before_usd: fareBefore === null ? null : round1(fareBefore),
      fare_after_usd: fareAfter,
      hy_capacity_share_before_pct: seatShare(ds, routeId, baseline),
      hy_capacity_share_after_pct: seatShare(ds, routeId, [latest]),
      has_recent_event: hasRecentEvent,
    },
    config,
  );
  return { ...ev, route_id: routeId, airline_code: airline };
}

export function evaluateAll(ds: Dataset, config: ScoringConfig = DEFAULT_CONFIG): PairEvaluation[] {
  const out: PairEvaluation[] = [];
  let pairId = 0;
  for (const route of ds.routes) {
    for (const code of carriersOn(ds, route.id)) {
      if (code === OWN_CARRIER) continue;
      pairId += 1;
      out.push({ ...evaluatePair(ds, route.id, code, config), pair_id: pairId });
    }
  }
  return out;
}

export interface DecisionRecord {
  status: AlertStatus;
  note: string | null;
  decided_by: string | null;
  decided_at: string | null;
}

export function buildAlerts(
  ds: Dataset,
  decisions: Record<number, DecisionRecord>,
  config: ScoringConfig = DEFAULT_CONFIG,
): Alert[] {
  const nameOf = (c: string) => ds.airlines.find((a) => a.code === c)?.name ?? c;
  const cityOf = (r: string) => ds.routes.find((x) => x.id === r)?.city_name ?? r;
  return evaluateAll(ds, config)
    .filter((e) => e.type !== null)
    .map((e) => {
      const d = decisions[e.pair_id];
      const ctx = { airline: nameOf(e.airline_code), route: e.route_id, city: cityOf(e.route_id) };
      return {
        id: e.pair_id,
        route_id: e.route_id,
        airline_code: e.airline_code,
        type: e.type!,
        severity: e.severity!,
        threat_score: e.threat_score!,
        metrics: e.metrics,
        explanation: explain(e.type!, e.metrics, ctx),
        recommendation: recommend(e.type!, e.severity!, ctx),
        status: d?.status ?? 'new',
        created_at: ds.as_of,
        decided_by: d?.decided_by ?? null,
        decided_at: d?.decided_at ?? null,
        note: d?.note ?? null,
      } satisfies Alert;
    })
    .sort((a, b) => b.threat_score - a.threat_score);
}

const SEVERITY_RANK: Record<Severity, number> = { high: 3, medium: 2, opportunity: 1, low: 0 };

export function buildRoutes(ds: Dataset, alerts: Alert[]): RouteSummary[] {
  const latest = ds.weeks[ds.weeks.length - 1];
  return ds.routes
    .map((route) => {
      const latestRows = ds.weekly.filter((r) => r.route_id === route.id && r.week_start === latest);
      const hy = latestRows.find((r) => r.airline_code === OWN_CARRIER);
      const comps = latestRows.filter((r) => r.airline_code !== OWN_CARRIER && r.flights_per_week > 0);
      const compFares = comps.map((r) => r.min_fare_usd).filter((x): x is number => x != null);
      const routeAlerts = alerts.filter((a) => a.route_id === route.id);
      const top = [...routeAlerts].sort(
        (a, b) => b.threat_score - a.threat_score || SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity],
      )[0];
      return {
        route_id: route.id,
        city_name: route.city_name,
        hy_flights_per_week: hy?.flights_per_week ?? null,
        competitor_flights_per_week: comps.reduce((s, r) => s + r.flights_per_week, 0),
        hy_capacity_share_pct: seatShare(ds, route.id, [latest]),
        hy_min_fare_usd: hy?.min_fare_usd ?? null,
        lowest_competitor_fare_usd: compFares.length ? Math.min(...compFares) : null,
        max_threat_score: routeAlerts.length ? Math.max(...routeAlerts.map((a) => a.threat_score)) : null,
        status: top ? top.severity : 'normal',
      } satisfies RouteSummary;
    })
    .sort((a, b) => (b.max_threat_score ?? -1) - (a.max_threat_score ?? -1));
}

export function buildRouteDetail(ds: Dataset, routeId: string, alerts: Alert[]): RouteDetail | null {
  const route = ds.routes.find((r) => r.id === routeId);
  if (!route) return null;
  const latest = ds.weeks[ds.weeks.length - 1];
  const airlines: RouteAirline[] = carriersOn(ds, routeId).map((code) => {
    const r = rowsFor(ds, routeId, code).get(latest);
    return {
      code,
      name: ds.airlines.find((a) => a.code === code)?.name ?? code,
      flights_per_week: r?.flights_per_week ?? 0,
      min_fare_usd: r?.min_fare_usd ?? null,
      aircraft_type: r?.aircraft_type ?? null,
    };
  });
  const history = ds.weekly
    .filter((r) => r.route_id === routeId)
    .map((r) => ({
      week_start: r.week_start,
      airline_code: r.airline_code,
      flights_per_week: r.flights_per_week,
      min_fare_usd: r.min_fare_usd,
      seats_per_week: r.seats_per_week,
    }))
    .sort((a, b) => a.week_start.localeCompare(b.week_start));
  return {
    route_id: routeId,
    city_name: route.city_name,
    airlines,
    history,
    events: ds.events.filter((e) => e.route_id === routeId).sort((a, b) => b.date.localeCompare(a.date)),
    alerts: alerts.filter((a) => a.route_id === routeId),
  };
}

export function buildSummary(ds: Dataset, alerts: Alert[]): Summary {
  const open: Partial<Record<Severity, number>> = { high: 0, medium: 0, opportunity: 0 };
  for (const a of alerts) if (a.status === 'new') open[a.severity] = (open[a.severity] ?? 0) + 1;
  const competitors = new Set(ds.weekly.filter((r) => r.airline_code !== OWN_CARRIER).map((r) => r.airline_code));
  return {
    data_mode: 'synthetic',
    last_updated: ds.as_of,
    routes_monitored: ds.routes.length,
    competitors_tracked: competitors.size,
    open_alerts: open,
  };
}

export type { AlertMetrics };

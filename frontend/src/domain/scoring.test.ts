import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, evaluate, pctChange, validateConfig } from './scoring';
import { buildAlerts, buildRoutes, buildSummary, evaluateAll } from './detection';
import { applyOverrides, generateDataset } from '../mock/generator';

const ds = generateDataset();
const alerts = buildAlerts(ds, {});
const byRoute = (r: string) => alerts.filter((a) => a.route_id === r);

describe('section 5 formula', () => {
  it('pctChange never divides by zero', () => {
    expect(pctChange(0, 4)).toBeNull();
    expect(pctChange(null, 4)).toBeNull();
    expect(pctChange(14, 18)).toBe(28.6);
  });

  it('composes the score from capped parts', () => {
    const e = evaluate({
      flights_before: 14,
      flights_after: 18,
      fare_before_usd: 209,
      fare_after_usd: 172,
      hy_capacity_share_before_pct: 46.7,
      hy_capacity_share_after_pct: 39.6,
      has_recent_event: true,
    });
    // 28.6 + min(30, 17.7*1.5=26.55) + min(20, 7.1*2=14.2) + 10 = 79.35 → 79
    expect(e.type).toBe('capacity_increase');
    expect(e.metrics.fare_change_pct).toBe(-17.7);
    expect(e.components).toEqual({ capacity_part: 28.6, price_part: 26.6, share_part: 14.2, event_part: 10 });
    expect(e.threat_score).toBe(79);
    expect(e.severity).toBe('high');
  });

  it('caps each part', () => {
    const e = evaluate({
      flights_before: 5,
      flights_after: 20,
      fare_before_usd: 100,
      fare_after_usd: 50,
      hy_capacity_share_before_pct: 80,
      hy_capacity_share_after_pct: 40,
      has_recent_event: true,
    });
    expect(e.components).toEqual({ capacity_part: 40, price_part: 30, share_part: 20, event_part: 10 });
    expect(e.threat_score).toBe(100);
  });

  it('new entrant from zero baseline has null change pct and a finite score', () => {
    const e = evaluate({
      flights_before: 0,
      flights_after: 4,
      fare_before_usd: null,
      fare_after_usd: 199,
      hy_capacity_share_before_pct: 33.7,
      hy_capacity_share_after_pct: 28.8,
      has_recent_event: false,
    });
    expect(e.type).toBe('new_entrant');
    expect(e.metrics.flights_change_pct).toBeNull();
    expect(Number.isFinite(e.threat_score)).toBe(true);
    expect(e.components.capacity_part).toBe(DEFAULT_CONFIG.newEntrantCapacityPart);
  });

  it('no rule fired → no alert', () => {
    const e = evaluate({
      flights_before: 7,
      flights_after: 7,
      fare_before_usd: 150,
      fare_after_usd: 148,
      hy_capacity_share_before_pct: 50,
      hy_capacity_share_after_pct: 50,
      has_recent_event: false,
    });
    expect(e.type).toBeNull();
    expect(e.threat_score).toBeNull();
  });

  it('severity responds to configurable thresholds', () => {
    const input = {
      flights_before: 14,
      flights_after: 18,
      fare_before_usd: 209,
      fare_after_usd: 172,
      hy_capacity_share_before_pct: 46.7,
      hy_capacity_share_after_pct: 39.6,
      has_recent_event: true,
    };
    expect(evaluate(input, { ...DEFAULT_CONFIG, highThreshold: 85 }).severity).toBe('medium');
  });

  it('rejects invalid config', () => {
    expect(validateConfig({ ...DEFAULT_CONFIG, mediumThreshold: 80 })).not.toEqual([]);
    expect(validateConfig({ ...DEFAULT_CONFIG, priceWeight: -1 })).not.toEqual([]);
    expect(validateConfig(DEFAULT_CONFIG)).toEqual([]);
  });
});

describe('planted scenarios (synthetic dataset)', () => {
  it('generator is deterministic', () => {
    expect(generateDataset()).toEqual(generateDataset());
  });

  it('scenario 1: TAS-MOW Aeroflot is HIGH', () => {
    const [a] = byRoute('TAS-MOW');
    expect(a.airline_code).toBe('SU');
    expect(a.type).toBe('capacity_increase');
    expect(a.severity).toBe('high');
    expect(a.metrics.flights_before).toBe(14);
    expect(a.metrics.flights_after).toBe(18);
    expect(a.metrics.flights_change_pct).toBe(28.6);
    expect(a.metrics.fare_change_pct!).toBeLessThan(-15);
    expect(a.metrics.hy_capacity_share_after_pct!).toBeLessThan(a.metrics.hy_capacity_share_before_pct!);
    expect(byRoute('TAS-MOW')).toHaveLength(1);
  });

  it('scenario 2: TAS-DXB Centrum Air new entrant is MEDIUM', () => {
    const [a] = byRoute('TAS-DXB');
    expect(a.airline_code).toBe('C6');
    expect(a.type).toBe('new_entrant');
    expect(a.severity).toBe('medium');
    expect(a.metrics.flights_change_pct).toBeNull();
    expect(byRoute('TAS-DXB')).toHaveLength(1);
  });

  it('scenario 3: TAS-IST Turkish Airlines cut is OPPORTUNITY', () => {
    const [a] = byRoute('TAS-IST');
    expect(a.type).toBe('capacity_cut');
    expect(a.severity).toBe('opportunity');
  });

  it('scenario 4: other routes produce no alert', () => {
    const quiet = ['TAS-LED', 'TAS-ALA', 'TAS-ICN', 'TAS-DEL', 'TAS-JED'];
    for (const r of quiet) expect(byRoute(r)).toEqual([]);
    expect(alerts).toHaveLength(3);
  });

  it('summary counts are derived from alerts', () => {
    const s = buildSummary(ds, alerts);
    expect(s.routes_monitored).toBe(8);
    expect(s.competitors_tracked).toBe(6);
    expect(s.open_alerts).toEqual({ high: 1, medium: 1, opportunity: 1 });
    const decided = buildAlerts(ds, { [alerts[0].id]: { status: 'accepted', note: null, decided_by: 'a', decided_at: 'x' } });
    expect(buildSummary(ds, decided).open_alerts.high).toBe(0);
  });

  it('routes are sorted by threat score and quiet routes have null score', () => {
    const routes = buildRoutes(ds, alerts);
    expect(routes[0].route_id).toBe('TAS-MOW');
    expect(routes.find((r) => r.route_id === 'TAS-ALA')!.max_threat_score).toBeNull();
    const mow = routes[0];
    expect(mow.hy_flights_per_week).toBe(21);
    expect(mow.competitor_flights_per_week).toBe(32);
  });
});

describe('analyst scenario overrides', () => {
  it('recalculates the TAS-MOW alert when inputs change', () => {
    const softer = applyOverrides(ds, [
      { route_id: 'TAS-MOW', airline_code: 'SU', flights_per_week: 15, min_fare_usd: 205, seats_per_flight: null },
    ]);
    const mow = evaluateAll(softer).find((e) => e.route_id === 'TAS-MOW' && e.airline_code === 'SU')!;
    expect(mow.metrics.flights_after).toBe(15);
    expect(mow.type).toBeNull(); // +7 % and −2 %: below every threshold
  });

  it('never modifies earlier weeks (history preserved)', () => {
    const changed = applyOverrides(ds, [
      { route_id: 'TAS-MOW', airline_code: 'SU', flights_per_week: 30, min_fare_usd: 100, seats_per_flight: 200 },
    ]);
    const earlier = (d: typeof ds) => d.weekly.filter((r) => r.week_start !== d.weeks[d.weeks.length - 1]);
    expect(earlier(changed)).toEqual(earlier(ds));
    expect(ds).toEqual(generateDataset()); // input not mutated
  });
});

describe('missing values and CSV export', () => {
  it('unknown seat capacity makes the share null instead of 0', async () => {
    const { applyOverrides: apply } = await import('../mock/generator');
    const d = apply(ds, [{ route_id: 'TAS-ALA', airline_code: 'KC', flights_per_week: 7, min_fare_usd: 146, seats_per_flight: null }]);
    const unknownSeats = { ...d, weekly: d.weekly.map((r) => (r.route_id === 'TAS-ALA' && r.airline_code === 'KC' ? { ...r, seats_per_week: null } : r)) };
    const route = buildRoutes(unknownSeats, buildAlerts(unknownSeats, {})).find((r) => r.route_id === 'TAS-ALA')!;
    expect(route.hy_capacity_share_pct).toBeNull();
  });

  it('CSV keeps unknown as empty and neutralises formula-like text', async () => {
    const { toCsv, weeklyCsv } = await import('./csv');
    expect(toCsv(['a', 'b'], [[null, '=SUM(A1)']])).toBe('a,b\n,\'=SUM(A1)\n');
    expect(toCsv(['a'], [[-17.7]])).toBe('a\n-17.7\n');
    const csv = weeklyCsv(ds);
    expect(csv.split('\n')[0]).toContain('min_advertised_fare_usd');
    expect(csv.trim().split('\n')).toHaveLength(ds.weekly.length + 1);
  });
});

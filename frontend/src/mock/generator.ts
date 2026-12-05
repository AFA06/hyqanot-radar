// Deterministic SYNTHETIC data generator for mock mode (fixed seed).
// Real airline names and routes, generated numbers. Carrier sets per route are a
// synthetic scenario and do not reflect actual published schedules.
// Planted scenarios (section 2 of the team plan):
//   1. TAS-MOW: SU 14 → 18 weekly flights in the latest week, min fare ≈ −18 %.
//   2. TAS-DXB: C6 launches the route (0 → 4) plus a promo event.
//   3. TAS-IST: TK 14 → 10 weekly flights.
//   4. Other routes: fare noise only.

import type { MarketEvent } from '../api/types';
import type { Dataset, WeeklyRow } from '../domain/dataset';

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const SEED = 20261206;
export const AS_OF = '2026-12-05T08:00:00';

/** Assumed seats per aircraft type — a synthetic ASSUMPTION, not airline configuration data. */
export const SEATS_ASSUMPTION: Record<string, number> = {
  A320: 180,
  A320neo: 186,
  A321: 220,
  A321neo: 196,
  'B737 MAX 8': 174,
  'B787-8': 246,
};

interface CarrierPlan {
  code: string;
  flights: number;
  aircraft: string;
  fare: number | null;
  /** Override for the latest week (planted scenario). */
  latest?: { flights?: number; fareFactor?: number; fare?: number };
  /** Carrier does not operate before the latest week (new entrant). */
  newEntrant?: boolean;
}

const PLAN: { id: string; city: string; carriers: CarrierPlan[] }[] = [
  {
    id: 'TAS-MOW',
    city: 'Moscow',
    carriers: [
      { code: 'HY', flights: 21, aircraft: 'A320neo', fare: 210 },
      { code: 'SU', flights: 14, aircraft: 'A321', fare: 209, latest: { flights: 18, fareFactor: 0.82 } },
      { code: 'C6', flights: 7, aircraft: 'A320', fare: 195 },
      { code: 'HH', flights: 7, aircraft: 'A321', fare: 188 },
    ],
  },
  {
    id: 'TAS-LED',
    city: 'Saint Petersburg',
    carriers: [
      { code: 'HY', flights: 7, aircraft: 'A320neo', fare: 232 },
      { code: 'SU', flights: 4, aircraft: 'A320', fare: 226 },
      { code: 'C6', flights: 3, aircraft: 'A320', fare: 205 },
    ],
  },
  {
    id: 'TAS-IST',
    city: 'Istanbul',
    carriers: [
      { code: 'HY', flights: 14, aircraft: 'A321neo', fare: 290 },
      { code: 'TK', flights: 14, aircraft: 'A321neo', fare: 280, latest: { flights: 10 } },
    ],
  },
  {
    id: 'TAS-DXB',
    city: 'Dubai',
    carriers: [
      { code: 'HY', flights: 7, aircraft: 'A320neo', fare: 260 },
      { code: 'FZ', flights: 14, aircraft: 'B737 MAX 8', fare: 236 },
      { code: 'C6', flights: 0, aircraft: 'A320', fare: null, newEntrant: true, latest: { flights: 4, fare: 199 } },
    ],
  },
  {
    id: 'TAS-ALA',
    city: 'Almaty',
    carriers: [
      { code: 'HY', flights: 7, aircraft: 'A320neo', fare: 150 },
      { code: 'KC', flights: 7, aircraft: 'A320neo', fare: 146 },
    ],
  },
  {
    id: 'TAS-ICN',
    city: 'Seoul',
    carriers: [
      { code: 'HY', flights: 7, aircraft: 'B787-8', fare: 480 },
      { code: 'HH', flights: 2, aircraft: 'A321', fare: 432 },
    ],
  },
  {
    id: 'TAS-DEL',
    city: 'Delhi',
    carriers: [
      { code: 'HY', flights: 4, aircraft: 'A320neo', fare: 240 },
      { code: 'C6', flights: 2, aircraft: 'A320', fare: 221 },
    ],
  },
  {
    id: 'TAS-JED',
    city: 'Jeddah',
    carriers: [
      { code: 'HY', flights: 5, aircraft: 'B787-8', fare: 520 },
      { code: 'HH', flights: 2, aircraft: 'A321', fare: 497 },
    ],
  },
];

const EVENTS: MarketEvent[] = [
  {
    id: 1,
    date: '2026-12-01',
    airline_code: 'SU',
    route_id: 'TAS-MOW',
    type: 'frequency_change',
    title: 'Aeroflot увеличивает частоту Tashkent–Moscow',
    summary: 'Синтетическое событие: расписание на следующий период показывает 18 рейсов в неделю вместо 14.',
    source_name: 'synthetic',
    source_url: null,
  },
  {
    id: 2,
    date: '2026-12-02',
    airline_code: 'SU',
    route_id: 'TAS-MOW',
    type: 'promo',
    title: 'Aeroflot: акционные тарифы Tashkent–Moscow',
    summary: 'Синтетическое событие: снижены минимальные объявленные тарифы; условия багажа и возврата не указаны.',
    source_name: 'synthetic',
    source_url: null,
  },
  {
    id: 3,
    date: '2026-12-03',
    airline_code: 'TK',
    route_id: 'TAS-IST',
    type: 'frequency_change',
    title: 'Turkish Airlines сокращает Tashkent–Istanbul',
    summary: 'Синтетическое событие: 10 рейсов в неделю вместо 14 в следующем периоде.',
    source_name: 'synthetic',
    source_url: null,
  },
  {
    id: 4,
    date: '2026-12-04',
    airline_code: 'C6',
    route_id: 'TAS-DXB',
    type: 'new_route',
    title: 'Centrum Air launches Tashkent–Dubai',
    summary: 'Синтетическое событие: 4 рейса в неделю с 15 января, стартовые промо-тарифы.',
    source_name: 'synthetic',
    source_url: null,
  },
  {
    id: 5,
    date: '2026-11-18',
    airline_code: 'KC',
    route_id: 'TAS-ALA',
    type: 'news',
    title: 'Air Astana: обновление программы лояльности',
    summary: 'Синтетическое событие без изменения расписания или тарифов на маршруте.',
    source_name: 'synthetic',
    source_url: null,
  },
];

const AIRLINES = [
  { code: 'HY', name: 'Uzbekistan Airways', is_own: true },
  { code: 'SU', name: 'Aeroflot', is_own: false },
  { code: 'C6', name: 'Centrum Air', is_own: false },
  { code: 'HH', name: 'Qanot Sharq', is_own: false },
  { code: 'TK', name: 'Turkish Airlines', is_own: false },
  { code: 'FZ', name: 'flydubai', is_own: false },
  { code: 'KC', name: 'Air Astana', is_own: false },
];

function weekStarts(): string[] {
  const out: string[] = [];
  const start = Date.UTC(2026, 8, 14); // Monday 2026-09-14
  for (let i = 0; i < 12; i++) out.push(new Date(start + i * 7 * 86400000).toISOString().slice(0, 10));
  return out;
}

export function generateDataset(seed: number = SEED): Dataset {
  const rand = mulberry32(seed);
  const weeks = weekStarts();
  const weekly: WeeklyRow[] = [];
  for (const route of PLAN) {
    for (const c of route.carriers) {
      const seats = SEATS_ASSUMPTION[c.aircraft] ?? null;
      weeks.forEach((week, i) => {
        const isLatest = i === weeks.length - 1;
        const noise = 1 + (rand() - 0.5) * 0.04; // ±2 % fare noise, consumed for every row
        if (c.newEntrant && !isLatest) return; // not operating yet
        const flights = isLatest && c.latest?.flights !== undefined ? c.latest.flights : c.flights;
        let fare: number | null = c.fare === null ? null : Math.round(c.fare * noise);
        if (isLatest && c.latest?.fare !== undefined) fare = c.latest.fare;
        if (isLatest && c.latest?.fareFactor !== undefined && c.fare !== null)
          fare = Math.round(c.fare * c.latest.fareFactor);
        weekly.push({
          route_id: route.id,
          airline_code: c.code,
          week_start: week,
          flights_per_week: flights,
          aircraft_type: c.aircraft,
          seats_per_week: seats === null ? null : seats * flights,
          min_fare_usd: fare,
          source: 'synthetic',
        });
      });
    }
  }
  return {
    as_of: AS_OF,
    airlines: AIRLINES.filter((a) => weekly.some((r) => r.airline_code === a.code)),
    routes: PLAN.map((p) => ({ id: p.id, origin: 'TAS', destination: p.id.split('-')[1], city_name: p.city })),
    weeks,
    weekly,
    events: EVENTS,
  };
}

export interface ScenarioOverride {
  route_id: string;
  airline_code: string;
  flights_per_week: number;
  min_fare_usd: number | null;
  /** Seats per flight assumption; null keeps the aircraft-type assumption. */
  seats_per_flight: number | null;
}

/** Applies analyst-entered values to the LATEST week only. Earlier weeks are never modified. */
export function applyOverrides(ds: Dataset, overrides: ScenarioOverride[]): Dataset {
  if (!overrides.length) return ds;
  const latest = ds.weeks[ds.weeks.length - 1];
  const weekly = ds.weekly.map((r) => ({ ...r }));
  for (const o of overrides) {
    let row = weekly.find((r) => r.route_id === o.route_id && r.airline_code === o.airline_code && r.week_start === latest);
    const prev = [...weekly].reverse().find((r) => r.route_id === o.route_id && r.airline_code === o.airline_code);
    if (!row) {
      row = {
        route_id: o.route_id,
        airline_code: o.airline_code,
        week_start: latest,
        flights_per_week: 0,
        aircraft_type: prev?.aircraft_type ?? null,
        seats_per_week: null,
        min_fare_usd: null,
        source: 'analyst_scenario',
      };
      weekly.push(row);
    }
    const perFlight =
      o.seats_per_flight ?? (row.aircraft_type ? (SEATS_ASSUMPTION[row.aircraft_type] ?? null) : null);
    row.flights_per_week = o.flights_per_week;
    row.min_fare_usd = o.min_fare_usd;
    row.seats_per_week = perFlight === null ? null : perFlight * o.flights_per_week;
    row.source = 'analyst_scenario';
  }
  return { ...ds, weekly };
}

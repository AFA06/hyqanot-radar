// Internal dataset shape for mock mode. Mirrors the SQLite tables in section 3
// of docs/history/original-team-plan.md (weekly_flights + prices merged per week).

import type { MarketEvent } from '../api/types';

export interface AirlineRow {
  code: string;
  name: string;
  is_own: boolean;
}

export interface RouteRow {
  id: string;
  origin: string;
  destination: string;
  city_name: string;
}

export interface WeeklyRow {
  route_id: string;
  airline_code: string;
  week_start: string; // ISO date (Monday)
  flights_per_week: number;
  aircraft_type: string | null;
  /** ASSUMPTION: flights × assumed seats per aircraft. */
  seats_per_week: number | null;
  /** Advertised minimum one-way fare, USD. Conditions (baggage, refund) NOT normalised. */
  min_fare_usd: number | null;
  source: string;
}

export interface Dataset {
  as_of: string; // ISO datetime, "last_updated"
  airlines: AirlineRow[];
  routes: RouteRow[];
  weeks: string[]; // ordered week_start values
  weekly: WeeklyRow[];
  events: MarketEvent[];
}

export const OWN_CARRIER = 'HY';

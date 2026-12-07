// Types for the shared API contract — docs/history/original-team-plan.md, section 4.
// Field names are fixed by the contract. Do not rename.
// Fields marked "(proposed)" are NOT in the agreed contract yet; the frontend treats them as optional.
// See frontend/docs/CONTRACT_NOTES.md.

export type Severity = 'high' | 'medium' | 'low' | 'opportunity';
export type AlertType = 'capacity_increase' | 'price_drop' | 'new_entrant' | 'capacity_cut';
export type AlertStatus = 'new' | 'accepted' | 'ignored';
export type EventType = 'new_route' | 'frequency_change' | 'promo' | 'news';

export interface Summary {
  data_mode: string; // "synthetic"
  last_updated: string;
  routes_monitored: number;
  competitors_tracked: number;
  open_alerts: Partial<Record<Severity, number>>;
}

export interface RouteSummary {
  route_id: string;
  city_name: string;
  hy_flights_per_week: number | null;
  competitor_flights_per_week: number | null;
  /** Scheduled capacity share among monitored carriers — NOT passenger market share. */
  hy_capacity_share_pct: number | null;
  hy_min_fare_usd: number | null;
  lowest_competitor_fare_usd: number | null;
  /** Configurable prioritisation indicator 0–100. null when the route has no alert. */
  max_threat_score: number | null;
  /** Alert severity of the top alert, or "normal". */
  status: Severity | 'normal';
}

export interface RouteAirline {
  code: string;
  name: string;
  flights_per_week: number | null;
  min_fare_usd: number | null;
  aircraft_type: string | null;
}

export interface HistoryPoint {
  week_start: string;
  airline_code: string;
  flights_per_week: number | null;
  min_fare_usd: number | null;
  /** (proposed) present in DB table weekly_flights; optional here. */
  seats_per_week?: number | null;
}

export interface MarketEvent {
  id: number;
  date: string;
  airline_code: string;
  route_id: string | null;
  type: EventType;
  title: string;
  summary: string;
  source_name: string;
  source_url: string | null;
}

export interface AlertMetrics {
  flights_before?: number | null;
  flights_after?: number | null;
  /** null for a new entrant (zero baseline). */
  flights_change_pct?: number | null;
  fare_before_usd?: number | null;
  fare_after_usd?: number | null;
  fare_change_pct?: number | null;
  hy_capacity_share_before_pct?: number | null;
  hy_capacity_share_after_pct?: number | null;
}

export interface Alert {
  id: number;
  route_id: string;
  airline_code: string;
  type: AlertType;
  severity: Severity;
  threat_score: number;
  metrics: AlertMetrics;
  explanation: string;
  recommendation: string;
  status: AlertStatus;
  // From the alerts table (section 3); returned by the decision endpoint.
  created_at?: string | null;
  decided_by?: string | null;
  decided_at?: string | null;
  note?: string | null;
  /** (proposed) how explanation/recommendation were produced. */
  explanation_mode?: 'llm' | 'fallback' | null;
}

export interface RouteDetail {
  route_id: string;
  /** (proposed) not in the example, used for display when present. */
  city_name?: string;
  airlines: RouteAirline[];
  history: HistoryPoint[];
  events: MarketEvent[];
  alerts: Alert[];
}

export interface DecisionRequest {
  decision: 'accepted' | 'ignored';
  note: string;
  user: string;
}

export interface AskRequest {
  question: string;
}

export interface AskResponse {
  answer: string;
  facts_used: { type: 'alert' | 'event' | 'route' | string; id: number | string }[];
  mode: 'llm' | 'fallback';
}

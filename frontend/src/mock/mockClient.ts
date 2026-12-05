// Mock-mode implementation of the section 4 contract.
// Responses are COMPUTED from the deterministic synthetic dataset with the section 5 rules,
// so they follow the agreed schemas without hardcoded outcomes.
// Decisions, analyst scenario inputs and scoring settings persist in localStorage.

import type { ApiClient } from '../api/client';
import { ApiError } from '../api/client';
import type { Alert, AskRequest, DecisionRequest, MarketEvent, RouteDetail } from '../api/types';
import { fallbackAnswer } from '../domain/advisor';
import type { Dataset } from '../domain/dataset';
import { buildAlerts, buildRouteDetail, buildRoutes, buildSummary, type DecisionRecord } from '../domain/detection';
import { DEFAULT_CONFIG, validateConfig, type ScoringConfig } from '../domain/scoring';
import { applyOverrides, generateDataset, type ScenarioOverride } from './generator';

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const STORAGE_KEY = 'hyqanot-radar:mock-state:v1';

export interface MockState {
  decisions: Record<number, DecisionRecord>;
  overrides: ScenarioOverride[];
  config: ScoringConfig;
}

const emptyState = (): MockState => ({ decisions: {}, overrides: [], config: { ...DEFAULT_CONFIG } });

export class MockApiClient implements ApiClient {
  readonly mode = 'mock' as const;
  private readonly base: Dataset = generateDataset();
  private state: MockState;

  constructor(private readonly store: KeyValueStore | null) {
    this.state = this.load();
  }

  private load(): MockState {
    try {
      const raw = this.store?.getItem(STORAGE_KEY);
      if (!raw) return emptyState();
      const parsed = JSON.parse(raw) as Partial<MockState>;
      return {
        decisions: parsed.decisions ?? {},
        overrides: Array.isArray(parsed.overrides) ? parsed.overrides : [],
        config: { ...DEFAULT_CONFIG, ...(parsed.config ?? {}) },
      };
    } catch {
      return emptyState();
    }
  }

  private save() {
    this.store?.setItem(STORAGE_KEY, JSON.stringify(this.state));
  }

  /** Simulates network latency so loading states are exercised. */
  private async tick<T>(fn: () => T): Promise<T> {
    await new Promise((r) => setTimeout(r, 60));
    return fn();
  }

  // ---- derived data --------------------------------------------------------
  dataset(): Dataset {
    return applyOverrides(this.base, this.state.overrides);
  }
  baseDataset(): Dataset {
    return this.base;
  }
  private alerts(): Alert[] {
    return buildAlerts(this.dataset(), this.state.decisions, this.state.config);
  }
  private airlineName = (code: string) => this.base.airlines.find((a) => a.code === code)?.name ?? code;

  // ---- contract endpoints --------------------------------------------------
  getSummary() {
    return this.tick(() => buildSummary(this.dataset(), this.alerts()));
  }
  getRoutes() {
    return this.tick(() => buildRoutes(this.dataset(), this.alerts()));
  }
  getRoute(routeId: string) {
    return this.tick((): RouteDetail => {
      const d = buildRouteDetail(this.dataset(), routeId, this.alerts());
      if (!d) throw new ApiError(`Маршрут ${routeId} не найден`, 404, `/api/routes/${routeId}`);
      return d;
    });
  }
  getEvents(params: { route_id?: string; limit?: number } = {}) {
    return this.tick((): MarketEvent[] =>
      this.base.events
        .filter((e) => !params.route_id || e.route_id === params.route_id)
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, params.limit ?? 20),
    );
  }
  getAlerts(params: { status?: string } = {}) {
    return this.tick(() => this.alerts().filter((a) => !params.status || a.status === params.status));
  }
  postDecision(alertId: number, body: DecisionRequest) {
    return this.tick((): Alert => {
      if (body.decision !== 'accepted' && body.decision !== 'ignored')
        throw new ApiError('decision должен быть accepted или ignored', 422, `/api/alerts/${alertId}/decision`);
      if (!this.alerts().some((a) => a.id === alertId))
        throw new ApiError(`Сигнал ${alertId} не найден`, 404, `/api/alerts/${alertId}/decision`);
      this.state.decisions[alertId] = {
        status: body.decision,
        note: body.note.trim().slice(0, 500) || null,
        decided_by: body.user || 'analyst',
        decided_at: new Date().toISOString(),
      };
      this.save();
      return this.alerts().find((a) => a.id === alertId)!;
    });
  }
  ask(body: AskRequest) {
    return this.tick(() => {
      const q = body.question.trim();
      if (!q) throw new ApiError('Пустой вопрос', 422, '/api/ask');
      const ds = this.dataset();
      const alerts = this.alerts();
      return fallbackAnswer(q, {
        alerts,
        events: this.base.events,
        routes: buildRoutes(ds, alerts),
        airlineName: this.airlineName,
      });
    });
  }

  // ---- mock-only demo controls (see docs/CONTRACT_NOTES.md for proposed backend equivalents)
  getConfig(): ScoringConfig {
    return { ...this.state.config };
  }
  setConfig(config: ScoringConfig): string[] {
    const errors = validateConfig(config);
    if (errors.length) return errors;
    this.state.config = { ...config };
    this.save();
    return [];
  }
  getOverrides(): ScenarioOverride[] {
    return [...this.state.overrides];
  }
  /** Applies analyst-entered latest-week values. A changed situation re-opens the alert for review. */
  applyScenario(overrides: ScenarioOverride[]) {
    for (const o of overrides) {
      this.state.overrides = this.state.overrides.filter(
        (x) => !(x.route_id === o.route_id && x.airline_code === o.airline_code),
      );
      this.state.overrides.push(o);
    }
    const routes = new Set(overrides.map((o) => o.route_id));
    for (const a of buildAlerts(this.dataset(), {}, this.state.config))
      if (routes.has(a.route_id)) delete this.state.decisions[a.id];
    this.save();
  }
  reset() {
    this.state = emptyState();
    this.store?.removeItem(STORAGE_KEY);
  }
}

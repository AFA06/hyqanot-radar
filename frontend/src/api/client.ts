// Central API adapter. Two EXPLICIT modes:
//   - "mock":      deterministic synthetic data computed in the browser (no network)
//   - "connected": the FastAPI backend at VITE_API_BASE_URL (section 4 contract)
// The client never falls back silently from connected to mock on failure.

import type {
  Alert,
  AskRequest,
  AskResponse,
  DecisionRequest,
  MarketEvent,
  RouteDetail,
  RouteSummary,
  Summary,
} from './types';

export type DataMode = 'mock' | 'connected';

export interface ApiClient {
  readonly mode: DataMode;
  getSummary(): Promise<Summary>;
  getRoutes(): Promise<RouteSummary[]>;
  getRoute(routeId: string): Promise<RouteDetail>;
  getEvents(params?: { route_id?: string; limit?: number }): Promise<MarketEvent[]>;
  getAlerts(params?: { status?: string }): Promise<Alert[]>;
  postDecision(alertId: number, body: DecisionRequest): Promise<Alert>;
  ask(body: AskRequest): Promise<AskResponse>;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
    readonly url: string,
  ) {
    super(message);
  }
}

export const DEFAULT_API_BASE_URL: string =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') || 'http://localhost:8000';

export class HttpApiClient implements ApiClient {
  readonly mode = 'connected' as const;
  constructor(readonly baseUrl: string = DEFAULT_API_BASE_URL) {}

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    let res: Response;
    try {
      res = await fetch(url, {
        ...init,
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
      });
    } catch (e) {
      throw new ApiError(
        `Сервер недоступен (${(e as Error).name === 'AbortError' ? 'таймаут' : 'нет соединения'})`,
        null,
        url,
      );
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) {
      let detail = '';
      try {
        detail = JSON.stringify(await res.json());
      } catch {
        /* body not JSON */
      }
      throw new ApiError(`Ошибка API ${res.status} ${detail}`.trim(), res.status, url);
    }
    return (await res.json()) as T;
  }

  private qs(params: Record<string, string | number | undefined>): string {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') p.set(k, String(v));
    const s = p.toString();
    return s ? `?${s}` : '';
  }

  getSummary() {
    return this.request<Summary>('/api/summary');
  }
  getRoutes() {
    return this.request<RouteSummary[]>('/api/routes');
  }
  getRoute(routeId: string) {
    return this.request<RouteDetail>(`/api/routes/${encodeURIComponent(routeId)}`);
  }
  getEvents(params: { route_id?: string; limit?: number } = {}) {
    return this.request<MarketEvent[]>(`/api/events${this.qs({ limit: 20, ...params })}`);
  }
  getAlerts(params: { status?: string } = {}) {
    return this.request<Alert[]>(`/api/alerts${this.qs(params)}`);
  }
  postDecision(alertId: number, body: DecisionRequest) {
    return this.request<Alert>(`/api/alerts/${alertId}/decision`, { method: 'POST', body: JSON.stringify(body) });
  }
  ask(body: AskRequest) {
    return this.request<AskResponse>('/api/ask', { method: 'POST', body: JSON.stringify(body) });
  }
}

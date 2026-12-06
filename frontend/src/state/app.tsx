// App-wide state: the active API client (explicit mode), a data version counter used to
// re-fetch after mutations, and a tiny hash router.

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DEFAULT_API_BASE_URL, HttpApiClient, type ApiClient, type DataMode } from '../api/client';
import { MockApiClient } from '../mock/mockClient';

const MODE_KEY = 'hyqanot-radar:mode';
const BRIEFS_KEY = 'hyqanot-radar:briefs:v1';

/** Public static demo (GitHub Pages): local simulation only, no backend. */
export const PREV_KEY = 'hyqanot-radar:prev-location';
export const PUBLIC_DEMO = import.meta.env.VITE_PUBLIC_DEMO === '1';

function initialMode(): DataMode {
  if (PUBLIC_DEMO) return 'mock';
  const saved = localStorage.getItem(MODE_KEY);
  if (saved === 'mock' || saved === 'connected') return saved;
  return import.meta.env.VITE_DATA_MODE === 'api' ? 'connected' : 'mock';
}

interface AppState {
  client: ApiClient;
  mock: MockApiClient | null;
  mode: DataMode;
  apiBaseUrl: string;
  setMode(mode: DataMode): void;
  version: number;
  bump(): void;
  route: string[];
  navigate(path: string): void;
  resetDemo(): void;
}

const Ctx = createContext<AppState | null>(null);

function parseHash(): string[] {
  const h = window.location.hash.replace(/^#\/?/, '');
  return h ? h.split('/').map(decodeURIComponent) : [];
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<DataMode>(initialMode);
  const [version, setVersion] = useState(0);
  const [route, setRoute] = useState<string[]>(parseHash);

  const mock = useMemo(() => (mode === 'mock' ? new MockApiClient(window.localStorage) : null), [mode]);
  const client = useMemo<ApiClient>(() => mock ?? new HttpApiClient(DEFAULT_API_BASE_URL), [mock]);

  useEffect(() => {
    const on = (e: HashChangeEvent) => {
      // Remember where the analyst came from, for contextual "Назад" links (browser history stays the source of truth).
      try {
        sessionStorage.setItem(PREV_KEY, new URL(e.oldURL).hash || '#/');
      } catch {
        /* storage unavailable: back links fall back to their default destination */
      }
      setRoute(parseHash());
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  const bump = useCallback(() => setVersion((v) => v + 1), []);
  const navigate = useCallback((path: string) => {
    window.location.hash = path.startsWith('/') ? path : `/${path}`;
  }, []);
  const setMode = useCallback((m: DataMode) => {
    if (PUBLIC_DEMO) return;
    localStorage.setItem(MODE_KEY, m);
    setModeState(m);
    setVersion((v) => v + 1);
  }, []);
  const resetDemo = useCallback(() => {
    mock?.reset();
    clearBriefs();
    setVersion((v) => v + 1);
  }, [mock]);

  const value = useMemo<AppState>(
    () => ({ client, mock, mode, apiBaseUrl: DEFAULT_API_BASE_URL, setMode, version, bump, route, navigate, resetDemo }),
    [client, mock, mode, setMode, version, bump, route, navigate, resetDemo],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp outside AppProvider');
  return v;
}

/**
 * Generic loader with explicit loading / error / data states.
 * Re-fetches when the client, the data version or `key` changes.
 * State is only set from async callbacks; "loading" is derived by comparing request keys.
 */
export function useLoad<T>(fn: (c: ApiClient) => Promise<T>, key: string = '') {
  const { client, version } = useApp();
  const fnRef = useRef(fn);
  // "Latest callback" pattern: layout effects run before the fetch effect below.
  useLayoutEffect(() => {
    fnRef.current = fn;
  });
  const requestKey = `${client.mode}|${version}|${key}`;
  const [state, setState] = useState<{ key: string | null; error: string | null; data: T | null }>({
    key: null,
    error: null,
    data: null,
  });
  useEffect(() => {
    let alive = true;
    fnRef.current(client).then(
      (data) => alive && setState({ key: requestKey, error: null, data }),
      (e: Error) => alive && setState({ key: requestKey, error: e.message, data: null }),
    );
    return () => {
      alive = false;
    };
  }, [client, requestKey]);
  // Keep showing previous data of the SAME page key while re-fetching after a mutation.
  const samePage = state.key !== null && state.key.split('|')[2] === key && state.key.split('|')[0] === client.mode;
  return {
    loading: state.key !== requestKey,
    error: state.key === requestKey ? state.error : null,
    data: samePage ? state.data : null,
  };
}

// ---- cached commercial briefs (display cache, keyed by mode + alert id) ----------
export interface StoredBrief {
  answer: string;
  mode: 'llm' | 'fallback';
  facts_used: { type: string; id: number | string }[];
  generated_at: string;
  question: string;
  /** Alert score/metrics at generation time, to flag stale briefs. */
  signature?: string;
}

function readBriefs(): Record<string, StoredBrief> {
  try {
    return JSON.parse(localStorage.getItem(BRIEFS_KEY) ?? '{}');
  } catch {
    return {};
  }
}
export function getBrief(mode: DataMode, alertId: number): StoredBrief | null {
  return readBriefs()[`${mode}:${alertId}`] ?? null;
}
export function saveBrief(mode: DataMode, alertId: number, b: StoredBrief) {
  const all = readBriefs();
  all[`${mode}:${alertId}`] = b;
  localStorage.setItem(BRIEFS_KEY, JSON.stringify(all));
}
export function clearBriefs() {
  localStorage.removeItem(BRIEFS_KEY);
}

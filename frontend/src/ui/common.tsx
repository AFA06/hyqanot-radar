import type { ReactNode } from 'react';
import { AlertTriangle, Database, Loader2, ServerCrash } from 'lucide-react';
import type { AlertStatus, Severity } from '../api/types';
import { ru } from '../i18n/ru';
import { useApp } from '../state/app';

export const fmt = {
  num: (x: number | null | undefined, digits = 0) =>
    x == null ? '—' : x.toLocaleString('ru-RU', { maximumFractionDigits: digits, minimumFractionDigits: 0 }),
  pct: (x: number | null | undefined) => (x == null ? '—' : `${x.toLocaleString('ru-RU', { maximumFractionDigits: 1 })}%`),
  signedPct: (x: number | null | undefined) =>
    x == null ? '—' : `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toLocaleString('ru-RU', { maximumFractionDigits: 1 })}%`,
  usd: (x: number | null | undefined) => (x == null ? '—' : `$${x.toLocaleString('ru-RU', { maximumFractionDigits: 1 })}`),
  date: (s: string | null | undefined) => {
    if (!s) return '—';
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? s : d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
  },
  dateTime: (s: string | null | undefined) => {
    if (!s) return '—';
    const d = new Date(s);
    return Number.isNaN(d.getTime())
      ? s
      : d.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  },
};

export function SeverityBadge({ s }: { s: Severity | 'normal' }) {
  return <span className={`badge sev-${s}`}>{ru.severity[s]}</span>;
}

export function StatusBadge({ s }: { s: AlertStatus }) {
  return <span className={`badge st-${s}`}>{ru.status[s]}</span>;
}

export function SyntheticBadge() {
  return (
    <span className="badge synthetic" title="Все данные сгенерированы для демонстрации. Реальные данные авиакомпании не используются.">
      <Database size={12} /> {ru.syntheticBadge}
    </span>
  );
}

export function Card({ title, actions, children, className = '' }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      {(title || actions) && (
        <header className="card-head">
          {title && <h2>{title}</h2>}
          {actions && <div className="card-actions">{actions}</div>}
        </header>
      )}
      <div className="card-body">{children}</div>
    </section>
  );
}

export function Kpi({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: string; tone?: 'high' | 'medium' | 'opportunity' }) {
  return (
    <div className={`kpi ${tone ? `kpi-${tone}` : ''}`} title={hint}>
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{value}</div>
      {hint && <div className="kpi-hint">{hint}</div>}
    </div>
  );
}

export function Loading() {
  return (
    <div className="state">
      <Loader2 className="spin" size={18} /> Загрузка…
    </div>
  );
}

export function ErrorState({ message }: { message: string }) {
  const { mode, apiBaseUrl, navigate } = useApp();
  return (
    <div className="state state-error" role="alert">
      <ServerCrash size={18} />
      <div>
        <strong>Не удалось получить данные.</strong> {message}
        {mode === 'connected' && (
          <p>
            Режим «бэкенд» ({apiBaseUrl}). Синтетические данные НЕ подставляются автоматически. Запустите бэкенд или{' '}
            <button className="linklike" onClick={() => navigate('/settings')}>
              переключите режим вручную
            </button>
            .
          </p>
        )}
      </div>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="state state-empty">{children}</div>;
}

export function Note({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warn' }) {
  return (
    <div className={`note note-${tone}`}>
      {tone === 'warn' && <AlertTriangle size={14} />} <span>{children}</span>
    </div>
  );
}

export function Loadable<T>({ state, children }: { state: { loading: boolean; error: string | null; data: T | null }; children: (d: T) => ReactNode }) {
  if (state.error) return <ErrorState message={state.error} />;
  if (state.loading && state.data === null) return <Loading />;
  if (state.data === null) return <Loading />;
  return <>{children(state.data)}</>;
}

/**
 * Provenance label: in local mode, shows which route/airline values of the latest week were
 * entered by the analyst in the scenario editor (i.e. NOT synthetic observations).
 */
export function ScenarioProvenance({ routeId }: { routeId?: string }) {
  const { mock, navigate } = useApp();
  const overrides = (mock?.getOverrides() ?? []).filter((o) => !routeId || o.route_id === routeId);
  if (!overrides.length) return null;
  return (
    <Note tone="warn">
      Применён сценарий аналитика — последняя неделя изменена вручную (не наблюдение):{' '}
      {overrides.map((o) => `${o.route_id} ${o.airline_code}: ${o.flights_per_week} рейс./нед.${o.min_fare_usd == null ? '' : `, $${o.min_fare_usd}`}`).join('; ')}.{' '}
      <button className="linklike" onClick={() => navigate('/settings')}>
        Сбросить демо
      </button>
    </Note>
  );
}

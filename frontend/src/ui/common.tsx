import type { ReactNode } from 'react';
import { AlertTriangle, Database, Loader2, ServerCrash, TrendingUp } from 'lucide-react';
import type { Alert, AlertStatus, Severity } from '../api/types';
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

/** Data classification reported by the source (summary.data_mode). Only "synthetic" is called synthetic;
 * anything imported is labelled as unverified — never as verified airline data. */
export function dataLabel(mode: string | undefined): { text: string; title: string } {
  if (!mode || mode === 'synthetic')
    return { text: ru.syntheticBadge, title: 'Все данные сгенерированы для демонстрации. Реальные данные авиакомпании не используются.' };
  if (mode === 'analyst_supplied') return { text: 'Данные аналитика · не проверены', title: 'Наблюдения загружены аналитиком из файла. Система их не проверяла.' };
  return { text: 'Внешние данные · не проверены', title: `Наблюдения загружены из внешнего файла (${mode}). Система их не проверяла; это не подтверждённые данные авиакомпании.` };
}

export function SyntheticBadge({ mode }: { mode?: string }) {
  const l = dataLabel(mode);
  return (
    <span className="badge synthetic" title={l.title}>
      <Database size={12} /> {l.text}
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
    <div className="skeleton-page" aria-busy="true" aria-live="polite">
      <span className="sr-only">Загрузка…</span>
      <div className="skeleton" style={{ height: 28, width: 260 }} />
      <div className="skeleton" style={{ height: 76 }} />
      <div className="grid-2-1">
        <div className="skeleton" style={{ height: 280 }} />
        <div className="skeleton" style={{ height: 280 }} />
      </div>
    </div>
  );
}

export function Spinner({ size = 14 }: { size?: number }) {
  return <Loader2 className="spin" size={size} aria-hidden="true" />;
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
            Режим сервера ({apiBaseUrl}). Синтетические данные НЕ подставляются автоматически. Запустите сервер или{' '}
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

/** Fixed chart colour per airline (CSS tokens, so both themes stay consistent). HY is always navy. */
export const AIRLINE_COLOR: Record<string, string> = {
  HY: 'var(--c-hy)',
  SU: 'var(--c-1)',
  C6: 'var(--c-2)',
  HH: 'var(--c-3)',
  TK: 'var(--c-4)',
  FZ: 'var(--c-5)',
  KC: 'var(--c-6)',
};
export const airlineColor = (code: string) => AIRLINE_COLOR[code] ?? 'var(--c-4)';

/**
 * Priority score as an arc gauge (0–100). The arc length is the score itself; the colour is the
 * severity returned by the source, not re-derived here.
 */
export function ScoreDial({ score, severity, size = 44 }: { score: number | null; severity: Severity | 'normal'; size?: number }) {
  if (severity === 'opportunity') {
    // Opportunities are flagged by rule (competitor capacity cut), not ranked: their numeric score is
    // not a calibrated priority, so it is not drawn as a gauge. It stays in the score breakdown.
    return (
      <span className="dial dial-opportunity dial-opp-mark" style={{ width: size, height: size }} role="img" aria-label="Возможность для HY — приоритет не рассчитывается" title="Возможность для HY: выявлена по правилу, приоритет не рассчитывается">
        <TrendingUp size={Math.round(size * 0.46)} strokeWidth={2.2} aria-hidden />
      </span>
    );
  }
  const stroke = size >= 64 ? 5 : 3.5;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const sweep = 0.75; // 270° arc
  const v = score == null ? 0 : Math.max(0, Math.min(100, score)) / 100;
  const sev = severity === 'normal' ? 'low' : severity;
  return (
    <span className={`dial dial-${sev}`} style={{ width: size, height: size }} role="img" aria-label={score == null ? 'Нет сигнала' : `Индикатор приоритета ${score} из 100`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: 'rotate(135deg)' }}>
        <circle className="track" cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} strokeDasharray={`${c * sweep} ${c}`} strokeLinecap="round" />
        {score != null && score > 0 && (
          <circle className={`arc-${sev}`} cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} strokeDasharray={`${c * sweep * v} ${c}`} strokeLinecap="round" />
        )}
      </svg>
      <span className="dial-value" style={{ fontSize: size >= 64 ? size * 0.34 : size * 0.36 }}>{score ?? '—'}</span>
    </span>
  );
}

/** Signed change with the direction coloured by its meaning for HY (not by sign). */
export function Delta({ value, unit = '%', badWhen }: { value: number | null | undefined; unit?: string; badWhen: 'up' | 'down' | 'none' }) {
  if (value == null) return null;
  const dir = value > 0 ? 'up' : value < 0 ? 'down' : 'flat';
  const cls = badWhen === 'none' || dir === 'flat' ? 'neutral' : dir === badWhen ? `${dir}-bad` : `${dir}-good`;
  const n = Math.abs(value).toLocaleString('ru-RU', { maximumFractionDigits: 1 });
  return <span className={`delta ${cls}`}>{`${value > 0 ? '+' : value < 0 ? '−' : ''}${n}${unit === 'pp' ? ' п.п.' : unit}`}</span>;
}

/** Compact before → after facts for one signal, from its metrics only. */
export function SignalFacts({ a }: { a: Alert }) {
  const m = a.metrics;
  const shareDelta =
    m.hy_capacity_share_before_pct != null && m.hy_capacity_share_after_pct != null
      ? Math.round((m.hy_capacity_share_after_pct - m.hy_capacity_share_before_pct) * 10) / 10
      : null;
  return (
    <div className="facts">
      {m.flights_after != null && (
        <span className="fact" title="Рейсов в неделю: среднее за 4 недели → последняя неделя">
          <b>{fmt.num(m.flights_before, 1)} → {fmt.num(m.flights_after, 1)}</b> рейс./нед.
          {m.flights_before === 0 ? <span className="delta neutral">новый</span> : <Delta value={m.flights_change_pct} badWhen={a.type === 'capacity_cut' ? 'none' : 'up'} />}
        </span>
      )}
      {m.fare_after_usd != null && (
        <span className="fact" title={ru.labels.minFareHint}>
          тариф <b>{m.fare_before_usd != null ? `${fmt.usd(m.fare_before_usd)} → ` : ''}{fmt.usd(m.fare_after_usd)}</b>
          <Delta value={m.fare_change_pct} badWhen="down" />
        </span>
      )}
      {shareDelta != null && (
        <span className="fact" title={ru.labels.capacityShareHint}>
          доля HY в креслах <b>{fmt.pct(m.hy_capacity_share_after_pct)}</b>
          <Delta value={shareDelta} unit="pp" badWhen="down" />
        </span>
      )}
    </div>
  );
}

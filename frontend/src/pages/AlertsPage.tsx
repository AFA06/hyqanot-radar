import { useEffect, useState } from 'react';
import type { Alert, AlertStatus, Severity } from '../api/types';
import { ru } from '../i18n/ru';
import { useApp, useLoad } from '../state/app';
import { Empty, Loadable, ScoreDial, StatusBadge, fmt } from '../ui/common';
import { AlertPage } from './AlertPage';

type View = 'new' | 'decided' | 'all';
const VIEW_KEY = 'hyqanot-radar:queue-view';

/** Investigation queue (left) with the selected signal's full workspace (right). */
export function SignalsWorkspace({ selectedId }: { selectedId: number | null }) {
  const { navigate } = useApp();
  const [view, setView] = useState<View>(() => (sessionStorage.getItem(VIEW_KEY) as View) || 'all');
  const [severity, setSeverity] = useState<Severity | ''>('');
  const [route, setRoute] = useState('');
  const data = useLoad(async (c) => {
    const [alerts, routes] = await Promise.all([c.getAlerts(), c.getRoutes()]);
    return { alerts, city: Object.fromEntries(routes.map((r) => [r.route_id, r.city_name])) as Record<string, string> };
  });
  useEffect(() => {
    sessionStorage.setItem(VIEW_KEY, view);
  }, [view]);

  // Without an explicit selection, open the highest-priority signal awaiting a decision.
  const loaded = data.data?.alerts ?? [];
  const fallbackId = selectedId ?? [...loaded].sort((a, b) => Number(b.status === 'new') - Number(a.status === 'new') || b.threat_score - a.threat_score)[0]?.id ?? null;

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Сигналы и решения</h1>
          <p>Очередь разбора: выберите сигнал, проверьте факты и расчёт приоритета, сформируйте бриф и примите решение.</p>
        </div>
      </div>
      <Loadable state={data}>
        {({ alerts, city }) => {
          const routes = [...new Set(alerts.map((a) => a.route_id))].sort();
          const counts: Record<View, number> = {
            new: alerts.filter((a) => a.status === 'new').length,
            decided: alerts.filter((a) => a.status !== 'new').length,
            all: alerts.length,
          };
          const list = alerts
            .filter((a) => (view === 'all' ? true : view === 'new' ? a.status === 'new' : a.status !== 'new'))
            .filter((a) => (!severity || a.severity === severity) && (!route || a.route_id === route))
            .sort((a, b) => b.threat_score - a.threat_score);
          return (
            <div className="workspace">
              <section className="card queue" aria-label="Очередь сигналов">
                <div className="queue-head">
                  <div className="seg" role="group" aria-label="Статус">
                    {(
                      [
                        ['all', 'Все'],
                        ['new', 'Ожидают'],
                        ['decided', 'Решённые'],
                      ] as [View, string][]
                    ).map(([v, l]) => (
                      <button key={v} aria-pressed={view === v} onClick={() => setView(v)}>
                        {l} <span className="n">{counts[v]}</span>
                      </button>
                    ))}
                  </div>
                  <div className="filters">
                    <select value={route} onChange={(e) => setRoute(e.target.value)} aria-label="Маршрут">
                      <option value="">Все маршруты</option>
                      {routes.map((r) => (
                        <option key={r}>{r}</option>
                      ))}
                    </select>
                    <select value={severity} onChange={(e) => setSeverity(e.target.value as Severity | '')} aria-label="Приоритет">
                      <option value="">Любой приоритет</option>
                      {(['high', 'medium', 'low', 'opportunity'] as Severity[]).map((s) => (
                        <option key={s} value={s}>
                          {ru.severity[s]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="queue-list">
                  {list.length === 0 ? (
                    <Empty>Нет сигналов по выбранным фильтрам.</Empty>
                  ) : (
                    list.map((a) => <QueueItem key={a.id} a={a} city={city[a.route_id]} current={a.id === fallbackId} onOpen={() => navigate(`/alert/${a.id}`)} />)
                  )}
                </div>
              </section>
              <div style={{ minWidth: 0 }}>
                {fallbackId != null ? <AlertPage alertId={fallbackId} /> : <Empty>Сигналов пока нет.</Empty>}
              </div>
            </div>
          );
        }}
      </Loadable>
    </div>
  );
}

function QueueItem({ a, city, current, onOpen }: { a: Alert; city?: string; current: boolean; onOpen(): void }) {
  return (
    <button className="queue-item" aria-current={current} onClick={onOpen}>
      <ScoreDial score={a.threat_score} severity={a.severity} size={38} />
      <div style={{ minWidth: 0 }}>
        <div className="q-top">
          <span className="iata">{a.route_id}</span>
          <span className="city">{city}</span>
        </div>
        <div className="q-sub">
          {a.airline_code} · {ru.alertType[a.type].toLowerCase()}
          {a.status !== 'new' && a.decided_at ? ` · ${fmt.date(a.decided_at)}` : ''}
        </div>
        <div className="q-status">
          <StatusBadge s={a.status as AlertStatus} />
        </div>
      </div>
    </button>
  );
}

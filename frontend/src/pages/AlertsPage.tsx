import { useState } from 'react';
import type { AlertStatus, Severity } from '../api/types';
import { ru } from '../i18n/ru';
import { useApp, useLoad } from '../state/app';
import { Card, Empty, Loadable, Note, SeverityBadge, StatusBadge, fmt } from '../ui/common';

export function AlertsPage() {
  const { navigate, client, bump } = useApp();
  const [status, setStatus] = useState<AlertStatus | ''>('');
  const [severity, setSeverity] = useState<Severity | ''>('');
  const [route, setRoute] = useState('');
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const data = useLoad((c) => c.getAlerts());

  async function quick(id: number, decision: 'accepted' | 'ignored') {
    setBusy(id);
    setError(null);
    try {
      await client.postDecision(id, { decision, note: '', user: 'analyst' });
      bump();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Сигналы и решения</h1>
          <p className="muted">Журнал сигналов и решений сотрудников. Решение — это передача в проработку, не автоматическое действие.</p>
        </div>
      </div>
      <Loadable state={data}>
        {(alerts) => {
          const routes = [...new Set(alerts.map((a) => a.route_id))].sort();
          const list = alerts.filter(
            (a) => (!status || a.status === status) && (!severity || a.severity === severity) && (!route || a.route_id === route),
          );
          return (
            <Card
              title={`Сигналов: ${list.length} из ${alerts.length}`}
              actions={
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
                  <select value={status} onChange={(e) => setStatus(e.target.value as AlertStatus | '')} aria-label="Статус">
                    <option value="">Любой статус</option>
                    {(['new', 'accepted', 'ignored'] as AlertStatus[]).map((s) => (
                      <option key={s} value={s}>
                        {ru.status[s]}
                      </option>
                    ))}
                  </select>
                </div>
              }
            >
              {error && <Note tone="warn">{error}</Note>}
              {list.length === 0 ? (
                <Empty>Нет сигналов по выбранным фильтрам.</Empty>
              ) : (
                <table className="table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Маршрут · перевозчик</th>
                      <th>Тип</th>
                      <th className="num" title={ru.labels.threatScoreHint}>Индикатор</th>
                      <th>Приоритет</th>
                      <th>Статус</th>
                      <th>Решение</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((a) => (
                      <tr key={a.id}>
                        <td>{a.id}</td>
                        <td>
                          <a href={`#/alert/${a.id}`}>
                            <strong>{a.route_id}</strong> · {a.airline_code}
                          </a>
                        </td>
                        <td>{ru.alertType[a.type]}</td>
                        <td className="num">
                          <span className={`score score-${a.severity}`}>{a.threat_score}</span>
                        </td>
                        <td>
                          <SeverityBadge s={a.severity} />
                        </td>
                        <td>
                          <StatusBadge s={a.status} />
                        </td>
                        <td className="small muted">
                          {a.status === 'new' ? '—' : `${a.decided_by ?? ''} · ${fmt.dateTime(a.decided_at)}${a.note ? ` · «${a.note}»` : ''}`}
                        </td>
                        <td className="row nowrap">
                          <button className="btn btn-sm" onClick={() => navigate(`/alert/${a.id}`)}>
                            Открыть
                          </button>
                          {a.status === 'new' && (
                            <>
                              <button className="btn btn-sm btn-success" disabled={busy === a.id} onClick={() => quick(a.id, 'accepted')}>
                                Принять
                              </button>
                              <button className="btn btn-sm btn-danger-ghost" disabled={busy === a.id} onClick={() => quick(a.id, 'ignored')}>
                                Отклонить
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
          );
        }}
      </Loadable>
    </div>
  );
}

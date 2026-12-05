import { ArrowRight } from 'lucide-react';
import { ru } from '../i18n/ru';
import { useApp, useLoad } from '../state/app';
import { Card, Empty, Kpi, Loadable, Note, ScenarioProvenance, SeverityBadge, StatusBadge, fmt } from '../ui/common';

export function Overview() {
  const { navigate } = useApp();
  const data = useLoad(async (c) => {
    const [summary, routes, alerts, events] = await Promise.all([
      c.getSummary(),
      c.getRoutes(),
      c.getAlerts(),
      c.getEvents({ limit: 8 }),
    ]);
    return { summary, routes, alerts, events };
  });

  return (
    <Loadable state={data}>
      {({ summary, routes, alerts, events }) => {
        const open = alerts.filter((a) => a.status === 'new');
        return (
          <div className="stack">
            <div className="page-head">
              <div>
                <h1>Обзор рынка</h1>
                <p className="muted">Что изменилось у конкурентов и что аналитику проверить в первую очередь.</p>
              </div>
            </div>

            <ScenarioProvenance />

            <div className="kpis">
              <Kpi label="Маршрутов под мониторингом" value={summary.routes_monitored} />
              <Kpi label="Конкурентов отслеживается" value={summary.competitors_tracked} />
              <Kpi label="Открытые: высокий" value={summary.open_alerts.high ?? 0} tone="high" />
              <Kpi label="Открытые: средний" value={summary.open_alerts.medium ?? 0} tone="medium" />
              <Kpi label="Открытые: возможность" value={summary.open_alerts.opportunity ?? 0} tone="opportunity" />
              {(summary.open_alerts.low ?? 0) > 0 && <Kpi label="Открытые: низкий" value={summary.open_alerts.low ?? 0} />}
            </div>

            <div className="grid-2-1">
              <Card title="Требует решения" actions={<a href="#/alerts">Все сигналы <ArrowRight size={12} /></a>}>
                {open.length === 0 ? (
                  <Empty>Открытых сигналов нет. Все решения приняты.</Empty>
                ) : (
                  <ul className="alert-list">
                    {open.map((a) => (
                      <li key={a.id}>
                        <button className="alert-row" onClick={() => navigate(`/alert/${a.id}`)}>
                          <div className="alert-score">
                            <span className={`score score-${a.severity}`}>{a.threat_score}</span>
                          </div>
                          <div className="alert-main">
                            <div className="alert-title">
                              <strong>{a.route_id}</strong> · {a.airline_code} · {ru.alertType[a.type]} <SeverityBadge s={a.severity} />
                            </div>
                            <div className="alert-text">{a.explanation}</div>
                          </div>
                          <ArrowRight size={16} className="muted" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              <Card title="Лента событий рынка">
                {events.length === 0 ? (
                  <Empty>Событий нет.</Empty>
                ) : (
                  <ul className="event-list">
                    {events.map((e) => (
                      <li key={e.id}>
                        <div className="event-meta">
                          {fmt.date(e.date)} · {ru.eventType[e.type]} · {e.route_id ? <a href={`#/route/${e.route_id}`}>{e.route_id}</a> : 'общее'} · {e.airline_code}
                        </div>
                        <div className="event-title">{e.title}</div>
                        <div className="event-src">Источник: {e.source_name}</div>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>

            <Card title="Маршруты — по индикатору приоритета">
              <table className="table">
                <thead>
                  <tr>
                    <th>Маршрут</th>
                    <th className="num">HY рейсов/нед.</th>
                    <th className="num">Конкуренты рейсов/нед.</th>
                    <th className="num" title={ru.labels.capacityShareHint}>Доля HY в креслах*</th>
                    <th className="num" title={ru.labels.minFareHint}>HY мин. тариф**</th>
                    <th className="num" title={ru.labels.minFareHint}>Мин. тариф конкурентов**</th>
                    <th className="num" title={ru.labels.threatScoreHint}>Индикатор</th>
                    <th>Статус</th>
                  </tr>
                </thead>
                <tbody>
                  {routes.map((r) => (
                    <tr key={r.route_id} className={`clickable row-${r.status}`} onClick={() => navigate(`/route/${r.route_id}`)}>
                      <td>
                        <strong>{r.route_id}</strong> <span className="muted">{r.city_name}</span>
                      </td>
                      <td className="num">{fmt.num(r.hy_flights_per_week)}</td>
                      <td className="num">{fmt.num(r.competitor_flights_per_week)}</td>
                      <td className="num">{fmt.pct(r.hy_capacity_share_pct)}</td>
                      <td className="num">{fmt.usd(r.hy_min_fare_usd)}</td>
                      <td className="num">{fmt.usd(r.lowest_competitor_fare_usd)}</td>
                      <td className="num">{r.max_threat_score ?? '—'}</td>
                      <td>
                        <SeverityBadge s={r.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Note>
                * Доля HY в запланированных креслах среди отслеживаемых перевозчиков (расписание × принятая вместимость ВС) — не доля
                пассажиров. ** Минимальные объявленные тарифы в одну сторону; условия (багаж, возврат) не сопоставлены. Индикатор
                приоритета — настраиваемая формула очередности проверки, не вероятность.
              </Note>
            </Card>

            {alerts.some((a) => a.status !== 'new') && (
              <Card title="Принятые решения">
                <table className="table">
                  <tbody>
                    {alerts
                      .filter((a) => a.status !== 'new')
                      .map((a) => (
                        <tr key={a.id} className="clickable" onClick={() => navigate(`/alert/${a.id}`)}>
                          <td>
                            #{a.id} {a.route_id} · {a.airline_code}
                          </td>
                          <td>
                            <StatusBadge s={a.status} />
                          </td>
                          <td className="muted">{a.note ?? ''}</td>
                          <td className="muted">{fmt.dateTime(a.decided_at)}</td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </Card>
            )}
          </div>
        );
      }}
    </Loadable>
  );
}

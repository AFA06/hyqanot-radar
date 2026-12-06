import { ArrowRight, ChevronRight } from 'lucide-react';
import { ru } from '../i18n/ru';
import { useApp, useLoad } from '../state/app';
import { Card, Empty, Loadable, ScenarioProvenance, ScoreDial, SeverityBadge, SignalFacts, fmt } from '../ui/common';
import { Legend, TrendChart } from '../ui/charts';

export function Overview() {
  const { navigate } = useApp();
  const data = useLoad(async (c) => {
    const [summary, routes, alerts, events] = await Promise.all([c.getSummary(), c.getRoutes(), c.getAlerts(), c.getEvents({ limit: 8 })]);
    const ranked = alerts.filter((a) => a.severity !== 'opportunity'); // opportunities are not ranked by score
    const top = [...ranked].filter((a) => a.status === 'new').sort((a, b) => b.threat_score - a.threat_score)[0] ?? [...ranked].sort((a, b) => b.threat_score - a.threat_score)[0];
    const topRoute = top ? await c.getRoute(top.route_id) : null;
    return { summary, routes, alerts, events, top, topRoute };
  });

  return (
    <Loadable state={data}>
      {({ summary, routes, alerts, events, top, topRoute }) => {
        const open = alerts.filter((a) => a.status === 'new').sort((a, b) => b.threat_score - a.threat_score);
        const decided = alerts.filter((a) => a.status !== 'new');
        const city = Object.fromEntries(routes.map((r) => [r.route_id, r.city_name]));
        const names: Record<string, string> = Object.fromEntries((topRoute?.airlines ?? []).map((a) => [a.code, a.name]));
        const cheaper = routes.filter((r) => r.hy_min_fare_usd != null && r.lowest_competitor_fare_usd != null && r.lowest_competitor_fare_usd < r.hy_min_fare_usd).length;
        const latestWeek = topRoute?.history.length ? topRoute.history[topRoute.history.length - 1].week_start : null;
        const oa = summary.open_alerts;
        const linked = (e: { route_id: string | null; airline_code: string }) => open.some((a) => a.route_id === e.route_id && a.airline_code === e.airline_code);

        return (
          <div className="stack">
            <div className="page-head">
              <div>
                <h1>Обзор рынка</h1>
                <p>Что изменилось у конкурентов на маршрутах HY из Ташкента и что проверить в первую очередь.</p>
              </div>
              {open.length > 0 && (
                <button className="btn btn-primary" onClick={() => navigate(`/alert/${open[0].id}`)}>
                  Разобрать сигналы <ArrowRight size={14} />
                </button>
              )}
            </div>

            <ScenarioProvenance />

            <div className="kpis">
              <div className="kpi">
                <div className="kpi-label">Маршрутов под мониторингом</div>
                <div className="kpi-value">{summary.routes_monitored}</div>
                <div className="kpi-hint">рейсы из Ташкента</div>
              </div>
              <div className="kpi">
                <div className="kpi-label">Конкурентов отслеживается</div>
                <div className="kpi-value">{summary.competitors_tracked}</div>
                <div className="kpi-hint">перевозчиков на маршрутах</div>
              </div>
              <div className="kpi">
                <div className="kpi-label">Ожидают решения</div>
                <div className="kpi-value">{open.length}</div>
                <div className="sev-split">
                  <span className="h"><i />{oa.high ?? 0} высокий</span>
                  <span className="m"><i />{oa.medium ?? 0} средний</span>
                  <span className="o"><i />{oa.opportunity ?? 0} возм.</span>
                </div>
              </div>
              <div className={`kpi ${top ? `kpi-${top.severity === 'low' ? '' : top.severity}` : ''}`}>
                <div className="kpi-label">Высший среди открытых</div>
                <div className="kpi-value">
                  {top ? top.threat_score : '—'}
                  {top && <small>/100 · {top.route_id}</small>}
                </div>
                <div className="kpi-hint">{top ? `${top.airline_code} · ${ru.alertType[top.type].toLowerCase()}` : 'сигналов нет'}</div>
              </div>
              <div className="kpi" title={ru.labels.minFareHint}>
                <div className="kpi-label">Конкурент дешевле HY</div>
                <div className="kpi-value">
                  {cheaper}
                  <small>из {routes.length} маршрутов</small>
                </div>
                <div className="kpi-hint">по мин. объявленному тарифу</div>
              </div>
            </div>

            <div className="grid-2-1">
              <div className="stack-sm">
              <Card
                className="flush"
                title="Требуют решения"
                actions={
                  <a href="#/alerts" className="row" style={{ gap: 4 }}>
                    Очередь сигналов <ChevronRight size={13} />
                  </a>
                }
              >
                {open.length === 0 ? (
                  <Empty>Открытых сигналов нет — по всем решения приняты.</Empty>
                ) : (
                  <ul className="alert-list">
                    {open.map((a) => (
                      <li key={a.id}>
                        <button className="signal" onClick={() => navigate(`/alert/${a.id}`)}>
                          <ScoreDial score={a.threat_score} severity={a.severity} size={46} />
                          <div style={{ minWidth: 0 }}>
                            <div className="signal-top">
                              <span className="iata iata-lg">{a.route_id}</span>
                              <span className="city">{city[a.route_id]}</span>
                              <span className="who">· {names[a.airline_code] ?? a.airline_code}</span>
                              <span className="type">{ru.alertType[a.type]}</span>
                            </div>
                            <SignalFacts a={a} />
                          </div>
                          <div className="signal-side">
                            <SeverityBadge s={a.severity} />
                            <ChevronRight size={16} />
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {decided.length > 0 && (
                  <div className="foot-note">
                    Решения приняты: {decided.map((a, i) => (
                      <span key={a.id}>
                        {i > 0 && ', '}
                        <a href={`#/alert/${a.id}`}>{a.route_id} {a.airline_code}</a> — {ru.status[a.status].toLowerCase()}
                      </span>
                    ))}
                  </div>
                )}
              </Card>
              <Card className="flush" title="Маршруты по приоритету" actions={<span className="muted">рейсов в неделю, последняя неделя</span>}>
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Маршрут</th>
                        <th className="num" title="Рейсов в неделю">HY</th>
                        <th className="num" title="Рейсов в неделю, все отслеживаемые конкуренты">Конкуренты</th>
                        <th className="num" title={ru.labels.capacityShareHint}>Доля HY в креслах*</th>
                        <th className="num" title={ru.labels.minFareHint}>Тариф HY**</th>
                        <th className="num" title={ru.labels.minFareHint}>Конкуренты, мин.**</th>
                        <th className="num" title={ru.labels.threatScoreHint}>Приоритет</th>
                      </tr>
                    </thead>
                    <tbody>
                      {routes.map((r) => {
                        const diff = r.hy_min_fare_usd != null && r.lowest_competitor_fare_usd != null ? r.lowest_competitor_fare_usd - r.hy_min_fare_usd : null;
                        return (
                          <tr
                            key={r.route_id}
                            className="clickable"
                            tabIndex={0}
                            onClick={() => navigate(`/route/${r.route_id}`)}
                            onKeyDown={(e) => e.key === 'Enter' && navigate(`/route/${r.route_id}`)}
                          >
                            <td>
                              <span className="route-cell">
                                <span className="iata">{r.route_id}</span>
                                <span className="city">{r.city_name}</span>
                              </span>
                            </td>
                            <td className="num">{fmt.num(r.hy_flights_per_week)}</td>
                            <td className="num">{fmt.num(r.competitor_flights_per_week)}</td>
                            <td className="num">
                              <span className="sharebar">
                                {fmt.pct(r.hy_capacity_share_pct)}
                                <span className="sharebar-track">
                                  <span className="sharebar-fill" style={{ display: 'block', width: `${Math.min(100, r.hy_capacity_share_pct ?? 0)}%` }} />
                                </span>
                              </span>
                            </td>
                            <td className="num">{fmt.usd(r.hy_min_fare_usd)}</td>
                            <td className="num">
                              {fmt.usd(r.lowest_competitor_fare_usd)}
                              {diff != null && diff < 0 && <span className="muted small"> ({`−$${Math.abs(diff).toLocaleString('ru-RU', { maximumFractionDigits: 1 })}`})</span>}
                            </td>
                            <td className="num">{r.status === 'opportunity' ? <span className="score score-opportunity" title="Приоритет для возможностей не рассчитывается">возм.</span> : r.max_threat_score == null ? <span className="muted" title={ru.severity.normal}>—</span> : <span className={`score score-${r.status}`} title={ru.severity[r.status]}>{r.max_threat_score}</span>}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="foot-note">
                  * Доля HY в запланированных креслах среди отслеживаемых перевозчиков (расписание × принятая вместимость ВС) — не доля пассажиров.
                  ** Минимальные объявленные тарифы в одну сторону; багаж и возврат не сопоставлены. Приоритет — настраиваемая формула очерёдности проверки, не вероятность.
                </div>
              </Card>
              </div>

              <div className="stack-sm">
                {topRoute && top && (
                  <Card
                    title={
                      <>
                        Динамика рынка · <span className="iata">{top.route_id}</span>
                      </>
                    }
                    actions={<a href={`#/route/${top.route_id}`}>Маршрут</a>}
                  >
                    <TrendChart history={topRoute.history} field="flights_per_week" airlines={topRoute.airlines.map((a) => a.code)} names={names} height={170} emphasize={top.airline_code} />
                    <div style={{ marginTop: 8 }}>
                      <Legend airlines={topRoute.airlines.map((a) => a.code)} names={names} />
                    </div>
                    <div className="muted small" style={{ marginTop: 8 }}>
                      Рейсов в неделю за 12 недель. Затенена последняя неделя{latestWeek ? ` (с ${fmt.date(latestWeek)})` : ''} — её детектор сравнивает со средним за 4 предыдущие.
                    </div>
                  </Card>
                )}
                <Card title="События рынка">
                  {events.length === 0 ? (
                    <Empty>Событий нет.</Empty>
                  ) : (
                    <ul className="timeline">
                      {events.slice(0, 5).map((e) => (
                        <li key={e.id} className={linked(e) ? 'linked' : ''}>
                          <div className="tl-meta">
                            <span>{fmt.date(e.date)}</span>
                            <span>{ru.eventType[e.type]}</span>
                            {e.route_id ? <a href={`#/route/${e.route_id}`}>{e.route_id}</a> : <span>общее</span>}
                            <span>{e.airline_code}</span>
                          </div>
                          <div className="tl-title">{e.title}</div>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="muted small">Источник событий: {[...new Set(events.map((e) => e.source_name))].join(', ') || '—'}. Синим отмечены события, связанные с открытым сигналом.</div>
                </Card>
              </div>
            </div>


          </div>
        );
      }}
    </Loadable>
  );
}

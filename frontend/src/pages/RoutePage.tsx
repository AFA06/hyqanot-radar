import { Plane } from 'lucide-react';
import { BackLink } from '../ui/backLink';
import { useState } from 'react';
import { ru } from '../i18n/ru';
import { useApp, useLoad } from '../state/app';
import { Card, Empty, Loadable, ScenarioProvenance, ScoreDial, SeverityBadge, SignalFacts, StatusBadge, airlineColor, fmt } from '../ui/common';
import { Legend, TrendChart, type Field } from '../ui/charts';

const METRICS: { field: Field; label: string; note: string }[] = [
  { field: 'flights_per_week', label: 'Рейсы', note: 'Рейсов в неделю по расписанию.' },
  { field: 'seats_per_week', label: 'Кресла', note: 'Кресел в неделю = рейсы × принятая вместимость типа ВС (допущение, не конфигурация авиакомпании).' },
  { field: 'min_fare_usd', label: 'Тариф', note: 'Минимальный объявленный тариф в одну сторону, USD. Условия (багаж, возврат) не сопоставлены — это не эквивалентные предложения.' },
];

export function RoutePage({ routeId }: { routeId: string }) {
  const { navigate } = useApp();
  const [metric, setMetric] = useState<Field>('flights_per_week');
  const data = useLoad(async (c) => {
    const [r, routes] = await Promise.all([c.getRoute(routeId), c.getRoutes()]);
    return { r, summary: routes.find((x) => x.route_id === routeId) ?? null };
  }, routeId);
  return (
    <Loadable state={data}>
      {({ r, summary }) => {
        const codes = r.airlines.map((a) => a.code);
        const names = Object.fromEntries(r.airlines.map((a) => [a.code, a.name]));
        const latestWeek = r.history.length ? r.history[r.history.length - 1].week_start : null;
        const latestSeats = (code: string) => r.history.find((h) => h.week_start === latestWeek && h.airline_code === code)?.seats_per_week;
        const seatsKnown = r.airlines.every((a) => latestSeats(a.code) !== undefined);
        const totalSeats = seatsKnown ? r.airlines.reduce((s, a) => s + (latestSeats(a.code) ?? 0), 0) : null;
        const hasSeatHistory = r.history.some((h) => h.seats_per_week != null);
        const metrics = METRICS.filter((m) => m.field !== 'seats_per_week' || hasSeatHistory);
        const city = r.city_name ?? summary?.city_name;
        const top = [...r.alerts].sort((a, b) => b.threat_score - a.threat_score)[0];
        return (
          <div className="stack">
            <BackLink fallbackHref="#/" fallbackLabel="Назад к маршрутам" />
            <div className="page-head">
              <div className="route-hero">
                <ScoreDial score={summary?.max_threat_score ?? null} severity={summary?.status ?? 'normal'} size={60} />
                <div>
                  <div className="route-code">
                    {r.route_id.split('-')[0]} <Plane size={18} /> {r.route_id.split('-')[1]}
                  </div>
                  <div className="route-city" style={{ marginTop: 4 }}>
                    Ташкент — {city ?? '—'} · {r.airlines.length} перевозчиков · {latestWeek ? `последняя неделя с ${fmt.date(latestWeek)}` : 'нет данных'}
                  </div>
                </div>
              </div>
              {top && (
                <button className="btn btn-primary" onClick={() => navigate(`/alert/${top.id}`)}>
                  Открыть сигнал #{top.id}
                </button>
              )}
            </div>

            <ScenarioProvenance routeId={r.route_id} />

            {r.alerts.length > 0 && (
              <Card className="flush" title="Активные сигналы">
                <ul className="alert-list">
                  {r.alerts.map((a) => (
                    <li key={a.id}>
                      <button className="signal" onClick={() => navigate(`/alert/${a.id}`)}>
                        <ScoreDial score={a.threat_score} severity={a.severity} size={42} />
                        <div style={{ minWidth: 0 }}>
                          <div className="signal-top">
                            <span className="who">{names[a.airline_code] ?? a.airline_code}</span>
                            <span className="type">{ru.alertType[a.type]}</span>
                          </div>
                          <SignalFacts a={a} />
                        </div>
                        <div className="signal-side">
                          <SeverityBadge s={a.severity} />
                          <StatusBadge s={a.status} />
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              </Card>
            )}

            <Card className="flush" title="Перевозчики на маршруте" actions={<span className="muted">последняя неделя данных</span>}>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Авиакомпания</th>
                      <th>Тип ВС</th>
                      <th className="num">Рейсов/нед.</th>
                      <th className="num">Кресел/нед.*</th>
                      <th className="num" title={ru.labels.capacityShareHint}>Доля в запланированных креслах*</th>
                      <th className="num" title={ru.labels.minFareHint}>Мин. объявленный тариф**</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.airlines.map((a) => {
                      const seats = latestSeats(a.code);
                      const share = totalSeats && seats != null ? Math.round((seats / totalSeats) * 1000) / 10 : null;
                      return (
                        <tr key={a.code} className={a.code === 'HY' ? 'row-own' : ''}>
                          <td>
                            <span className="row" style={{ gap: 8 }}>
                              <i style={{ width: 8, height: 8, borderRadius: 2, background: airlineColor(a.code), display: 'inline-block' }} />
                              <b>{a.name}</b> <span className="muted small">{a.code}</span>
                            </span>
                          </td>
                          <td className="muted">{a.aircraft_type ?? '—'}</td>
                          <td className="num">{fmt.num(a.flights_per_week)}</td>
                          <td className="num">{seats === undefined ? 'н/д' : fmt.num(seats)}</td>
                          <td className="num">
                            <span className="sharebar">
                              {share == null ? '—' : fmt.pct(share)}
                              <span className="sharebar-track">
                                <span className="sharebar-fill" style={{ display: 'block', width: `${share ?? 0}%`, background: airlineColor(a.code) }} />
                              </span>
                            </span>
                          </td>
                          <td className="num">{fmt.usd(a.min_fare_usd)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="foot-note">
                * Кресла = рейсы × принятая вместимость типа ВС (синтетическое допущение). Доля — только среди перевозчиков в таблице, не доля
                пассажиров. ** Минимальный объявленный тариф в одну сторону; багаж, возврат и обмен не сопоставлены.
              </div>
            </Card>

            <div className="grid-2-1">
              <Card
                title="Динамика за 12 недель"
                actions={
                  <div className="seg" role="group" aria-label="Показатель">
                    {metrics.map((m) => (
                      <button key={m.field} aria-pressed={metric === m.field} onClick={() => setMetric(m.field)}>
                        {m.label}
                      </button>
                    ))}
                  </div>
                }
              >
                {r.history.length ? (
                  <>
                    <TrendChart history={r.history} field={metric} airlines={codes} names={names} height={250} emphasize={top?.airline_code} />
                    <div style={{ marginTop: 10 }}>
                      <Legend airlines={codes} names={names} />
                    </div>
                    <div className="muted small" style={{ marginTop: 8 }}>
                      {METRICS.find((m) => m.field === metric)?.note} Затенена последняя неделя — её детектор сравнивает со средним за 4 предыдущие.
                    </div>
                  </>
                ) : (
                  <Empty>Нет истории.</Empty>
                )}
              </Card>

              <Card title="События рынка">
                {r.events.length === 0 ? (
                  <Empty>Событий по маршруту нет.</Empty>
                ) : (
                  <ul className="timeline">
                    {r.events.map((e) => (
                      <li key={e.id} className={r.alerts.some((a) => a.airline_code === e.airline_code) ? 'linked' : ''}>
                        <div className="tl-meta">
                          <span>{fmt.date(e.date)}</span>
                          <span>{ru.eventType[e.type]}</span>
                          <span>{e.airline_code}</span>
                          <span>источник: {e.source_name}</span>
                        </div>
                        <div className="tl-title">{e.title}</div>
                        <div className="tl-text">{e.summary}</div>
                      </li>
                    ))}
                  </ul>
                )}
                <h3>Чего нет в данных</h3>
                <ul className="plain small muted">
                  <li>Продажи, загрузка и выручка HY и конкурентов.</li>
                  <li>Условия тарифов (багаж, возврат, обмен).</li>
                  <li>Фактическая конфигурация кресел — вместимость принята по типу ВС.</li>
                </ul>
              </Card>
            </div>
          </div>
        );
      }}
    </Loadable>
  );
}

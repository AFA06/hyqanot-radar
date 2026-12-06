import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { HistoryPoint } from '../api/types';
import { ru } from '../i18n/ru';
import { useApp, useLoad } from '../state/app';
import { Card, Empty, Loadable, Note, ScenarioProvenance, SeverityBadge, StatusBadge, fmt } from '../ui/common';

// Fixed colour per airline; HY is always navy. Red/green are reserved for analytical states.
const AIRLINE_COLOR: Record<string, string> = {
  HY: '#1e3a8a',
  SU: '#0891b2',
  C6: '#9333ea',
  HH: '#ca8a04',
  TK: '#64748b',
  FZ: '#0d9488',
  KC: '#a16207',
};

function pivot(history: HistoryPoint[], field: 'flights_per_week' | 'min_fare_usd') {
  const weeks = [...new Set(history.map((h) => h.week_start))].sort();
  return weeks.map((w) => {
    const row: Record<string, string | number | null> = { week: w.slice(5) };
    for (const h of history.filter((x) => x.week_start === w)) row[h.airline_code] = h[field];
    return row;
  });
}

function Chart({ data, airlines, unit }: { data: ReturnType<typeof pivot>; airlines: string[]; unit: string }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <LineChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
        <CartesianGrid stroke="var(--grid)" strokeDasharray="3 3" />
        <XAxis dataKey="week" tick={{ fontSize: 11, fill: 'var(--muted)' }} />
        <YAxis tick={{ fontSize: 11, fill: 'var(--muted)' }} width={44} domain={unit ? ['auto', 'auto'] : [0, 'auto']} />
        <Tooltip
          contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', fontSize: 12 }}
          formatter={(v) => (v == null ? 'нет данных' : `${v}${unit}`)}
          labelFormatter={(l) => `Неделя с ${l}`}
        />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        {airlines.map((a) => (
          <Line
            key={a}
            dataKey={a}
            stroke={AIRLINE_COLOR[a] ?? '#475569'}
            strokeWidth={a === 'HY' ? 2.5 : 1.75}
            dot={{ r: 2 }}
            connectNulls={false}
            isAnimationActive={false}
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}

export function RoutePage({ routeId }: { routeId: string }) {
  const { navigate } = useApp();
  const data = useLoad((c) => c.getRoute(routeId), routeId);
  return (
    <Loadable state={data}>
      {(r) => {
        const codes = r.airlines.map((a) => a.code);
        const latestWeek = r.history.length ? r.history[r.history.length - 1].week_start : null;
        const latestSeats = (code: string) => r.history.find((h) => h.week_start === latestWeek && h.airline_code === code)?.seats_per_week;
        const seatsKnown = r.airlines.every((a) => latestSeats(a.code) !== undefined);
        const totalSeats = seatsKnown ? r.airlines.reduce((s, a) => s + (latestSeats(a.code) ?? 0), 0) : null;
        return (
          <div className="stack">
            <div className="page-head">
              <div>
                <div className="crumbs">
                  <a href="#/">Обзор</a> / {r.route_id}
                </div>
                <h1>
                  {r.route_id} {r.city_name ? <span className="muted">· {r.city_name}</span> : null}
                </h1>
                <p className="muted">Сравнение с конкурентами по последней неделе данных{latestWeek ? ` (неделя с ${fmt.date(latestWeek)})` : ''}.</p>
              </div>
            </div>

            <ScenarioProvenance routeId={r.route_id} />

            {r.alerts.length > 0 && (
              <Card title="Сигналы по маршруту">
                <table className="table">
                  <tbody>
                    {r.alerts.map((a) => (
                      <tr key={a.id} className="clickable" onClick={() => navigate(`/alert/${a.id}`)}>
                        <td>
                          <strong>#{a.id}</strong> {a.airline_code} · {ru.alertType[a.type]}
                        </td>
                        <td className="num">
                          <span className={`score score-${a.severity}`}>{a.threat_score}</span>
                        </td>
                        <td>
                          <SeverityBadge s={a.severity} />
                        </td>
                        <td>
                          <StatusBadge s={a.status} />
                        </td>
                        <td className="muted">{a.explanation}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            )}

            <Card title="Перевозчики на маршруте">
              <table className="table">
                <thead>
                  <tr>
                    <th>Авиакомпания</th>
                    <th>Тип ВС</th>
                    <th className="num">Рейсов/нед.</th>
                    <th className="num">Кресел/нед. (допущение)</th>
                    <th className="num" title={ru.labels.capacityShareHint}>Доля в запланированных креслах</th>
                    <th className="num" title={ru.labels.minFareHint}>Мин. объявленный тариф</th>
                  </tr>
                </thead>
                <tbody>
                  {r.airlines.map((a) => {
                    const seats = latestSeats(a.code);
                    return (
                      <tr key={a.code} className={a.code === 'HY' ? 'row-own' : ''}>
                        <td>
                          <strong>{a.code}</strong> {a.name}
                        </td>
                        <td>{a.aircraft_type ?? '—'}</td>
                        <td className="num">{fmt.num(a.flights_per_week)}</td>
                        <td className="num">{seats === undefined ? 'н/д в контракте' : fmt.num(seats)}</td>
                        <td className="num">{totalSeats && seats != null ? fmt.pct(Math.round((seats / totalSeats) * 1000) / 10) : '—'}</td>
                        <td className="num">{fmt.usd(a.min_fare_usd)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <Note>
                Кресла = рейсы × принятая вместимость типа ВС (синтетическое допущение). Доля рассчитана только среди перевозчиков в этой таблице
                и не является долей пассажиров. Тарифы — минимальные объявленные в одну сторону; багаж, возврат и обмен не сопоставлены.
              </Note>
            </Card>

            <div className="grid-2">
              <Card title="Рейсов в неделю — 12 недель">
                {r.history.length ? <Chart data={pivot(r.history, 'flights_per_week')} airlines={codes} unit="" /> : <Empty>Нет истории.</Empty>}
              </Card>
              <Card title="Минимальный объявленный тариф, USD — 12 недель">
                {r.history.length ? <Chart data={pivot(r.history, 'min_fare_usd')} airlines={codes} unit=" $" /> : <Empty>Нет истории.</Empty>}
              </Card>
            </div>

            <Card title="События рынка по маршруту">
              {r.events.length === 0 ? (
                <Empty>Событий нет.</Empty>
              ) : (
                <ul className="event-list">
                  {r.events.map((e) => (
                    <li key={e.id}>
                      <div className="event-meta">
                        {fmt.date(e.date)} · {ru.eventType[e.type]} · {e.airline_code} · источник: {e.source_name}
                      </div>
                      <div className="event-title">{e.title}</div>
                      <div className="event-text">{e.summary}</div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        );
      }}
    </Loadable>
  );
}

import { ArrowLeft, Printer } from 'lucide-react';
import { ru } from '../i18n/ru';
import { alertSignature } from './AlertPage';
import { getBrief, useApp, useLoad } from '../state/app';
import { Loadable, fmt, dataLabel } from '../ui/common';

/** One-page printable commercial brief. Use the browser's "Save as PDF". */
export function ReportPage({ alertId }: { alertId: number }) {
  const { mode, mock } = useApp();
  const data = useLoad(
    async (c) => {
      const alerts = await c.getAlerts();
      const alert = alerts.find((a) => a.id === alertId);
      if (!alert) throw new Error(`Сигнал #${alertId} не найден.`);
      const [route, summary] = await Promise.all([c.getRoute(alert.route_id), c.getSummary()]);
      return { alert, route, summary };
    },
    String(alertId),
  );
  return (
    <div className="report-wrap">
      <Loadable state={data}>
        {({ alert: a, route, summary }) => {
          const stored = getBrief(mode, a.id);
          // Only print a brief generated for the CURRENT alert data.
          const brief = stored && stored.signature === alertSignature(a) ? stored : null;
          const scenario = (mock?.getOverrides() ?? []).filter((o) => o.route_id === a.route_id);
          const m = a.metrics;
          const events = route.events.filter((e) => e.airline_code === a.airline_code);
          return (
            <article className="report">
              <div className="report-tools no-print">
                <a className="btn btn-ghost" href={`#/alert/${a.id}`}>
                  <ArrowLeft size={14} /> Назад
                </a>
                <button className="btn btn-primary" onClick={() => window.print()}>
                  <Printer size={14} /> Печать / сохранить PDF
                </button>
              </div>
              <header>
                <div className="report-brand">HYQANOT RADAR · Коммерческий бриф</div>
                <h1>
                  {a.route_id} · {route.airlines.find((x) => x.code === a.airline_code)?.name ?? a.airline_code} · {ru.alertType[a.type]}
                </h1>
                <div className="report-meta">
                  Сигнал #{a.id} · {ru.severity[a.severity]} · индикатор приоритета {a.threat_score}/100 · данные на {fmt.dateTime(summary.last_updated)} ·{' '}
                  <strong>{dataLabel(summary.data_mode).text.toUpperCase()}</strong>
                  {scenario.length > 0 && (
                    <div>
                      <strong>Последняя неделя изменена вручную в сценарии аналитика:</strong>{' '}
                      {scenario.map((o) => `${o.airline_code} ${o.flights_per_week} рейс./нед.`).join('; ')}
                    </div>
                  )}
                </div>
              </header>
              <section>
                <h2>Что изменилось (факты)</h2>
                <p>{a.explanation}</p>
                <table>
                  <tbody>
                    <tr>
                      <td>Рейсов/нед., {a.airline_code}</td>
                      <td>
                        {fmt.num(m.flights_before, 1)} → {fmt.num(m.flights_after, 1)} ({m.flights_before === 0 ? 'новый перевозчик' : fmt.signedPct(m.flights_change_pct)})
                      </td>
                    </tr>
                    <tr>
                      <td>Мин. объявленный тариф</td>
                      <td>
                        {fmt.usd(m.fare_before_usd)} → {fmt.usd(m.fare_after_usd)} ({fmt.signedPct(m.fare_change_pct)}); условия не сопоставлены
                      </td>
                    </tr>
                    <tr>
                      <td>Доля HY в запланированных креслах</td>
                      <td>
                        {fmt.pct(m.hy_capacity_share_before_pct)} → {fmt.pct(m.hy_capacity_share_after_pct)} (не доля пассажиров)
                      </td>
                    </tr>
                  </tbody>
                </table>
              </section>
              <section>
                <h2>Рекомендация к проверке</h2>
                <p>{a.recommendation}</p>
              </section>
              {stored && !brief && (
                <section>
                  <h2>Коммерческий бриф</h2>
                  <p>Бриф устарел (данные сигнала изменились) — сформируйте его заново на странице сигнала.</p>
                </section>
              )}
              {brief && (
                <section>
                  <h2>Коммерческий бриф · {brief.mode === 'llm' ? 'ответ LLM' : 'офлайн-шаблон (не LLM)'}</h2>
                  <pre>{brief.answer}</pre>
                </section>
              )}
              <section>
                <h2>Решение</h2>
                <p>
                  {ru.status[a.status]}
                  {a.status !== 'new' && ` · ${a.decided_by ?? ''} · ${fmt.dateTime(a.decided_at)}`}
                  {a.note ? ` · «${a.note}»` : ''}
                </p>
              </section>
              <section>
                <h2>Источники</h2>
                <ul>
                  {events.map((e) => (
                    <li key={e.id}>
                      {fmt.date(e.date)} — {e.title} (источник: {e.source_name})
                    </li>
                  ))}
                  <li>Еженедельное расписание и минимальные объявленные тарифы, 12 недель (источник: {summary.data_mode}).</li>
                </ul>
              </section>
              <footer>
                Индикатор приоритета — настраиваемая формула очередности проверки, не вероятность и не финансовый прогноз. Влияние на пассажиров и
                выручку не оценивалось. Решение «принять» означает передачу в проработку; тарифы и расписание автоматически не меняются.
              </footer>
            </article>
          );
        }}
      </Loadable>
    </div>
  );
}

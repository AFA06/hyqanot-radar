import { Bot, Check, FileText, Printer, Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import type { Alert, MarketEvent } from '../api/types';
import { DEFAULT_CONFIG, evaluate } from '../domain/scoring';
import { ru } from '../i18n/ru';
import { getBrief, saveBrief, useApp, useLoad, type StoredBrief } from '../state/app';
import { Card, Loadable, Note, ScenarioProvenance, SeverityBadge, StatusBadge, fmt } from '../ui/common';

export function briefQuestion(a: Alert) {
  return `Сигнал #${a.id}: объясни, что изменилось на ${a.route_id} у ${a.airline_code}, какие цифры это подтверждают, чего не хватает и что проверить аналитику.`;
}

export function alertSignature(a: Alert) {
  return JSON.stringify([a.threat_score, a.severity, a.metrics]);
}

export function hasRecentEvent(a: Alert, events: MarketEvent[], asOf: string, windowDays: number) {
  const t = new Date(asOf).getTime();
  return events.some(
    (e) =>
      e.airline_code === a.airline_code &&
      e.route_id === a.route_id &&
      new Date(e.date).getTime() <= t &&
      t - new Date(e.date).getTime() <= windowDays * 86400000,
  );
}

const STEPS = ['Событие рынка', 'Обнаружение изменения', 'Оценка приоритета', 'AI-объяснение', 'Решение сотрудника'];

export function AlertPage({ alertId }: { alertId: number }) {
  const { mock } = useApp();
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
  const config = mock?.getConfig() ?? DEFAULT_CONFIG;

  return (
    <Loadable state={data}>
      {({ alert, route, summary }) => {
        const events = route.events.filter((e) => e.airline_code === alert.airline_code);
        const recent = hasRecentEvent(alert, route.events, summary.last_updated, config.eventWindowDays);
        return <AlertWorkspace key={alertSignature(alert) + alert.status} alert={alert} events={events} recentEvent={recent} config={config} airlineName={route.airlines.find((x) => x.code === alert.airline_code)?.name ?? alert.airline_code} />;
      }}
    </Loadable>
  );
}

function AlertWorkspace({
  alert,
  events,
  recentEvent,
  config,
  airlineName,
}: {
  alert: Alert;
  events: MarketEvent[];
  recentEvent: boolean;
  config: typeof DEFAULT_CONFIG;
  airlineName: string;
}) {
  const { client, mode, bump, navigate } = useApp();
  const m = alert.metrics;
  const cached = getBrief(mode, alert.id);
  const [brief, setBrief] = useState<StoredBrief | null>(cached);
  const [briefState, setBriefState] = useState<{ loading: boolean; error: string | null }>({ loading: false, error: null });
  const [note, setNote] = useState(alert.note ?? '');
  const [user, setUser] = useState(alert.decided_by ?? 'analyst');
  const [decState, setDecState] = useState<{ loading: boolean; error: string | null }>({ loading: false, error: null });

  const ev = evaluate(
    {
      flights_before: m.flights_before ?? null,
      flights_after: m.flights_after ?? null,
      fare_before_usd: m.fare_before_usd ?? null,
      fare_after_usd: m.fare_after_usd ?? null,
      hy_capacity_share_before_pct: m.hy_capacity_share_before_pct ?? null,
      hy_capacity_share_after_pct: m.hy_capacity_share_after_pct ?? null,
      has_recent_event: recentEvent,
    },
    config,
  );
  const breakdownMatches = ev.threat_score === alert.threat_score;
  const briefStale = brief !== null && brief.signature !== alertSignature(alert);

  async function generateBrief() {
    setBriefState({ loading: true, error: null });
    try {
      const question = briefQuestion(alert);
      const r = await client.ask({ question });
      const stored = { ...r, generated_at: new Date().toISOString(), question, signature: alertSignature(alert) };
      saveBrief(mode, alert.id, stored);
      setBrief(stored);
      setBriefState({ loading: false, error: null });
      // Presentation flow: bring the brief and the decision buttons into view.
      requestAnimationFrame(() => document.getElementById('brief')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    } catch (e) {
      setBriefState({ loading: false, error: (e as Error).message });
    }
  }

  async function decide(decision: 'accepted' | 'ignored') {
    if (note.length > 500) return setDecState({ loading: false, error: 'Комментарий: не более 500 символов' });
    if (!user.trim()) return setDecState({ loading: false, error: 'Укажите сотрудника' });
    setDecState({ loading: true, error: null });
    try {
      await client.postDecision(alert.id, { decision, note: note.trim(), user: user.trim() });
      setDecState({ loading: false, error: null });
      bump();
    } catch (e) {
      setDecState({ loading: false, error: (e as Error).message });
    }
  }

  const stepDone = [events.length > 0, true, true, !!brief, alert.status !== 'new'];

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <div className="crumbs">
            <a href="#/">Обзор</a> / <a href={`#/route/${alert.route_id}`}>{alert.route_id}</a> / Сигнал #{alert.id}
          </div>
          <h1>
            {alert.route_id} · {airlineName} · {ru.alertType[alert.type]}
          </h1>
        </div>
        <div className="row">
          <SeverityBadge s={alert.severity} />
          <StatusBadge s={alert.status} />
        </div>
      </div>

      <ScenarioProvenance routeId={alert.route_id} />

      <ol className="stepper">
        {STEPS.map((s, i) => (
          <li key={s} className={stepDone[i] ? 'done' : ''}>
            <span className="step-n">{i + 1}</span> {s}
          </li>
        ))}
      </ol>

      <div className="grid-2">
        <Card title="1. Событие рынка">
          {events.length === 0 ? (
            <Note tone="warn">Связанное событие не найдено: сигнал основан только на изменении расписания/тарифов.</Note>
          ) : (
            <ul className="event-list">
              {events.map((e) => (
                <li key={e.id}>
                  <div className="event-meta">
                    {fmt.date(e.date)} · {ru.eventType[e.type]} · источник: {e.source_name}
                    {e.source_url ? '' : ' (без ссылки)'}
                  </div>
                  <div className="event-title">{e.title}</div>
                  <div className="event-text">{e.summary}</div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="2. Обнаруженное изменение (факты)">
          <table className="table compact">
            <thead>
              <tr>
                <th>Показатель</th>
                <th className="num">База (ср. 4 нед.)</th>
                <th className="num">Последняя неделя</th>
                <th className="num">Изменение</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Рейсов в неделю, {alert.airline_code}</td>
                <td className="num">{fmt.num(m.flights_before, 1)}</td>
                <td className="num">{fmt.num(m.flights_after, 1)}</td>
                <td className="num">
                  {m.flights_change_pct == null && m.flights_before === 0 ? <span title="База равна нулю: процент не определён">новый</span> : fmt.signedPct(m.flights_change_pct)}
                </td>
              </tr>
              <tr>
                <td title={ru.labels.minFareHint}>Мин. объявленный тариф, {alert.airline_code}</td>
                <td className="num">{fmt.usd(m.fare_before_usd)}</td>
                <td className="num">{fmt.usd(m.fare_after_usd)}</td>
                <td className="num">{fmt.signedPct(m.fare_change_pct)}</td>
              </tr>
              <tr>
                <td title={ru.labels.capacityShareHint}>Доля HY в запланированных креслах</td>
                <td className="num">{fmt.pct(m.hy_capacity_share_before_pct)}</td>
                <td className="num">{fmt.pct(m.hy_capacity_share_after_pct)}</td>
                <td className="num">
                  {m.hy_capacity_share_before_pct != null && m.hy_capacity_share_after_pct != null
                    ? `${(m.hy_capacity_share_after_pct - m.hy_capacity_share_before_pct > 0 ? '+' : '')}${(m.hy_capacity_share_after_pct - m.hy_capacity_share_before_pct).toFixed(1)} п.п.`
                    : '—'}
                </td>
              </tr>
            </tbody>
          </table>
          <Note>
            Доля — по запланированным креслам среди отслеживаемых перевозчиков, не доля пассажиров. Тарифы — минимальные объявленные,
            условия не сопоставлены. Источник: {mode === 'mock' ? 'синтетический генератор (seed фиксирован)' : 'бэкенд, data_mode из /api/summary'}.
          </Note>
        </Card>
      </div>

      <Card title="3. Оценка приоритета">
        <div className="priority">
          <div className={`score-big score-${alert.severity}`}>
            {alert.threat_score}
            <span>/100</span>
          </div>
          <div className="priority-body">
            <div>
              <SeverityBadge s={alert.severity} /> <span className="muted">{ru.labels.threatScoreHint}</span>
            </div>
            <table className="table compact breakdown">
              <tbody>
                <tr>
                  <td>Рост частоты</td>
                  <td className="muted">{m.flights_before === 0 ? `новый перевозчик → ${config.newEntrantCapacityPart} (предложенное правило)` : `min(${config.capacityCap}, Δ% × ${config.capacityWeight}), только при росте`}</td>
                  <td className="num">{ev.components.capacity_part}</td>
                </tr>
                <tr>
                  <td>Снижение тарифа</td>
                  <td className="muted">min({config.priceCap}, |Δ%| × {config.priceWeight}), только при снижении</td>
                  <td className="num">{ev.components.price_part}</td>
                </tr>
                <tr>
                  <td>Потеря доли HY в креслах</td>
                  <td className="muted">min({config.shareCap}, п.п. × {config.shareWeight})</td>
                  <td className="num">{ev.components.share_part}</td>
                </tr>
                <tr>
                  <td>Связанное событие ≤ {config.eventWindowDays} дн.</td>
                  <td className="muted">{recentEvent ? 'есть' : 'нет'}</td>
                  <td className="num">{ev.components.event_part}</td>
                </tr>
                <tr className="total">
                  <td>Итого (округлено)</td>
                  <td className="muted">
                    Пороги: высокий ≥ {config.highThreshold}, средний ≥ {config.mediumThreshold}; сокращение частоты → «возможность»
                  </td>
                  <td className="num">{ev.threat_score ?? '—'}</td>
                </tr>
              </tbody>
            </table>
            <div className="rules">
              {ev.rules.map((r) => (
                <code key={r}>{r}</code>
              ))}
            </div>
            {!breakdownMatches && (
              <Note tone="warn">
                Пересчёт по формуле раздела 5 ({ev.threat_score ?? '—'}) не совпадает с баллом источника ({alert.threat_score}). Балл источника
                отображается как основной; расхождение нужно сверить с бэкендом.
              </Note>
            )}
          </div>
        </div>
      </Card>

      <div id="brief" />
      <Card
        title={
          <>
            <Bot size={16} /> 4. AI-объяснение и коммерческий бриф
          </>
        }
        actions={
          <button className="btn btn-primary" onClick={generateBrief} disabled={briefState.loading}>
            <Sparkles size={14} /> {briefState.loading ? 'Формируется…' : brief ? 'Сформировать заново' : 'Сформировать коммерческий бриф'}
          </button>
        }
      >
        <div className="grid-2">
          <div>
            <h3>Объяснение сигнала</h3>
            <p>{alert.explanation}</p>
            <h3>Рекомендация (к проверке)</h3>
            <p>{alert.recommendation}</p>
            <div className="muted small">
              Метод:{' '}
              {mode === 'mock'
                ? 'офлайн-шаблон (не LLM)'
                : alert.explanation_mode === 'llm'
                  ? 'LLM'
                  : alert.explanation_mode === 'fallback'
                    ? 'офлайн-шаблон (не LLM)'
                    : 'не указан бэкендом'}
            </div>
          </div>
          <div>
            {briefState.error && <Note tone="warn">Не удалось сформировать бриф: {briefState.error}</Note>}
            {!brief && !briefState.error && (
              <p className="muted">
                Бриф собирает факты сигнала, гипотезы, недостающие данные и шаги проверки. Запрос: POST /api/ask. Ответ строится только по
                фактам из базы.
              </p>
            )}
            {brief && (
              <div className="brief">
                <div className="brief-head">
                  <span className={`badge ${brief.mode === 'llm' ? 'mode-llm' : 'mode-fallback'}`}>
                    {brief.mode === 'llm' ? 'Ответ LLM' : 'Офлайн-шаблон (не LLM)'}
                  </span>
                  <span className="muted small">{fmt.dateTime(brief.generated_at)}</span>
                </div>
                {briefStale && <Note tone="warn">Данные сигнала изменились после формирования брифа — сформируйте заново.</Note>}
                <pre className="brief-text">{brief.answer}</pre>
                <div className="muted small">
                  Использованные факты: {brief.facts_used.map((f) => `${f.type} #${f.id}`).join(', ') || 'не указаны'}
                </div>
              </div>
            )}
          </div>
        </div>
      </Card>

      <Card
        title={
          <>
            <FileText size={16} /> 5. Решение сотрудника
          </>
        }
        actions={
          <button className="btn btn-ghost" onClick={() => navigate(`/report/${alert.id}`)}>
            <Printer size={14} /> Экспорт брифа (печать / PDF)
          </button>
        }
      >
        <div className="decision">
          <div className="decision-form">
            <label>
              Комментарий аналитика
              <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={3} placeholder="Например: передать в отдел управления доходами, проверить продажи на декабрь" />
            </label>
            <label className="inline">
              Сотрудник
              <input value={user} onChange={(e) => setUser(e.target.value)} maxLength={60} />
            </label>
            <div className="row">
              <button className="btn btn-success" onClick={() => decide('accepted')} disabled={decState.loading}>
                <Check size={14} /> Принять к проработке
              </button>
              <button className="btn btn-danger-ghost" onClick={() => decide('ignored')} disabled={decState.loading}>
                <X size={14} /> Отклонить
              </button>
            </div>
            {decState.error && <Note tone="warn">{decState.error}</Note>}
            <Note>«Принять» означает передать сигнал в проработку. Система не меняет тарифы и расписание автоматически.</Note>
          </div>
          <div className="decision-status">
            <div>
              Статус: <StatusBadge s={alert.status} />
            </div>
            {alert.status !== 'new' && (
              <dl>
                <dt>Решение принял</dt>
                <dd>{alert.decided_by ?? '—'}</dd>
                <dt>Время</dt>
                <dd>{fmt.dateTime(alert.decided_at)}</dd>
                <dt>Комментарий</dt>
                <dd>{alert.note || '—'}</dd>
              </dl>
            )}
            <div className="muted small">{mode === 'mock' ? 'Сохраняется в браузере (localStorage) и переживает перезагрузку.' : 'Сохраняется бэкендом (таблица alerts).'}</div>
          </div>
        </div>
      </Card>
    </div>
  );
}

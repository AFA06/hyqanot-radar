import { Bot, Check, FileText, Printer, Sparkles, X } from 'lucide-react';
import { BackLink } from '../ui/backLink';
import { AnswerView, FactsUsed, ModeBadge } from '../ui/answer';
import { useState } from 'react';
import type { Alert, MarketEvent } from '../api/types';
import { DEFAULT_CONFIG, evaluate } from '../domain/scoring';
import { ru } from '../i18n/ru';
import { getBrief, saveBrief, useApp, useLoad, type StoredBrief } from '../state/app';
import { Card, Delta, Loadable, Note, ScenarioProvenance, ScoreDial, SeverityBadge, Spinner, StatusBadge, fmt } from '../ui/common';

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

const STEPS = ['Событие рынка', 'Изменение обнаружено', 'Приоритет оценён', 'Бриф сформирован', 'Решение принято'];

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
      requestAnimationFrame(() => document.getElementById('brief')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }));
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
  const parts = [
    { label: 'Рост частоты', rule: m.flights_before === 0 ? `новый перевозчик → ${config.newEntrantCapacityPart}` : `min(${config.capacityCap}, Δ% × ${config.capacityWeight}), только при росте`, value: ev.components.capacity_part, cap: m.flights_before === 0 ? config.newEntrantCapacityPart : config.capacityCap },
    { label: 'Снижение тарифа', rule: `min(${config.priceCap}, |Δ%| × ${config.priceWeight}), только при снижении`, value: ev.components.price_part, cap: config.priceCap },
    { label: 'Потеря доли HY в креслах', rule: `min(${config.shareCap}, п.п. × ${config.shareWeight})`, value: ev.components.share_part, cap: config.shareCap },
    { label: `Связанное событие ≤ ${config.eventWindowDays} дн.`, rule: recentEvent ? 'есть' : 'нет', value: ev.components.event_part, cap: ev.components.event_part || 10 },
  ];
  const shareDelta =
    m.hy_capacity_share_before_pct != null && m.hy_capacity_share_after_pct != null ? m.hy_capacity_share_after_pct - m.hy_capacity_share_before_pct : null;

  return (
    <div className="stack">
      <BackLink fallbackHref="#/alerts" fallbackLabel="Назад к сигналам" exclude={(h) => h.startsWith('#/alert')} />
      <div className="detail-head">
        <ScoreDial score={alert.threat_score} severity={alert.severity} size={68} />
        <div style={{ minWidth: 0, flex: 1 }}>
          <h1>
            <span className="iata">{alert.route_id}</span>
            <span className="sub">
              {airlineName} · {ru.alertType[alert.type].toLowerCase()}
            </span>
          </h1>
          <div className="row" style={{ marginTop: 8, flexWrap: 'wrap' }}>
            <SeverityBadge s={alert.severity} />
            <StatusBadge s={alert.status} />
            <span className="muted small">Сигнал #{alert.id}</span>
            <a className="small" href={`#/route/${alert.route_id}`}>Анализ маршрута</a>
          </div>
        </div>
        <div className="row">
          <button className="btn" onClick={() => navigate(`/report/${alert.id}`)}>
            <Printer size={14} /> Экспорт
          </button>
          <button className="btn btn-primary" onClick={generateBrief} disabled={briefState.loading}>
            {briefState.loading ? <Spinner /> : <Sparkles size={14} />}
            {briefState.loading ? 'Формируется…' : brief ? 'Обновить бриф' : 'Сформировать бриф'}
          </button>
        </div>
      </div>

      <ol className="stepper" aria-label="Ход разбора сигнала">
        {STEPS.map((s, i) => (
          <li key={s} className={stepDone[i] ? 'done' : ''}>
            {s}
          </li>
        ))}
      </ol>

      <ScenarioProvenance routeId={alert.route_id} />

      <Card title="Что изменилось" actions={<span className="muted">база — среднее за 4 недели</span>}>
        <table className="table compact">
          <thead>
            <tr>
              <th>Показатель</th>
              <th className="num">База</th>
              <th className="num">Последняя неделя</th>
              <th className="num">Изменение</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Рейсов в неделю, {alert.airline_code}</td>
              <td className="num">{fmt.num(m.flights_before, 1)}</td>
              <td className="num"><b>{fmt.num(m.flights_after, 1)}</b></td>
              <td className="num">
                {m.flights_change_pct == null && m.flights_before === 0 ? <span title="База равна нулю: процент не определён">новый</span> : <Delta value={m.flights_change_pct} badWhen={alert.type === 'capacity_cut' ? 'none' : 'up'} />}
              </td>
            </tr>
            <tr>
              <td title={ru.labels.minFareHint}>Мин. объявленный тариф, {alert.airline_code}</td>
              <td className="num">{fmt.usd(m.fare_before_usd)}</td>
              <td className="num"><b>{fmt.usd(m.fare_after_usd)}</b></td>
              <td className="num">{m.fare_change_pct == null ? '—' : <Delta value={m.fare_change_pct} badWhen="down" />}</td>
            </tr>
            <tr>
              <td title={ru.labels.capacityShareHint}>Доля HY в запланированных креслах</td>
              <td className="num">{fmt.pct(m.hy_capacity_share_before_pct)}</td>
              <td className="num"><b>{fmt.pct(m.hy_capacity_share_after_pct)}</b></td>
              <td className="num">{shareDelta == null ? '—' : <Delta value={Math.round(shareDelta * 10) / 10} unit="pp" badWhen="down" />}</td>
            </tr>
          </tbody>
        </table>
        <div className="grid-2" style={{ marginTop: 16 }}>
          <div>
            <h3 style={{ marginTop: 0 }}>Связанные события</h3>
            {events.length === 0 ? (
              <Note tone="warn">Связанное событие не найдено: сигнал основан только на изменении расписания или тарифов.</Note>
            ) : (
              <ul className="timeline">
                {events.map((e) => (
                  <li key={e.id} className="linked">
                    <div className="tl-meta">
                      <span>{fmt.date(e.date)}</span>
                      <span>{ru.eventType[e.type]}</span>
                      <span>источник: {e.source_name}{e.source_url ? '' : ' (без ссылки)'}</span>
                    </div>
                    <div className="tl-title">{e.title}</div>
                    <div className="tl-text">{e.summary}</div>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <h3 style={{ marginTop: 0 }}>Чего нет в данных</h3>
            <ul className="plain small muted">
              <li>Продажи, загрузка и выручка HY — влияние на пассажиров и доход неизвестно.</li>
              <li>Условия тарифов (багаж, возврат, обмен) не сопоставлены; минимальные объявленные тарифы не эквивалентны.</li>
              <li>Доля — по запланированным креслам среди отслеживаемых перевозчиков, не доля пассажиров.</li>
            </ul>
            <div className="muted small" style={{ marginTop: 6 }}>
              Источник: {mode === 'mock' ? 'синтетический генератор (seed фиксирован)' : 'сервер, синтетический набор данных'}.
            </div>
          </div>
        </div>
      </Card>

      <Card title="Почему такой приоритет" actions={<span className="muted">{ru.labels.threatScoreHint}</span>}>
        <table className="table compact breakdown">
          <tbody>
            {parts.map((p) => (
              <tr key={p.label}>
                <td>{p.label}</td>
                <td className="muted small">{p.rule}</td>
                <td style={{ width: 120 }}>
                  <div className="comp-bar" aria-hidden="true">
                    <i style={{ width: `${p.cap ? Math.min(100, (p.value / p.cap) * 100) : 0}%` }} />
                  </div>
                </td>
                <td className="num" style={{ width: 56 }}>{p.value}</td>
              </tr>
            ))}
            <tr className="total">
              <td>Итого (округлено)</td>
              <td className="muted small">
                Пороги: высокий ≥ {config.highThreshold}, средний ≥ {config.mediumThreshold}; сокращение частоты → «возможность»
              </td>
              <td />
              <td className="num">{ev.threat_score ?? '—'}</td>
            </tr>
          </tbody>
        </table>
        <div className="rules" style={{ marginTop: 10 }}>
          {ev.rules.map((r) => (
            <code key={r}>{r}</code>
          ))}
        </div>
        {alert.severity === 'opportunity' && (
          <Note>
            Для возможностей балл показан только как техническая величина формулы: размер возможности не откалиброван и не используется как приоритет.
          </Note>
        )}
        {!breakdownMatches && (
          <Note tone="warn">
            Пересчёт по формуле ({ev.threat_score ?? '—'}) не совпадает с баллом источника ({alert.threat_score}). Балл источника отображается как
            основной; расхождение нужно сверить с сервером.
          </Note>
        )}
      </Card>

      <div id="brief" />
      <Card
        className="flush"
        title={
          <>
            <Bot size={16} /> Коммерческий бриф
          </>
        }
        actions={
          <button className={`btn ${brief ? '' : 'btn-primary'}`} onClick={generateBrief} disabled={briefState.loading}>
            {briefState.loading ? <Spinner /> : <Sparkles size={14} />}
            {briefState.loading ? 'Формируется…' : brief ? 'Сформировать заново' : 'Сформировать коммерческий бриф'}
          </button>
        }
      >
        {briefState.error && (
          <div style={{ padding: '0 16px' }}>
            <Note tone="warn">Не удалось сформировать бриф: {briefState.error}</Note>
          </div>
        )}
        {!brief && !briefState.loading && (
          <div className="card-body">
            <p className="muted" style={{ maxWidth: '68ch' }}>
              Бриф собирает факты сигнала, гипотезы, недостающие данные и шаги проверки. Числа в ответе модели сверяются с базой: ответ
              с числом, которого нет в фактах, заменяется шаблоном. Смысл выводов проверяет аналитик; основные цифры — в таблицах выше.
            </p>
            <h3>Объяснение сигнала (детектор)</h3>
            <p>{alert.explanation}</p>
            <h3>Рекомендация к проверке</h3>
            <p style={{ marginBottom: 0 }}>{alert.recommendation}</p>
          </div>
        )}
        {briefState.loading && !brief && (
          <div className="thinking">
            <Spinner /> Модель формирует бриф по фактам сигнала…
          </div>
        )}
        {brief && (
          <div>
            <div className="brief-head" style={{ borderRadius: 0 }}>
              <ModeBadge mode={brief.mode} />
              <span className="muted small tnum">{fmt.dateTime(brief.generated_at)}</span>
            </div>
            {briefStale && (
              <div style={{ padding: '0 16px' }}>
                <Note tone="warn">Данные сигнала изменились после формирования брифа — сформируйте заново.</Note>
              </div>
            )}
            <AnswerView text={brief.answer} />
            <div className="brief-foot">
              <FactsUsed facts={brief.facts_used} />
            </div>
          </div>
        )}
      </Card>

      <Card
        title={
          <>
            <FileText size={16} /> Решение сотрудника
          </>
        }
        actions={<span className="muted">{mode === 'mock' ? 'сохраняется в браузере' : 'сохраняется на сервере'}</span>}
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
                {decState.loading ? <Spinner /> : <Check size={14} />} Принять к проработке
              </button>
              <button className="btn btn-danger-ghost" onClick={() => decide('ignored')} disabled={decState.loading}>
                <X size={14} /> Отклонить
              </button>
            </div>
            {decState.error && <Note tone="warn">{decState.error}</Note>}
            <div className="muted small">«Принять» — передать сигнал в проработку. Система не меняет тарифы и расписание автоматически.</div>
          </div>
          <div className="decision-status" aria-live="polite">
            <div className="row">
              Статус: <StatusBadge s={alert.status} />
            </div>
            {alert.status !== 'new' ? (
              <dl>
                <dt>Решение принял</dt>
                <dd>{alert.decided_by ?? '—'}</dd>
                <dt>Время</dt>
                <dd className="tnum">{fmt.dateTime(alert.decided_at)}</dd>
                <dt>Комментарий</dt>
                <dd>{alert.note || '—'}</dd>
              </dl>
            ) : (
              <p className="muted small" style={{ marginTop: 8 }}>Решение ещё не принято.</p>
            )}
            <div className="muted small">{mode === 'mock' ? 'Сохраняется в этом браузере и переживает перезагрузку.' : 'Сохраняется на сервере и переживает перезагрузку.'}</div>
          </div>
        </div>
      </Card>
    </div>
  );
}

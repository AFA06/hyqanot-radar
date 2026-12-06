import { ArrowUp, CircleHelp, Database, MessageSquare, Radar, ShieldCheck } from 'lucide-react';
import { useRef, useState, type KeyboardEvent } from 'react';
import type { Alert, AskResponse, RouteSummary } from '../api/types';
import { ru } from '../i18n/ru';
import { useApp, useLoad } from '../state/app';
import { AnswerView, FactsUsed, ModeBadge } from '../ui/answer';
import { ErrorState, Note, ScoreDial, Spinner, fmt } from '../ui/common';

interface Turn {
  id: number;
  question: string;
  r: AskResponse;
  at: string;
}

const AIRLINE: Record<string, string> = { SU: 'Aeroflot', C6: 'Centrum Air', HH: 'Qanot Sharq', TK: 'Turkish Airlines', FZ: 'flydubai', KC: 'Air Astana' };
const airline = (c: string) => AIRLINE[c] ?? c;

function suggestions(alerts: Alert[], routes: RouteSummary[]) {
  const city = Object.fromEntries(routes.map((r) => [r.route_id, r.city_name]));
  const open = alerts.filter((a) => a.status === 'new').sort((a, b) => b.threat_score - a.threat_score).slice(0, 3);
  const out = open.map((a) => ({
    q: `Сигнал #${a.id}: что изменилось на ${a.route_id} у ${airline(a.airline_code)} и что проверить аналитику?`,
    hint: `${a.route_id} ${city[a.route_id] ?? ''} · ${ru.alertType[a.type].toLowerCase()} · ${a.severity === 'opportunity' ? 'возможность' : `приоритет ${a.threat_score}`}`,
  }));
  out.push({ q: 'Какие маршруты требуют внимания в первую очередь и почему?', hint: `обзор по ${routes.length} маршрутам` });
  return out;
}

export function AskPage() {
  const { client, mode, navigate } = useApp();
  const ctx = useLoad(async (c) => {
    const [summary, routes, alerts] = await Promise.all([c.getSummary(), c.getRoutes(), c.getAlerts()]);
    return { summary, routes, alerts };
  });
  const [q, setQ] = useState('');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  async function ask(question: string) {
    const text = question.trim();
    if (!text) return setError('Введите вопрос.');
    if (text.length > 500) return setError('Вопрос: не более 500 символов.');
    setPending(text);
    setError(null);
    try {
      const r = await client.ask({ question: text });
      setTurns((t) => [{ id: (t[0]?.id ?? 0) + 1, question: text, r, at: new Date().toISOString() }, ...t]);
      setQ('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPending(null);
    }
  }

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!pending) ask(q);
    }
  }

  if (ctx.error) return <ErrorState message={ctx.error} />;
  const routes = ctx.data?.routes ?? [];
  const alerts = ctx.data?.alerts ?? [];
  const open = alerts.filter((a) => a.status === 'new').sort((a, b) => b.threat_score - a.threat_score);
  const city = Object.fromEntries(routes.map((r) => [r.route_id, r.city_name]));
  const busy = pending !== null;

  const followUps = (r: AskResponse) => {
    const ids = r.facts_used.filter((f) => f.type === 'route').map((f) => String(f.id));
    const alertIds = r.facts_used.filter((f) => f.type === 'alert').map((f) => Number(f.id));
    const out: { label: string; q: string }[] = [];
    for (const id of alertIds.slice(0, 1)) {
      const a = alerts.find((x) => x.id === id);
      if (a) out.push({ label: `Открыть сигнал #${a.id}`, q: '' });
    }
    for (const rid of ids.slice(0, 2)) out.push({ label: `Сравнить перевозчиков на ${rid}`, q: `Как распределены рейсы, кресла и минимальные тарифы перевозчиков на ${rid}?` });
    if (!ids.length && !alertIds.length) out.push({ label: 'Какие маршруты требуют внимания?', q: 'Какие маршруты требуют внимания в первую очередь и почему?' });
    return { out, alertIds };
  };

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>AI-аналитик</h1>
          <p>
            Отвечает на вопросы по данным мониторинга: {routes.length || '…'} маршрутов из Ташкента, {ctx.data?.summary.competitors_tracked ?? '…'} конкурентов,
            12 недель расписаний и тарифов, события рынка. Каждое число в ответе сверяется с базой.
          </p>
        </div>
      </div>

      <div className="ai-layout">
        <div className="stack">
          <div className="composer">
            <label htmlFor="ask-input" className="sr-only">
              Вопрос AI-аналитику
            </label>
            <textarea
              id="ask-input"
              ref={inputRef}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={onKey}
              maxLength={500}
              rows={2}
              placeholder="Например: что делают конкуренты на Tashkent–Moscow и что проверить отделу доходов?"
              disabled={busy}
            />
            <div className="composer-bar">
              <span>
                <span className="kbd">Enter</span> отправить · <span className="kbd">Shift</span>+<span className="kbd">Enter</span> новая строка
              </span>
              <span className="spacer" />
              <span className="tnum">{q.length}/500</span>
              <button className="btn btn-primary btn-sm" onClick={() => ask(q)} disabled={busy || !q.trim()} aria-label="Отправить вопрос">
                {busy ? <Spinner /> : <ArrowUp size={14} />} Спросить
              </button>
            </div>
          </div>
          {error && <Note tone="warn">Запрос не выполнен: {error}</Note>}

          {pending && (
            <div className="qa">
              <div className="q-bubble">
                <MessageSquare size={15} /> {pending}
              </div>
              <div className="card thinking">
                <Spinner /> Подбираю факты из базы и формирую ответ…
              </div>
            </div>
          )}

          {turns.map((t) => {
            const fu = followUps(t.r);
            return (
              <div className="qa" key={t.id}>
                <div className="q-bubble">
                  <MessageSquare size={15} /> {t.question}
                </div>
                <div className="card">
                  <div className="brief-head">
                    <ModeBadge mode={t.r.mode} />
                    <span className="muted small tnum">{fmt.dateTime(t.at)}</span>
                  </div>
                  <AnswerView text={t.r.answer} />
                  <div className="brief-foot">
                    <FactsUsed facts={t.r.facts_used} />
                  </div>
                  <div className="brief-foot" style={{ gap: 8 }}>
                    <span>Продолжить:</span>
                    {fu.out.map((f) =>
                      f.q ? (
                        <button key={f.label} className="btn btn-sm" disabled={busy} onClick={() => ask(f.q)}>
                          {f.label}
                        </button>
                      ) : (
                        <button key={f.label} className="btn btn-sm" onClick={() => navigate(`/alert/${fu.alertIds[0]}`)}>
                          {f.label}
                        </button>
                      ),
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          {turns.length === 0 && !pending && (
            <>
              <div>
                <div className="section-title">
                  <h2>С чего начать</h2>
                  <span className="muted">вопросы по текущим сигналам</span>
                </div>
                <div className="prompt-list">
                  {suggestions(alerts, routes).map((s) => (
                    <button key={s.q} className="prompt" onClick={() => ask(s.q)} aria-disabled={busy}>
                      <Radar size={15} />
                      <span>
                        {s.q}
                        <small>{s.hint}</small>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="section-title">
                  <h2>Спросить о маршруте</h2>
                  <span className="muted">цвет — приоритет открытого сигнала</span>
                </div>
                <div className="route-chips">
                  {routes.map((r) => (
                    <button
                      key={r.route_id}
                      className="route-chip"
                      onClick={() => ask(`Что происходит на маршруте ${r.route_id} (${r.city_name}) и что проверить аналитику?`)}
                      title={`${r.city_name}: ${ru.severity[r.status]}`}
                    >
                      <i className={r.status} />
                      <span className="iata">{r.route_id}</span>
                      <span className="city">{r.city_name}</span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        <aside className="side-panel">
          <div className="side-block">
            <h2>Открытые сигналы</h2>
            {open.length === 0 ? (
              <p className="muted small">Открытых сигналов нет.</p>
            ) : (
              open.map((a) => (
                <button key={a.id} className="mini-signal" onClick={() => navigate(`/alert/${a.id}`)}>
                  <ScoreDial score={a.threat_score} severity={a.severity} size={34} />
                  <span style={{ minWidth: 0 }}>
                    <span className="iata">{a.route_id}</span> <span className="city">{city[a.route_id]}</span>
                    <div className="t">
                      {airline(a.airline_code)} · {ru.alertType[a.type].toLowerCase()}
                    </div>
                  </span>
                </button>
              ))
            )}
          </div>
          <div className="side-block">
            <h2>Как формируется ответ</h2>
            <ul>
              <li>
                <Database size={13} /> Факты берутся только из базы: синтетические данные на {ctx.data ? fmt.dateTime(ctx.data.summary.last_updated) : '…'}.
              </li>
              <li>
                <ShieldCheck size={13} />
                {mode === 'mock'
                  ? 'Локальная симуляция: отвечает офлайн-шаблон, языковая модель не используется.'
                  : 'Текст пишет языковая модель на сервере. Ответ с числом, которого нет в фактах, заменяется шаблоном — метка у ответа это показывает.'}
              </li>
              <li>
                <CircleHelp size={13} /> Продаж, загрузки и выручки HY в данных нет; условия тарифов не сопоставлены.
              </li>
            </ul>
          </div>
          <p className="muted small" style={{ margin: 0 }}>
            Каждый вопрос обрабатывается отдельно: история диалога не сохраняется и не передаётся модели.
          </p>
        </aside>
      </div>
    </div>
  );
}

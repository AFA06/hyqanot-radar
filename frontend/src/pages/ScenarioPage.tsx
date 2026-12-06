import { Play, RotateCcw } from 'lucide-react';
import { useState, type ChangeEvent } from 'react';
import type { RouteDetail, Summary } from '../api/types';
import type { Dataset, WeeklyRow } from '../domain/dataset';
import { evaluatePair } from '../domain/detection';
import { DEFAULT_CONFIG, validateConfig, type ScoringConfig } from '../domain/scoring';
import { ru } from '../i18n/ru';
import { applyOverrides, type ScenarioOverride } from '../mock/generator';
import { useApp, useLoad } from '../state/app';
import { Card, Loadable, Note, SeverityBadge, fmt, ScoreDial } from '../ui/common';

/** Builds a mode-independent dataset for one route from the contract's /api/routes/{id} response. */
export function datasetFromRoute(r: RouteDetail, summary: Summary): Dataset {
  const weeks = [...new Set(r.history.map((h) => h.week_start))].sort();
  const aircraft = new Map(r.airlines.map((a) => [a.code, a.aircraft_type]));
  const weekly: WeeklyRow[] = r.history.map((h) => ({
    route_id: r.route_id,
    airline_code: h.airline_code,
    week_start: h.week_start,
    flights_per_week: h.flights_per_week ?? 0,
    aircraft_type: aircraft.get(h.airline_code) ?? null,
    seats_per_week: h.seats_per_week ?? null,
    min_fare_usd: h.min_fare_usd,
    source: 'api',
  }));
  return {
    as_of: summary.last_updated,
    airlines: r.airlines.map((a) => ({ code: a.code, name: a.name, is_own: a.code === 'HY' })),
    routes: [{ id: r.route_id, origin: 'TAS', destination: r.route_id.split('-')[1] ?? '', city_name: r.city_name ?? r.route_id }],
    weeks,
    weekly,
    events: r.events,
  };
}

interface Inputs {
  compFlights: string;
  compFare: string;
  compSeats: string;
  hyFlights: string;
}

function latestOf(ds: Dataset, code: string) {
  const w = ds.weeks[ds.weeks.length - 1];
  return ds.weekly.find((x) => x.airline_code === code && x.week_start === w) ?? null;
}

function defaults(ds: Dataset, comp: string): Inputs {
  const c = latestOf(ds, comp);
  const hy = latestOf(ds, 'HY');
  const perFlight = c && c.seats_per_week != null && c.flights_per_week > 0 ? c.seats_per_week / c.flights_per_week : null;
  const lastKnownPerFlight =
    perFlight ??
    (() => {
      const prev = [...ds.weekly].reverse().find((x) => x.airline_code === comp && x.seats_per_week != null && x.flights_per_week > 0);
      return prev ? prev.seats_per_week! / prev.flights_per_week : null;
    })();
  return {
    compFlights: String(c?.flights_per_week ?? 0),
    compFare: c?.min_fare_usd == null ? '' : String(c.min_fare_usd),
    compSeats: lastKnownPerFlight == null ? '' : String(Math.round(lastKnownPerFlight)),
    hyFlights: String(hy?.flights_per_week ?? 0),
  };
}

function parseInputs(i: Inputs): { errors: string[]; flights: number; fare: number | null; seats: number | null; hy: number } {
  const errors: string[] = [];
  const int = (s: string, min: number, max: number, label: string) => {
    const n = Number(s);
    if (s.trim() === '' || !Number.isInteger(n) || n < min || n > max) errors.push(`${label}: целое число от ${min} до ${max}`);
    return n;
  };
  const flights = int(i.compFlights, 0, 140, 'Рейсов конкурента в неделю');
  const hy = int(i.hyFlights, 0, 140, 'Рейсов HY в неделю');
  let fare: number | null = null;
  if (i.compFare.trim() !== '') {
    fare = Number(i.compFare);
    if (!Number.isFinite(fare) || fare <= 0 || fare > 20000) errors.push('Тариф конкурента: число больше 0 и до 20 000 (или пусто = неизвестно)');
  }
  let seats: number | null = null;
  if (i.compSeats.trim() !== '') {
    seats = Number(i.compSeats);
    if (!Number.isInteger(seats) || seats < 1 || seats > 850) errors.push('Кресел в рейсе: целое число от 1 до 850 (или пусто = неизвестно)');
  }
  return { errors, flights, fare, seats, hy };
}

export function ScenarioPage() {
  const { client, mock, version } = useApp();
  const routes = useLoad((c) => c.getRoutes());
  const [routeId, setRouteId] = useState('TAS-MOW');
  // Kept here so the confirmation survives the editor remount after data changes.
  const [applied, setApplied] = useState<string | null>(null);
  const [selectedComp, setSelectedComp] = useState<string | null>(null);
  const detail = useLoad(async (c) => {
    const [r, s] = await Promise.all([c.getRoute(routeId), c.getSummary()]);
    return datasetFromRoute(r, s);
  }, routeId);

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Сценарий рыночного события</h1>
          <p className="muted">
            Измените показатели последней недели конкурента — изменение, индикатор приоритета и уровень сигнала пересчитываются по формуле раздела 5.
          </p>
        </div>
        <Loadable state={routes}>
          {(rs) => (
            <select
              value={routeId}
              onChange={(e) => {
                setApplied(null);
                setSelectedComp(null);
                setRouteId(e.target.value);
              }}
              aria-label="Маршрут"
            >
              {rs.map((r) => (
                <option key={r.route_id} value={r.route_id}>
                  {r.route_id} · {r.city_name}
                </option>
              ))}
            </select>
          )}
        </Loadable>
      </div>
      <Loadable state={detail}>
        {(ds) => (
          <ScenarioEditor
            key={`${routeId}|${client.mode}|${version}`}
            ds={ds}
            routeId={routeId}
            canApply={!!mock}
            applied={applied}
            setApplied={setApplied}
            selectedComp={selectedComp}
            setSelectedComp={setSelectedComp}
          />
        )}
      </Loadable>
    </div>
  );
}

function ScenarioEditor({
  ds,
  routeId,
  canApply,
  applied,
  setApplied,
  selectedComp,
  setSelectedComp,
}: {
  ds: Dataset;
  routeId: string;
  canApply: boolean;
  applied: string | null;
  setApplied: (v: string | null) => void;
  selectedComp: string | null;
  setSelectedComp: (v: string) => void;
}) {
  const { mock, bump, navigate, client } = useApp();
  const competitors = ds.airlines.filter((a) => a.code !== 'HY').map((a) => a.code);
  const comp = selectedComp && competitors.includes(selectedComp) ? selectedComp : (competitors[0] ?? '');
  const [inputs, setInputs] = useState<Inputs>(() => defaults(ds, comp));
  const [config, setConfig] = useState<ScoringConfig>(() => mock?.getConfig() ?? { ...DEFAULT_CONFIG });
  const [applyError, setApplyError] = useState<string | null>(null);

  const parsed = parseInputs(inputs);
  const configErrors = validateConfig(config);
  const errors = [...parsed.errors, ...configErrors];

  const hyRow = latestOf(ds, 'HY');
  const hyPerFlight =
    hyRow && hyRow.seats_per_week != null && hyRow.flights_per_week > 0 ? hyRow.seats_per_week / hyRow.flights_per_week : null;
  const overrides: ScenarioOverride[] = parsed.errors.length
    ? []
    : [
        { route_id: routeId, airline_code: comp, flights_per_week: parsed.flights, min_fare_usd: parsed.fare, seats_per_flight: parsed.seats },
        // HY is only overridden when the analyst actually changed its frequency (keeps provenance accurate).
        ...(parsed.hy !== (hyRow?.flights_per_week ?? 0)
          ? [{ route_id: routeId, airline_code: 'HY', flights_per_week: parsed.hy, min_fare_usd: hyRow?.min_fare_usd ?? null, seats_per_flight: hyPerFlight }]
          : []),
      ];

  const current = comp ? evaluatePair(ds, routeId, comp, config) : null;
  const result = errors.length || !comp ? null : evaluatePair(applyOverrides(ds, overrides), routeId, comp, config);

  async function apply() {
    if (!mock || !result) return;
    setApplyError(null);
    const cfgErr = mock.setConfig(config);
    if (cfgErr.length) return setApplyError(cfgErr.join('; '));
    mock.applyScenario(overrides);
    bump();
    const alert = (await client.getAlerts()).find((a) => a.route_id === routeId && a.airline_code === comp);
    setApplied(alert ? `/alert/${alert.id}` : '');
  }

  const set = (k: keyof Inputs) => (e: ChangeEvent<HTMLInputElement>) => {
    setApplied(null);
    setInputs({ ...inputs, [k]: e.target.value });
  };
  const setCfg = (k: keyof ScoringConfig) => (e: ChangeEvent<HTMLInputElement>) => {
    setApplied(null);
    setConfig({ ...config, [k]: e.target.value === '' ? NaN : Number(e.target.value) });
  };

  const baseline = mock?.baseDataset();
  const resetInputs = () => {
    setApplied(null);
    setInputs(defaults(baseline ? { ...baseline, weekly: baseline.weekly.filter((w) => w.route_id === routeId) } : ds, comp));
  };

  return (
    <div className="grid-1-2">
      <Card title="Входные данные (последняя неделя)">
        <div className="form">
          <label>
            Конкурент
            <select
              value={comp}
              onChange={(e) => {
                setApplied(null);
                setSelectedComp(e.target.value);
                setInputs(defaults(ds, e.target.value));
              }}
            >
              {competitors.map((c) => (
                <option key={c} value={c}>
                  {c} · {ds.airlines.find((a) => a.code === c)?.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Рейсов конкурента в неделю
            <input type="number" min={0} max={140} step={1} value={inputs.compFlights} onChange={set('compFlights')} />
          </label>
          <label>
            Кресел в рейсе конкурента (допущение)
            <input type="number" min={1} max={850} step={1} value={inputs.compSeats} onChange={set('compSeats')} placeholder="неизвестно" />
          </label>
          <label>
            Мин. объявленный тариф конкурента, USD
            <input type="number" min={1} step={1} value={inputs.compFare} onChange={set('compFare')} placeholder="неизвестно" />
          </label>
          <label>
            Рейсов HY в неделю
            <input type="number" min={0} max={140} step={1} value={inputs.hyFlights} onChange={set('hyFlights')} />
          </label>
          <details>
            <summary>Параметры формулы (демо-допущения)</summary>
            <div className="form-grid">
              {(
                [
                  ['capacityIncreasePct', 'Порог роста частоты, %'],
                  ['capacityIncreaseAbs', 'или рост, рейсов/нед.'],
                  ['capacityCutPct', 'Порог сокращения, %'],
                  ['priceDropPct', 'Порог снижения тарифа, %'],
                  ['priceWeight', 'Вес тарифа'],
                  ['shareWeight', 'Вес доли'],
                  ['eventPoints', 'Баллы за событие'],
                  ['newEntrantCapacityPart', 'Баллы нового перевозчика'],
                  ['highThreshold', 'Порог «высокий»'],
                  ['mediumThreshold', 'Порог «средний»'],
                ] as [keyof ScoringConfig, string][]
              ).map(([k, label]) => (
                <label key={k}>
                  {label}
                  <input type="number" step="any" value={Number.isNaN(config[k]) ? '' : config[k]} onChange={setCfg(k)} />
                </label>
              ))}
            </div>
          </details>
          {errors.length > 0 && (
            <Note tone="warn">
              {errors.map((e) => (
                <div key={e}>{e}</div>
              ))}
            </Note>
          )}
          <div className="row">
            {canApply ? (
              <button className="btn btn-primary" disabled={errors.length > 0} onClick={apply}>
                <Play size={14} /> Применить событие к демо-данным
              </button>
            ) : (
              <Note>
                Режим «бэкенд»: расчёт выполняется локально для анализа «что если». Запись события в бэкенд требует нового endpoint (предложено:
                POST /api/demo/scenario, ждёт согласования).
              </Note>
            )}
            <button className="btn btn-ghost" onClick={resetInputs}>
              <RotateCcw size={14} /> Исходные значения
            </button>
          </div>
          {applyError && <Note tone="warn">{applyError}</Note>}
          {applied !== null && (
            <Note>
              Событие применено: сигналы, обзор и маршрут пересчитаны.{' '}
              {applied ? (
                <button className="linklike" onClick={() => navigate(applied)}>
                  Открыть сигнал →
                </button>
              ) : (
                'Ни одно правило не сработало — сигнал по этой паре снят.'
              )}
            </Note>
          )}
        </div>
      </Card>

      <Card title="Результат пересчёта">
        {!result ? (
          <Note tone="warn">Исправьте входные данные — некорректные значения не рассчитываются.</Note>
        ) : (
          <div className="stack">
            <div className="compare">
              <ResultBox title="Сейчас в данных" ev={current} />
              <ResultBox title="По сценарию" ev={result} highlight />
            </div>
            <table className="table compact">
              <thead>
                <tr>
                  <th>Показатель</th>
                  <th className="num">База (ср. {config.baselineWeeks} нед.)</th>
                  <th className="num">Сценарий</th>
                  <th className="num">Изменение</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Рейсов/нед., {comp}</td>
                  <td className="num">{fmt.num(result.metrics.flights_before, 1)}</td>
                  <td className="num">{fmt.num(result.metrics.flights_after)}</td>
                  <td className="num">{result.metrics.flights_before === 0 && (result.metrics.flights_after ?? 0) > 0 ? 'новый (база 0)' : fmt.signedPct(result.metrics.flights_change_pct)}</td>
                </tr>
                <tr>
                  <td title={ru.labels.minFareHint}>Мин. объявленный тариф, {comp}</td>
                  <td className="num">{fmt.usd(result.metrics.fare_before_usd)}</td>
                  <td className="num">{fmt.usd(result.metrics.fare_after_usd)}</td>
                  <td className="num">{fmt.signedPct(result.metrics.fare_change_pct)}</td>
                </tr>
                <tr>
                  <td title={ru.labels.capacityShareHint}>Доля HY в запланированных креслах</td>
                  <td className="num">{fmt.pct(result.metrics.hy_capacity_share_before_pct)}</td>
                  <td className="num">{fmt.pct(result.metrics.hy_capacity_share_after_pct)}</td>
                  <td className="num">
                    {result.metrics.hy_capacity_share_before_pct != null && result.metrics.hy_capacity_share_after_pct != null
                      ? `${(result.metrics.hy_capacity_share_after_pct - result.metrics.hy_capacity_share_before_pct).toFixed(1)} п.п.`
                      : 'нет данных'}
                  </td>
                </tr>
              </tbody>
            </table>
            <table className="table compact breakdown">
              <tbody>
                <tr>
                  <td>Рост частоты</td>
                  <td className="num">{result.components.capacity_part}</td>
                </tr>
                <tr>
                  <td>Снижение тарифа</td>
                  <td className="num">{result.components.price_part}</td>
                </tr>
                <tr>
                  <td>Потеря доли HY</td>
                  <td className="num">{result.components.share_part}</td>
                </tr>
                <tr>
                  <td>Связанное событие</td>
                  <td className="num">{result.components.event_part}</td>
                </tr>
              </tbody>
            </table>
            <div className="rules">
              {result.rules.map((r) => (
                <code key={r}>{r}</code>
              ))}
            </div>
            <Note>
              Индикатор приоритета — прозрачная формула для очередности проверки (демо-допущения), не вероятность и не прогноз выручки. Фактические
              продажи и пассажиропоток в расчёте не участвуют.
            </Note>
          </div>
        )}
      </Card>
    </div>
  );
}

function ResultBox({ title, ev, highlight }: { title: string; ev: ReturnType<typeof evaluatePair> | null; highlight?: boolean }) {
  return (
    <div className={`result ${highlight ? 'result-hl' : ''}`}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <span className="muted small">{title}</span>
        <span className="provenance">
          <i className={highlight ? 'scn' : 'obs'} />
          {highlight ? 'гипотеза аналитика' : 'наблюдение (синтетика)'}
        </span>
      </div>
      <div className="row" style={{ gap: 14 }}>
        <ScoreDial score={ev && ev.type ? ev.threat_score : null} severity={ev && ev.type ? ev.severity! : 'normal'} size={60} />
        <div>
          {ev && ev.type ? (
            <>
              <SeverityBadge s={ev.severity!} />
              <div style={{ marginTop: 6, fontWeight: 550 }}>{ru.alertType[ev.type]}</div>
            </>
          ) : (
            <>
              <SeverityBadge s="normal" />
              <div className="muted small" style={{ marginTop: 6 }}>правила не сработали</div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

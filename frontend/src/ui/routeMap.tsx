import { useEffect, useState } from 'react';
import type { Alert, RouteSummary, Severity } from '../api/types';
import { ru } from '../i18n/ru';
import { AIRPORT_XY, BORDERS, COAST, COUNTRIES, GRATICULE, MAP_H, MAP_LABELS, MAP_W, ROUTE_PATHS } from './basemap.generated';
import { fmt } from './common';

type Status = Severity | 'normal';
const RANK: Record<Status, number> = { high: 4, medium: 3, low: 2, opportunity: 1, normal: 0 };

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
  useEffect(() => {
    const m = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!m) return;
    const on = () => setReduced(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return reduced;
}

// Swept-wing airliner silhouette, nose along +x (so rotate="auto" follows the path).
const AIRCRAFT =
  'M11,0 C11,-.9 10,-1.3 8.6,-1.3 L3.2,-1.3 L-2.2,-8.6 L-4.1,-8.6 L-1.1,-1.3 L-6.4,-1.3 L-8.4,-4.1 L-9.8,-4.1 L-8.7,-.9 ' +
  'L-9.6,0 L-8.7,.9 L-9.8,4.1 L-8.4,4.1 L-6.4,1.3 L-1.1,1.3 L-4.1,8.6 L-2.2,8.6 L3.2,1.3 L8.6,1.3 C10,1.3 11,.9 11,0 Z';

const statusText = (r: RouteSummary) =>
  r.status === 'normal' ? 'Сигналов нет' : r.status === 'opportunity' ? 'Возможность для HY' : `${ru.severity[r.status]} · ${r.max_threat_score}/100`;

/**
 * Geographic overview of the monitored network (Natural Earth 1:110m, pre-projected at build time).
 * Lines are schematic great-circle connections from Tashkent, coloured by the status the source reports.
 * The aircraft is a visual cue for the highest-priority open route, not a tracked aircraft.
 */
export function RouteMap({
  routes,
  alerts,
  focusRoute,
  nameOf,
  onOpen,
}: {
  routes: RouteSummary[];
  alerts: Alert[];
  focusRoute?: string | null;
  nameOf: (code: string) => string;
  onOpen: (routeId: string) => void;
}) {
  const reduced = useReducedMotion();
  const [hover, setHover] = useState<string | null>(null);
  const hub = AIRPORT_XY.TAS;
  const drawn = routes
    .map((r) => {
      const [o, d] = r.route_id.split('-');
      return o === 'TAS' && AIRPORT_XY[d] && ROUTE_PATHS[d] ? { r, code: d, p: AIRPORT_XY[d], d: ROUTE_PATHS[d] } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => RANK[a.r.status] - RANK[b.r.status]);
  const hidden = routes.length - drawn.length;
  const focus = drawn.find((x) => x.r.route_id === focusRoute);
  const selectedId = hover ?? focusRoute ?? null;
  const sel = routes.find((r) => r.route_id === selectedId);
  const routeAlerts = sel ? alerts.filter((a) => a.route_id === sel.route_id) : [];
  const selAlert = [...routeAlerts].sort((a, b) => Number(b.status === 'new') - Number(a.status === 'new') || b.threat_score - a.threat_score)[0];

  return (
    <div className="geo-map">
      <div className="geo-stage">
        <svg viewBox={`0 0 ${MAP_W} ${MAP_H}`} role="img" aria-label="Географическая карта маршрутов HY из Ташкента с отмеченными сигналами">
          <rect width={MAP_W} height={MAP_H} className="geo-ocean" />
          <path d={GRATICULE} className="geo-graticule" />
          <g className="geo-land">
            {COUNTRIES.map((c) => (
              <path key={c.id} d={c.d} />
            ))}
          </g>
          <path d={BORDERS} className="geo-borders" />
          <path d={COAST} className="geo-coast" />
          <g aria-hidden>
            {MAP_LABELS.map((l) => (
              <text key={l.name} x={l.at[0]} y={l.at[1]} className={`geo-label geo-label-${l.kind}`} textAnchor="middle">
                {l.name}
              </text>
            ))}
          </g>

          {drawn.map(({ r, code, p, d }) => {
            const active = r.status !== 'normal';
            const right = p[0] >= hub[0];
            return (
              <g
                key={r.route_id}
                className={`geo-route st-${r.status} ${active ? 'is-active' : ''} ${r.route_id === selectedId ? 'is-sel' : ''}`}
                role="link"
                tabIndex={0}
                aria-label={`${r.route_id} ${r.city_name}: ${statusText(r)}. Открыть маршрут`}
                onMouseEnter={() => setHover(r.route_id)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(r.route_id)}
                onBlur={() => setHover(null)}
                onClick={() => onOpen(r.route_id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onOpen(r.route_id);
                  }
                }}
              >
                <path d={d} className="geo-hit" />
                <path d={d} className="geo-line" />
                <circle cx={p[0]} cy={p[1]} r={active ? 4.4 : 3.2} className="geo-node" />
                <text x={p[0] + (right ? 8 : -8)} y={p[1] + 4} textAnchor={right ? 'start' : 'end'} className="geo-code">
                  {code}
                </text>
              </g>
            );
          })}

          {focus && (
            <g className="geo-aircraft" aria-hidden>
              {reduced ? (
                <path
                  d={AIRCRAFT}
                  transform={`translate(${(hub[0] + focus.p[0]) / 2},${(hub[1] + focus.p[1]) / 2}) rotate(${(Math.atan2(focus.p[1] - hub[1], focus.p[0] - hub[0]) * 180) / Math.PI}) scale(.85)`}
                />
              ) : (
                <g>
                  <animateMotion dur="14s" repeatCount="indefinite" rotate="auto" path={focus.d} calcMode="paced" />
                  <path d={AIRCRAFT} transform="scale(.85)" />
                </g>
              )}
            </g>
          )}

          <g className="geo-hub" aria-hidden>
            <circle cx={hub[0]} cy={hub[1]} r={9} className="geo-hub-ring" />
            <circle cx={hub[0]} cy={hub[1]} r={4.5} className="geo-hub-core" />
            <text x={hub[0] + 11} y={hub[1] + 17} className="geo-hub-code">TAS</text>
          </g>
        </svg>
        <div className="geo-note">Визуализация маршрутов · не отслеживание самолётов в реальном времени</div>
      </div>

      <aside className="geo-panel" aria-live="polite">
        {sel ? (
          <>
            <div className="geo-panel-k">{hover ? 'Маршрут' : 'В фокусе'}</div>
            <div className="geo-panel-title">
              <span className="iata">{sel.route_id}</span> <span className="muted">{sel.city_name}</span>
            </div>
            <div className={`geo-panel-status st-${sel.status}`}>{statusText(sel)}</div>
            {selAlert && (
              <div className="geo-panel-row">
                {nameOf(selAlert.airline_code)} · {ru.alertType[selAlert.type].toLowerCase()}
              </div>
            )}
            <dl className="geo-panel-dl">
              <dt>Рейсов в неделю, HY / конкуренты</dt>
              <dd>
                {sel.hy_flights_per_week ?? '—'} / {sel.competitor_flights_per_week ?? '—'}
              </dd>
              <dt>Доля HY в запланированных креслах</dt>
              <dd>{sel.hy_capacity_share_pct == null ? '—' : `${fmt.num(sel.hy_capacity_share_pct, 1)}%`}</dd>
              <dt>Мин. объявленный тариф, HY / конкуренты</dt>
              <dd>
                {fmt.usd(sel.hy_min_fare_usd)} / {fmt.usd(sel.lowest_competitor_fare_usd)}
              </dd>
            </dl>
            <a href={`#/route/${sel.route_id}`} className="geo-panel-link">
              Открыть анализ маршрута
            </a>
          </>
        ) : (
          <div className="muted small">Наведите на маршрут, чтобы увидеть показатели.</div>
        )}
        <div className="geo-legend">
          <span><i className="k k-high" />высокий</span>
          <span><i className="k k-medium" />средний</span>
          <span><i className="k k-opportunity" />возможность</span>
          <span><i className="k k-normal" />без сигнала</span>
        </div>
        <div className="geo-src">
          Линии — схематичные ортодромии из Ташкента, не фактические траектории. MOW — московский рынок в целом.
          Карта: Natural Earth 1:110m.{hidden > 0 ? ` ${hidden} маршр. без координат не показаны.` : ''}
        </div>
      </aside>
    </div>
  );
}

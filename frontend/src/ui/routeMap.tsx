import { useEffect, useState } from 'react';
import type { RouteSummary, Severity } from '../api/types';
import { ru } from '../i18n/ru';

/** Airport coordinates (lon, lat) for the monitored network. Routes to other airports are listed, not drawn. */
const AIRPORTS: Record<string, [number, number]> = {
  TAS: [69.28, 41.26],
  MOW: [37.41, 55.97],
  LED: [30.26, 59.8],
  IST: [28.81, 40.98],
  DXB: [55.36, 25.25],
  JED: [39.16, 21.68],
  DEL: [77.1, 28.56],
  ALA: [77.04, 43.35],
  ICN: [126.45, 37.46],
};

const W = 805;
const H = 380;
// Equirectangular with a latitude stretch (~1/cos 40°): readable, honest positions, no GIS dependency.
const proj = ([lon, lat]: [number, number]): [number, number] => [127 + (lon - 24) * 6.1, 22 + (63 - lat) * 7.6];

type Status = Severity | 'normal';
const RANK: Record<Status, number> = { high: 4, medium: 3, low: 2, opportunity: 1, normal: 0 };

function arc(a: [number, number], b: [number, number]) {
  const [mx, my] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const len = Math.hypot(dx, dy);
  let [nx, ny] = [-dy / len, dx / len];
  if (ny > 0) [nx, ny] = [-nx, -ny]; // always bow "north", like a great-circle route on a flat map
  const k = len * 0.2;
  const c: [number, number] = [mx + nx * k, my + ny * k];
  return { d: `M${a[0]},${a[1]} Q${c[0]},${c[1]} ${b[0]},${b[1]}`, c };
}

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

const PLANE = 'M7,0 L3,-1.1 L-1,-6.5 L-3,-6.5 L-1,-1.1 L-5.5,-1.1 L-7,-3.2 L-8.4,-3.2 L-7.6,0 L-8.4,3.2 L-7,3.2 L-5.5,1.1 L-1,1.1 L-3,6.5 L-1,6.5 L3,1.1 Z';

/**
 * Stylised route network from Tashkent. Colour = status of the route's top signal as reported by the
 * source; the aircraft marks the highest-priority open threat route. Clicking a route opens its page.
 */
export function RouteMap({ routes, focusRoute, onOpen }: { routes: RouteSummary[]; focusRoute?: string | null; onOpen: (routeId: string) => void }) {
  const reduced = useReducedMotion();
  const hub = proj(AIRPORTS.TAS);
  const drawn = routes
    .map((r) => {
      const [o, d] = r.route_id.split('-');
      const p = o === 'TAS' && AIRPORTS[d] ? proj(AIRPORTS[d]) : null;
      return p ? { r, code: d, p, ...arc(hub, p) } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => RANK[a.r.status] - RANK[b.r.status]); // signals drawn on top
  const hidden = routes.length - drawn.length;
  const focus = drawn.find((x) => x.r.route_id === focusRoute);

  const meridians = Array.from({ length: 11 }, (_, i) => 30 + i * 10);
  const parallels = [20, 30, 40, 50, 60];

  return (
    <div className="route-map">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Карта маршрутов HY из Ташкента с отмеченными сигналами">
        <defs>
          <pattern id="rm-dots" width="12" height="12" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r=".9" className="rm-dot" />
          </pattern>
          <radialGradient id="rm-hub-glow">
            <stop offset="0" className="rm-glow-a" />
            <stop offset="1" className="rm-glow-b" />
          </radialGradient>
        </defs>
        <rect width={W} height={H} fill="url(#rm-dots)" />
        <g className="rm-grid">
          {meridians.map((lon) => {
            const x = proj([lon, 0])[0];
            return <line key={`m${lon}`} x1={x} x2={x} y1={0} y2={H} />;
          })}
          {parallels.map((lat) => {
            const y = proj([0, lat])[1];
            return (
              <g key={`p${lat}`}>
                <line x1={0} x2={W} y1={y} y2={y} />
                <text x={6} y={y - 4} className="rm-grid-label">{lat}°N</text>
              </g>
            );
          })}
        </g>
        <circle cx={hub[0]} cy={hub[1]} r={46} fill="url(#rm-hub-glow)" />

        {drawn.map(({ r, code, p, d }, i) => {
          const active = r.status !== 'normal';
          const label = `${r.route_id} ${r.city_name}: ${r.status === 'normal' ? 'сигналов нет' : r.status === 'opportunity' ? 'возможность для HY' : `${ru.severity[r.status]}, приоритет ${r.max_threat_score}`}`;
          const right = p[0] >= hub[0];
          return (
            <g
              key={r.route_id}
              className={`rm-route rm-${r.status} ${active ? 'is-active' : ''} ${r.route_id === focusRoute ? 'is-focus' : ''}`}
              role="link"
              tabIndex={0}
              aria-label={label}
              onClick={() => onOpen(r.route_id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onOpen(r.route_id);
                }
              }}
            >
              <title>{label}</title>
              <path d={d} className="rm-hit" />
              <path d={d} className="rm-arc" pathLength={1} style={{ animationDelay: `${i * 60}ms` }} />
              {active && <circle cx={p[0]} cy={p[1]} r={11} className="rm-halo" />}
              <circle cx={p[0]} cy={p[1]} r={active ? 5 : 3.5} className="rm-node" />
              <text x={p[0] + (right ? 10 : -10)} y={p[1] - 5} textAnchor={right ? 'start' : 'end'} className="rm-code">
                {code}
              </text>
              <text x={p[0] + (right ? 10 : -10)} y={p[1] + 11} textAnchor={right ? 'start' : 'end'} className="rm-city">
                {r.city_name}
                {r.status === 'opportunity' ? ' · возм.' : active ? ` · ${r.max_threat_score}` : ''}
              </text>
            </g>
          );
        })}

        {focus && (
          <g className="rm-plane" aria-hidden>
            {reduced ? (
              <PlaneAt d={focus} t={0.58} />
            ) : (
              <path d={PLANE}>
                <animateMotion dur="11s" repeatCount="indefinite" rotate="auto" path={focus.d} keyPoints="0;1" keyTimes="0;1" calcMode="linear" />
              </path>
            )}
          </g>
        )}

        <g className="rm-hub">
          <circle cx={hub[0]} cy={hub[1]} r={13} className="rm-hub-ring" />
          <circle cx={hub[0]} cy={hub[1]} r={6.5} className="rm-hub-core" />
          <text x={hub[0] + 16} y={hub[1] + 22} className="rm-hub-code">TAS</text>
          <text x={hub[0] + 16} y={hub[1] + 39} className="rm-city">Ташкент · база HY</text>
        </g>
      </svg>
      <div className="rm-legend">
        <span><i className="rm-k rm-k-high" />высокий</span>
        <span><i className="rm-k rm-k-medium" />средний</span>
        <span><i className="rm-k rm-k-opportunity" />возможность для HY</span>
        <span><i className="rm-k rm-k-normal" />без сигнала</span>
        {focus && <span className="rm-legend-plane">✈ маршрут с наивысшим приоритетом</span>}
        {hidden > 0 && <span className="muted">· {hidden} маршр. без координат не показаны</span>}
      </div>
    </div>
  );
}

function PlaneAt({ d, t }: { d: { d: string; c: [number, number]; p: [number, number] }; t: number }) {
  // Point and tangent of the quadratic Bézier hub → c → p at parameter t (static fallback for reduced motion).
  const [a] = d.d.slice(1).split(' ');
  const [ax, ay] = a.split(',').map(Number);
  const [cx, cy] = d.c;
  const [bx, by] = d.p;
  const u = 1 - t;
  const x = u * u * ax + 2 * u * t * cx + t * t * bx;
  const y = u * u * ay + 2 * u * t * cy + t * t * by;
  const tx = 2 * u * (cx - ax) + 2 * t * (bx - cx);
  const ty = 2 * u * (cy - ay) + 2 * t * (by - cy);
  return <path d={PLANE} transform={`translate(${x},${y}) rotate(${(Math.atan2(ty, tx) * 180) / Math.PI})`} />;
}

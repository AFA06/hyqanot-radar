import { CartesianGrid, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { HistoryPoint } from '../api/types';
import { airlineColor, fmt } from './common';

export type Field = 'flights_per_week' | 'min_fare_usd' | 'seats_per_week';

export function pivot(history: HistoryPoint[], field: Field) {
  const weeks = [...new Set(history.map((h) => h.week_start))].sort();
  return weeks.map((w) => {
    const row: Record<string, string | number | null> = { week: w };
    for (const h of history.filter((x) => x.week_start === w)) row[h.airline_code] = (h[field] as number | null | undefined) ?? null;
    return row;
  });
}

const shortWeek = (w: string) => {
  const d = new Date(w);
  return Number.isNaN(d.getTime()) ? w : d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
};

function Tip({ active, payload, label, unit, names }: { active?: boolean; payload?: { dataKey: string; value: number | null; color: string }[]; label?: string; unit: 'usd' | 'n'; names: Record<string, string> }) {
  if (!active || !payload?.length) return null;
  const rows = [...payload].sort((a, b) => (b.value ?? -1) - (a.value ?? -1));
  return (
    <div className="chart-tip">
      <div className="tt">Неделя с {fmt.date(label)}</div>
      {rows.map((p) => (
        <div className="tr" key={p.dataKey}>
          <span>
            <i style={{ background: p.color }} />
            {names[p.dataKey] ?? p.dataKey}
          </span>
          <b>{p.value == null ? 'нет данных' : unit === 'usd' ? fmt.usd(p.value) : fmt.num(p.value)}</b>
        </div>
      ))}
    </div>
  );
}

export function Legend({ airlines, names }: { airlines: string[]; names: Record<string, string> }) {
  return (
    <div className="legend">
      {airlines.map((a) => (
        <span key={a}>
          <i className={a === 'HY' ? 'hy' : ''} style={{ background: airlineColor(a) }} />
          {names[a] ?? a}
        </span>
      ))}
    </div>
  );
}

/**
 * Weekly history per airline. The last week (the one detection compares against the 4 before it)
 * is shaded so the reader sees which observation triggered the signal.
 */
export function TrendChart({
  history,
  field,
  airlines,
  names,
  height = 220,
  emphasize,
}: {
  history: HistoryPoint[];
  field: Field;
  airlines: string[];
  names: Record<string, string>;
  height?: number;
  emphasize?: string;
}) {
  const data = pivot(history, field);
  const last = data[data.length - 1]?.week as string | undefined;
  const prev = data[data.length - 2]?.week as string | undefined;
  const unit = field === 'min_fare_usd' ? 'usd' : 'n';
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 12, left: -6, bottom: 0 }}>
        <CartesianGrid stroke="var(--grid)" vertical={false} />
        {last && prev && <ReferenceArea x1={prev} x2={last} fill="var(--accent)" fillOpacity={0.06} ifOverflow="extendDomain" />}
        <XAxis dataKey="week" tickFormatter={shortWeek} tick={{ fontSize: 11, fill: 'var(--muted)' }} axisLine={{ stroke: 'var(--border)' }} tickLine={false} minTickGap={18} />
        <YAxis
          tick={{ fontSize: 11, fill: 'var(--muted)' }}
          width={44}
          axisLine={false}
          tickLine={false}
          domain={unit === 'usd' ? ['auto', 'auto'] : [0, 'auto']}
          tickFormatter={(v: number) => (unit === 'usd' ? `$${v}` : String(v))}
          allowDecimals={false}
        />
        <Tooltip content={<Tip unit={unit} names={names} />} cursor={{ stroke: 'var(--border-strong)' }} isAnimationActive={false} />
        {airlines.map((a) => {
          const strong = a === 'HY' || a === emphasize;
          return (
            <Line
              key={a}
              dataKey={a}
              stroke={airlineColor(a)}
              strokeWidth={a === 'HY' ? 2.5 : strong ? 2.25 : 1.5}
              strokeOpacity={emphasize && !strong ? 0.45 : 1}
              dot={false}
              activeDot={{ r: 3.5, strokeWidth: 0 }}
              connectNulls={false}
              isAnimationActive={false}
            />
          );
        })}
      </LineChart>
    </ResponsiveContainer>
  );
}

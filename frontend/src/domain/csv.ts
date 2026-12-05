// CSV export of the synthetic market dataset for the manual-vs-assisted benchmark.
// Cells are quoted, and values starting with = + - @ are prefixed with ' so spreadsheets
// do not execute them as formulas (negative numbers are written as plain numbers).

import type { Dataset } from './dataset';

function cell(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : '';
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(header: string[], rows: unknown[][]): string {
  return [header, ...rows].map((r) => r.map(cell).join(',')).join('\n') + '\n';
}

/** Weekly schedule and lowest advertised fares: one row per route, airline and week. Empty = unknown. */
export function weeklyCsv(ds: Dataset): string {
  const name = (c: string) => ds.airlines.find((a) => a.code === c)?.name ?? c;
  const rows = [...ds.weekly]
    .sort((a, b) => a.route_id.localeCompare(b.route_id) || a.airline_code.localeCompare(b.airline_code) || a.week_start.localeCompare(b.week_start))
    .map((r) => [r.route_id, r.airline_code, name(r.airline_code), r.week_start, r.flights_per_week, r.aircraft_type, r.seats_per_week, r.min_fare_usd, r.source]);
  return toCsv(
    ['route_id', 'airline_code', 'airline_name', 'week_start', 'flights_per_week', 'aircraft_type', 'seats_per_week_assumed', 'min_advertised_fare_usd', 'source'],
    rows,
  );
}

export function eventsCsv(ds: Dataset): string {
  return toCsv(
    ['id', 'date', 'airline_code', 'route_id', 'type', 'title', 'summary', 'source_name', 'source_url'],
    ds.events.map((e) => [e.id, e.date, e.airline_code, e.route_id, e.type, e.title, e.summary, e.source_name, e.source_url]),
  );
}

export function downloadText(filename: string, text: string) {
  // BOM so Excel opens UTF-8 (Cyrillic) correctly.
  const blob = new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

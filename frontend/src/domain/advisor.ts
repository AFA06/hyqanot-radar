// OFFLINE fallback advisor (mode = "fallback"). Deterministic templates over stored facts only.
// It never invents numbers: every figure comes from an alert, event or route record.
// Imported text (event titles/summaries) is rendered as plain text, never as HTML.

import type { Alert, AskResponse, MarketEvent, RouteSummary } from '../api/types';

interface Facts {
  alerts: Alert[];
  events: MarketEvent[];
  routes: RouteSummary[];
  airlineName: (code: string) => string;
}

const ALIASES: Record<string, string[]> = {
  'TAS-MOW': ['mow', 'moscow', 'москв'],
  'TAS-LED': ['led', 'petersburg', 'петербург'],
  'TAS-IST': ['ist', 'istanbul', 'стамбул'],
  'TAS-DXB': ['dxb', 'dubai', 'дубай', 'дубаи'],
  'TAS-ALA': ['ala', 'almaty', 'алмат'],
  'TAS-ICN': ['icn', 'seoul', 'сеул'],
  'TAS-DEL': ['del', 'delhi', 'дели'],
  'TAS-JED': ['jed', 'jeddah', 'джидд'],
};

export function detectRoute(question: string, routes: RouteSummary[]): string | null {
  const q = question.toLowerCase();
  for (const r of routes) {
    if (q.includes(r.route_id.toLowerCase())) return r.route_id;
    const aliases = ALIASES[r.route_id] ?? [r.city_name.toLowerCase()];
    if (aliases.some((a) => q.includes(a))) return r.route_id;
  }
  return null;
}

export function detectAlertId(question: string): number | null {
  const m = question.match(/(?:сигнал|alert)\s*#?\s*(\d+)/i);
  return m ? Number(m[1]) : null;
}

const v = (x: number | null | undefined, unit = '') => (x == null ? 'нет данных' : `${x}${unit}`);

export function alertBrief(a: Alert, f: Facts): string {
  const m = a.metrics;
  const name = f.airlineName(a.airline_code);
  const lines: string[] = [];
  lines.push(`СИГНАЛ #${a.id} · ${a.route_id} · ${name} · ${a.type} · индикатор приоритета ${a.threat_score}/100 (${a.severity})`);
  lines.push('');
  lines.push('ФАКТЫ (из данных):');
  if (m.flights_before !== undefined || m.flights_after !== undefined)
    lines.push(`• Рейсов в неделю: ${v(m.flights_before)} → ${v(m.flights_after)}${m.flights_change_pct == null ? '' : ` (${m.flights_change_pct > 0 ? '+' : ''}${m.flights_change_pct}%)`}`);
  if (m.fare_after_usd != null)
    lines.push(`• Минимальный объявленный тариф, USD: ${v(m.fare_before_usd)} → ${v(m.fare_after_usd)}${m.fare_change_pct == null ? '' : ` (${m.fare_change_pct > 0 ? '+' : ''}${m.fare_change_pct}%)`}`);
  if (m.hy_capacity_share_before_pct != null)
    lines.push(`• Доля HY в запланированных креслах (среди отслеживаемых перевозчиков): ${v(m.hy_capacity_share_before_pct, '%')} → ${v(m.hy_capacity_share_after_pct, '%')}`);
  const evs = f.events.filter((e) => e.route_id === a.route_id && e.airline_code === a.airline_code);
  for (const e of evs) lines.push(`• Событие ${e.date}: ${e.title} (источник: ${e.source_name})`);
  lines.push('');
  lines.push('ГИПОТЕЗЫ (требуют проверки):');
  if (a.type === 'capacity_cut')
    lines.push(`• Сокращение у ${name} может освободить спрос, который HY способна обслужить.`);
  else
    lines.push(`• Дополнительные кресла и/или более низкий объявленный тариф ${name} могут усилить давление на продажи HY.`);
  lines.push('');
  lines.push('ЧЕГО НЕ ХВАТАЕТ:');
  lines.push('• Фактические продажи, загрузка и выручка HY — в демо-данных отсутствуют; влияние на пассажиров и доход неизвестно.');
  lines.push('• Условия тарифов (багаж, возврат, обмен) не сопоставлены; минимальные объявленные тарифы не эквивалентны.');
  if (m.flights_change_pct === null && m.flights_before === 0)
    lines.push('• Процент роста от нулевой базы не определён; используется правило для нового перевозчика.');
  lines.push('');
  lines.push('ПРЕДЛАГАЕМЫЕ ШАГИ:');
  lines.push(`• ${a.recommendation}`);
  lines.push('');
  lines.push('Ответ сформирован офлайн-шаблоном (не LLM). Данные синтетические.');
  return lines.join('\n');
}

export function fallbackAnswer(question: string, f: Facts): AskResponse {
  const alertId = detectAlertId(question);
  const alert = alertId !== null ? f.alerts.find((a) => a.id === alertId) : undefined;
  if (alert) {
    const evs = f.events.filter((e) => e.route_id === alert.route_id && e.airline_code === alert.airline_code);
    return {
      answer: alertBrief(alert, f),
      facts_used: [{ type: 'alert', id: alert.id }, ...evs.map((e) => ({ type: 'event', id: e.id }))],
      mode: 'fallback',
    };
  }

  const routeId = detectRoute(question, f.routes);
  if (routeId) {
    const route = f.routes.find((r) => r.route_id === routeId)!;
    const alerts = f.alerts.filter((a) => a.route_id === routeId);
    const events = f.events.filter((e) => e.route_id === routeId);
    const lines = [
      `${routeId} (${route.city_name}), последняя неделя данных:`,
      `• HY: ${v(route.hy_flights_per_week)} рейсов/нед., минимальный объявленный тариф $${v(route.hy_min_fare_usd)}.`,
      `• Конкуренты: ${v(route.competitor_flights_per_week)} рейсов/нед., самый низкий объявленный тариф $${v(route.lowest_competitor_fare_usd)}.`,
      `• Доля HY в запланированных креслах: ${v(route.hy_capacity_share_pct, '%')} (не доля пассажиров).`,
    ];
    if (alerts.length) {
      lines.push('', 'Сигналы:');
      for (const a of alerts) lines.push(`• #${a.id} ${f.airlineName(a.airline_code)}: ${a.explanation}`);
    } else lines.push('', 'Сигналов по маршруту нет.');
    if (events.length) {
      lines.push('', 'События:');
      for (const e of events) lines.push(`• ${e.date}: ${e.title}`);
    }
    lines.push('', 'Ответ сформирован офлайн-шаблоном (не LLM). Данные синтетические.');
    return {
      answer: lines.join('\n'),
      facts_used: [
        { type: 'route', id: routeId },
        ...alerts.map((a) => ({ type: 'alert', id: a.id })),
        ...events.map((e) => ({ type: 'event', id: e.id })),
      ],
      mode: 'fallback',
    };
  }

  const open = f.alerts.filter((a) => a.status === 'new');
  const lines = [
    'Маршрут или сигнал в вопросе не распознан. Офлайн-режим отвечает только по данным системы.',
    '',
    `Открытых сигналов: ${open.length}.`,
    ...open.map((a) => `• #${a.id} ${a.route_id} · ${f.airlineName(a.airline_code)} · ${a.severity} · ${a.threat_score}/100`),
    '',
    'Уточните маршрут (например, «Что происходит на Tashkent–Moscow?») или номер сигнала.',
  ];
  return { answer: lines.join('\n'), facts_used: open.map((a) => ({ type: 'alert', id: a.id })), mode: 'fallback' };
}

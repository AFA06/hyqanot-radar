// Deterministic OFFLINE text templates (no LLM). Used in mock mode and as the
// "fallback" advisor. Uses only numbers present in the metrics; never invents values.

import type { AlertMetrics, AlertType, Severity } from '../api/types';

interface Ctx {
  airline: string;
  route: string;
  city: string;
}

const n = (x: number | null | undefined, suffix = '') => (x == null ? 'нет данных' : `${x}${suffix}`);
const signed = (x: number | null | undefined) => (x == null ? 'н/д' : x > 0 ? `+${x}` : `${x}`);

export function explain(type: AlertType, m: AlertMetrics, c: Ctx): string {
  const share =
    m.hy_capacity_share_before_pct != null && m.hy_capacity_share_after_pct != null
      ? ` Доля HY в запланированных креслах среди отслеживаемых перевозчиков: ${m.hy_capacity_share_before_pct}% → ${m.hy_capacity_share_after_pct}% (это не доля пассажиров).`
      : ' Долю запланированных кресел рассчитать нельзя: нет данных о вместимости.';
  const fare =
    m.fare_change_pct != null
      ? ` Минимальный объявленный тариф: $${n(m.fare_before_usd)} → $${n(m.fare_after_usd)} (${signed(m.fare_change_pct)}%); условия тарифов не сопоставлены.`
      : m.fare_after_usd != null
        ? ` Минимальный объявленный тариф: $${m.fare_after_usd}; базового значения для сравнения нет.`
        : '';
  switch (type) {
    case 'new_entrant':
      return `${c.airline} выходит на маршрут ${c.route}: было 0 рейсов в неделю, стало ${n(m.flights_after)}. Процент изменения от нулевой базы не рассчитывается.${fare}${share}`;
    case 'capacity_increase':
      return `${c.airline} увеличил частоту на ${c.route}: ${n(m.flights_before)} → ${n(m.flights_after)} рейсов в неделю (${signed(m.flights_change_pct)}% к среднему за 4 недели).${fare}${share}`;
    case 'capacity_cut':
      return `${c.airline} сократил частоту на ${c.route}: ${n(m.flights_before)} → ${n(m.flights_after)} рейсов в неделю (${signed(m.flights_change_pct)}% к среднему за 4 недели).${fare}${share}`;
    case 'price_drop':
      return `${c.airline} снизил минимальный объявленный тариф на ${c.route}.${fare}${share}`;
  }
}

export function recommend(type: AlertType, severity: Severity, c: Ctx): string {
  const base = 'Решение принимает аналитик; система не меняет тарифы и расписание автоматически.';
  switch (type) {
    case 'capacity_cut':
      return `Проверить, сохраняется ли спрос на ${c.route} после сокращения у ${c.airline}, и оценить возможность для HY (загрузка, тарифы на освободившиеся даты). ${base}`;
    case 'new_entrant':
      return `Подтвердить данные о запуске ${c.airline} (даты, тип ВС, условия промо-тарифов), сравнить условия тарифов и отслеживать бронирования HY на ${c.route} в период старта. ${base}`;
    case 'capacity_increase':
    case 'price_drop':
      return `${severity === 'high' ? 'Приоритетно проверить' : 'Проверить'} динамику продаж и загрузки HY на ${c.route}; сравнить условия тарифов (багаж, возврат) с ${c.airline}; передать в отдел управления доходами для оценки ответа. ${base}`;
  }
}

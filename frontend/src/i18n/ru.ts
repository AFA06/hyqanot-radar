// Russian UI strings. Route and airline names stay in English (team plan, section 8).
// To add Uzbek/English: create uz.ts / en.ts with the same shape and switch the export in index.ts.

import type { AlertStatus, AlertType, EventType, Severity } from '../api/types';

export const ru = {
  product: 'HYQANOT RADAR',
  tagline: 'Советник по реакции на действия конкурентов',
  syntheticBadge: 'Демо-данные — синтетические',
  nav: {
    overview: 'Обзор рынка',
    alerts: 'Сигналы и решения',
    scenario: 'Сценарий события',
    ask: 'Спросить AI',
    settings: 'Данные и настройки',
  },
  mode: {
    mock: 'Режим: локальная симуляция',
    connected: 'Режим: бэкенд',
  },
  severity: {
    high: 'Высокий',
    medium: 'Средний',
    low: 'Низкий',
    opportunity: 'Возможность',
    normal: 'Нет сигнала',
  } satisfies Record<Severity | 'normal', string>,
  alertType: {
    capacity_increase: 'Рост частоты',
    price_drop: 'Снижение тарифа',
    new_entrant: 'Новый перевозчик',
    capacity_cut: 'Сокращение частоты',
  } satisfies Record<AlertType, string>,
  status: {
    new: 'Ожидает решения',
    accepted: 'Принято к проработке',
    ignored: 'Отклонено',
  } satisfies Record<AlertStatus, string>,
  eventType: {
    new_route: 'Новый маршрут',
    frequency_change: 'Изменение частоты',
    promo: 'Промо',
    news: 'Новость',
  } satisfies Record<EventType, string>,
  labels: {
    threatScore: 'Индикатор приоритета',
    threatScoreHint: 'Настраиваемый индикатор 0–100 для очередности проверки. Не вероятность и не финансовый прогноз.',
    capacityShare: 'Доля HY в запланированных креслах',
    capacityShareHint: 'Среди отслеживаемых перевозчиков на маршруте, по расписанию. Не доля пассажиров.',
    minFare: 'Мин. объявленный тариф',
    minFareHint: 'Минимальный объявленный тариф в одну сторону, USD. Условия (багаж, возврат) не сопоставлены.',
  },
};

export type Strings = typeof ru;

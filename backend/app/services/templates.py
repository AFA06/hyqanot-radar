"""Deterministic Russian text for alerts (no LLM). Port of frontend/src/domain/templates.ts.

Uses only numbers present in the metrics; never invents values.
"""

from __future__ import annotations

from app.core.numbers import clean

BASE = "Решение принимает аналитик; система не меняет тарифы и расписание автоматически."


def fmt(x, suffix: str = "") -> str:
    return "нет данных" if x is None else f"{clean(x)}{suffix}"


def signed(x) -> str:
    if x is None:
        return "н/д"
    return f"+{clean(x)}" if x > 0 else f"{clean(x)}"


def explain(kind: str, m: dict, airline: str, route: str) -> str:
    sb, sa = m["hy_capacity_share_before_pct"], m["hy_capacity_share_after_pct"]
    if sb is not None and sa is not None:
        share = (f" Доля HY в запланированных креслах среди отслеживаемых перевозчиков: "
                 f"{clean(sb)}% → {clean(sa)}% (это не доля пассажиров).")
    else:
        share = " Долю запланированных кресел рассчитать нельзя: нет данных о вместимости."
    if m["fare_change_pct"] is not None:
        fare = (f" Минимальный объявленный тариф: ${fmt(m['fare_before_usd'])} → ${fmt(m['fare_after_usd'])} "
                f"({signed(m['fare_change_pct'])}%); условия тарифов не сопоставлены.")
    elif m["fare_after_usd"] is not None:
        fare = f" Минимальный объявленный тариф: ${clean(m['fare_after_usd'])}; базового значения для сравнения нет."
    else:
        fare = ""
    fb, fa, fp = fmt(m["flights_before"]), fmt(m["flights_after"]), signed(m["flights_change_pct"])
    if kind == "new_entrant":
        head = (f"{airline} выходит на маршрут {route}: было 0 рейсов в неделю, стало {fa}. "
                f"Процент изменения от нулевой базы не рассчитывается.")
    elif kind == "capacity_increase":
        head = f"{airline} увеличил частоту на {route}: {fb} → {fa} рейсов в неделю ({fp}% к среднему за 4 недели)."
    elif kind == "capacity_cut":
        head = f"{airline} сократил частоту на {route}: {fb} → {fa} рейсов в неделю ({fp}% к среднему за 4 недели)."
    else:  # price_drop
        head = f"{airline} снизил минимальный объявленный тариф на {route}."
    return head + fare + share


def recommend(kind: str, severity: str, airline: str, route: str) -> str:
    if kind == "capacity_cut":
        return (f"Проверить, сохраняется ли спрос на {route} после сокращения у {airline}, и оценить возможность "
                f"для HY (загрузка, тарифы на освободившиеся даты). {BASE}")
    if kind == "new_entrant":
        return (f"Подтвердить данные о запуске {airline} (даты, тип ВС, условия промо-тарифов), сравнить условия "
                f"тарифов и отслеживать бронирования HY на {route} в период старта. {BASE}")
    lead = "Приоритетно проверить" if severity == "high" else "Проверить"
    return (f"{lead} динамику продаж и загрузки HY на {route}; сравнить условия тарифов (багаж, возврат) с "
            f"{airline}; передать в отдел управления доходами для оценки ответа. {BASE}")

import { describe, expect, it } from 'vitest';
import { parseAnswer } from './answer';

const LLM = `ФАКТЫ (из данных):
• Aeroflot: 14 → 18 рейсов в неделю (+28.6 %).
ГИПОТЕЗЫ (требуют проверки):
• Снижение тарифа может усилить давление.
ЧЕГО НЕ ХВАТАЕТ:
• Продажи HY.
ПРЕДЛАГАЕМЫЕ ШАГИ:
• Сравнить условия тарифов.

Синтетические данные.`;

describe('parseAnswer', () => {
  it('splits the four Russian sections and keeps the closing note', () => {
    const p = parseAnswer(LLM)!;
    expect(p.sections.map((s) => s.kind)).toEqual(['facts', 'hypotheses', 'missing', 'steps']);
    expect(p.sections[0].lines).toEqual(['• Aeroflot: 14 → 18 рейсов в неделю (+28.6 %).']);
    expect(p.tail).toEqual(['Синтетические данные.']);
  });

  it('keeps the template preface line', () => {
    const p = parseAnswer('СИГНАЛ #1 · TAS-MOW · индикатор 72/100\n\n' + LLM)!;
    expect(p.preface).toEqual(['СИГНАЛ #1 · TAS-MOW · индикатор 72/100']);
  });

  it('returns null for free text so it is shown unchanged', () => {
    expect(parseAnswer('Нет данных по этому вопросу.')).toBeNull();
  });
});

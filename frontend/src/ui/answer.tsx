import { CircleHelp, Database, Lightbulb, ListChecks } from 'lucide-react';
import type { ComponentType } from 'react';

type SectionKind = 'facts' | 'hypotheses' | 'missing' | 'steps';
const HEADINGS: { kind: SectionKind; re: RegExp; icon: ComponentType<{ size?: number }> }[] = [
  { kind: 'facts', re: /^(факты|facts|faktlar)(?!\p{L})/iu, icon: Database },
  { kind: 'hypotheses', re: /^(гипотезы|hypotheses|gipotezalar|farazlar)(?!\p{L})/iu, icon: Lightbulb },
  { kind: 'missing', re: /^(чего не хватает|what is missing|missing|yetishmayotgan)/iu, icon: CircleHelp },
  { kind: 'steps', re: /^(предлагаемые шаги|suggested steps|next steps|taklif etilgan qadamlar|keyingi qadamlar)/iu, icon: ListChecks },
];

interface Section {
  kind: SectionKind;
  title: string;
  lines: string[];
}

/** Splits an advisor answer into its sections. Returns null when the text has no known headings. */
export function parseAnswer(text: string): { preface: string[]; sections: Section[]; tail: string[] } | null {
  const lines = text.split('\n').map((l) => l.trim());
  const preface: string[] = [];
  const sections: Section[] = [];
  for (const raw of lines) {
    if (!raw) continue;
    const clean = raw.replace(/^#+\s*/, '').replace(/\*\*/g, '');
    const h = HEADINGS.find((x) => x.re.test(clean) && clean.length < 60 && /:\s*$|\)\s*:?$/.test(clean));
    if (h) {
      sections.push({ kind: h.kind, title: clean.replace(/:\s*$/, ''), lines: [] });
      continue;
    }
    if (sections.length) sections[sections.length - 1].lines.push(clean);
    else preface.push(clean);
  }
  if (sections.length < 2) return null;
  // Lines after the last bullet of the last section that are not bullets are a closing note.
  const last = sections[sections.length - 1];
  const tail: string[] = [];
  while (last.lines.length && !/^[•\-–*]/.test(last.lines[last.lines.length - 1])) tail.unshift(last.lines.pop()!);
  return { preface, sections, tail };
}

const bullet = (l: string) => l.replace(/^[•\-–*]\s*/, '');

export function AnswerView({ text }: { text: string }) {
  const parsed = parseAnswer(text);
  if (!parsed) return <pre className="brief-text" style={{ padding: '12px 16px' }}>{text}</pre>;
  return (
    <div className="answer">
      {parsed.preface.length > 0 && <div className="answer-sec"><p className="muted small">{parsed.preface.join('\n')}</p></div>}
      {parsed.sections.map((s) => {
        const Icon = HEADINGS.find((h) => h.kind === s.kind)!.icon;
        const bullets = s.lines.every((l) => /^[•\-–*]/.test(l));
        return (
          <section key={`${s.kind}-${s.title}`} className={`answer-sec sec-${s.kind}`}>
            <h4>
              <Icon size={14} /> {s.title}
            </h4>
            {bullets ? (
              <ul>
                {s.lines.map((l) => (
                  <li key={l}>{bullet(l)}</li>
                ))}
              </ul>
            ) : (
              <p>{s.lines.join('\n')}</p>
            )}
          </section>
        );
      })}
      {parsed.tail.length > 0 && <div className="answer-tail">{parsed.tail.join(' ')}</div>}
    </div>
  );
}

export function ModeBadge({ mode }: { mode: 'llm' | 'fallback' }) {
  return (
    <span className={`badge ${mode === 'llm' ? 'mode-llm' : 'mode-fallback'}`} title={mode === 'llm' ? 'Текст написан языковой моделью; все числа проверены по базе' : 'Детерминированный шаблон по фактам из базы, без языковой модели'}>
      {mode === 'llm' ? 'Ответ LLM' : 'Офлайн-шаблон (не LLM)'}
    </span>
  );
}

export function FactsUsed({ facts }: { facts: { type: string; id: number | string }[] }) {
  const label: Record<string, string> = { alert: 'сигнал', event: 'событие', route: 'маршрут', airline: 'перевозчик' };
  return (
    <>
      <span>Использованные факты:</span>
      {facts.length === 0 ? <span>не указаны</span> : facts.map((f) => <span key={`${f.type}-${f.id}`} className="chip">{label[f.type] ?? f.type} {typeof f.id === 'number' ? `#${f.id}` : f.id}</span>)}
    </>
  );
}

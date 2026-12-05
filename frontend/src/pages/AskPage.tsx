import { Send } from 'lucide-react';
import { useState } from 'react';
import type { AskResponse } from '../api/types';
import { useApp } from '../state/app';
import { Card, Note } from '../ui/common';

const SUGGESTIONS = [
  'Что делают конкуренты на Tashkent–Moscow?',
  'Что изменилось на Tashkent–Dubai?',
  'Есть ли возможности на Tashkent–Istanbul?',
];

export function AskPage() {
  const { client, mode } = useApp();
  const [q, setQ] = useState('');
  const [history, setHistory] = useState<{ id: number; question: string; r: AskResponse }[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function ask(question: string) {
    const text = question.trim();
    if (!text) return setError('Введите вопрос');
    if (text.length > 500) return setError('Вопрос: не более 500 символов');
    setLoading(true);
    setError(null);
    try {
      const r = await client.ask({ question: text });
      setHistory((h) => [{ id: (h[0]?.id ?? 0) + 1, question: text, r }, ...h]);
      setQ('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Спросить AI</h1>
          <p className="muted">
            Дополнительный инструмент. Основной сценарий — бриф по конкретному сигналу на его странице. Ответы строятся только по фактам из базы.
          </p>
        </div>
      </div>
      <Card>
        <form
          className="ask"
          onSubmit={(e) => {
            e.preventDefault();
            ask(q);
          }}
        >
          <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={500} placeholder="Например: что делают конкуренты на Tashkent–Moscow?" />
          <button className="btn btn-primary" disabled={loading}>
            <Send size={14} /> {loading ? 'Отправка…' : 'Спросить'}
          </button>
        </form>
        <div className="row wrap">
          {SUGGESTIONS.map((s) => (
            <button key={s} className="btn btn-sm" onClick={() => ask(s)} disabled={loading}>
              {s}
            </button>
          ))}
        </div>
        {mode === 'mock' && <Note>Режим локальной симуляции: отвечает офлайн-шаблон (не LLM). LLM доступен только через бэкенд.</Note>}
        {error && <Note tone="warn">{error}</Note>}
      </Card>
      {history.map(({ id, question, r }) => (
        <Card
          key={id}
          title={question}
          actions={<span className={`badge ${r.mode === 'llm' ? 'mode-llm' : 'mode-fallback'}`}>{r.mode === 'llm' ? 'Ответ LLM' : 'Офлайн-шаблон (не LLM)'}</span>}
        >
          <pre className="brief-text">{r.answer}</pre>
          <div className="muted small">Использованные факты: {r.facts_used.map((f) => `${f.type} #${f.id}`).join(', ') || 'не указаны'}</div>
        </Card>
      ))}
    </div>
  );
}

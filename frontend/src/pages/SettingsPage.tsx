import { Download, RotateCcw } from 'lucide-react';
import { useShell } from '../state/shell';
import { downloadText, eventsCsv, weeklyCsv } from '../domain/csv';
import { useState } from 'react';
import { PUBLIC_DEMO, useApp, useLoad } from '../state/app';
import { Card, Note, fmt } from '../ui/common';

const SECTIONS: [string, string][] = [
  ['set-source', 'Источник и демо'],
  ['set-bench', 'Бенчмарк'],
  ['set-look', 'Оформление'],
  ['set-security', 'Безопасность'],
];

export function SettingsPage() {
  const { mode, setMode, apiBaseUrl, mock, resetDemo } = useApp();
  const shell = useShell();
  const summary = useLoad((c) => c.getSummary());
  const [done, setDone] = useState(false);
  const [bench, setBench] = useState({ ops: '', manual: '', assisted: '' });
  const n = (s: string) => (s.trim() === '' ? null : Number(s));
  const ops = n(bench.ops);
  const manual = n(bench.manual);
  const assisted = n(bench.assisted);
  const benchValid = [ops, manual, assisted].every((x) => x !== null && Number.isFinite(x) && x >= 0);
  const hours = benchValid ? (ops! * (manual! - assisted!)) / 60 : null;

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Данные и настройки</h1>
          <p>Источник и актуальность данных, подключение, управление демонстрацией и оформление.</p>
        </div>
      </div>
      <div className="settings">
      <nav className="settings-nav" aria-label="Разделы настроек">
        {SECTIONS.map(([id, label]) => (
          <button key={id} className="linklike" style={{ textDecoration: 'none', padding: '6px 10px', color: 'var(--text-2)' }} onClick={() => document.getElementById(id)?.scrollIntoView({ block: 'start' })}>
            {label}
          </button>
        ))}
      </nav>
      <div className="stack">
      <div className="grid-2 setting-section" id="set-source">
        <Card title="Источник данных">
          <div className="form">
            <label className="radio">
              <input type="radio" checked={mode === 'mock'} onChange={() => setMode('mock')} />
              <span>
                <strong>Локальная симуляция</strong> — синтетические данные вычисляются в браузере (фиксированный seed), сеть не используется.
              </span>
            </label>
            <label className="radio">
              <input type="radio" checked={mode === 'connected'} disabled={PUBLIC_DEMO} onChange={() => setMode('connected')} />
              <span>
                <strong>Сервер аналитики</strong> — {apiBaseUrl}. При ошибке сервера приложение показывает ошибку и не подставляет
                синтетические данные.
              </span>
            </label>
            {PUBLIC_DEMO && (
              <Note>
                Публичная демо-версия (GitHub Pages): работает только локальная симуляция на синтетических данных, без сервера и без LLM.
                Интегрированная версия с сервером запускается локально.
              </Note>
            )}
            <dl>
              <dt>data_mode</dt>
              <dd>{summary.data?.data_mode ?? (summary.error ? 'ошибка' : '…')}</dd>
              <dt>Данные на</dt>
              <dd>{fmt.dateTime(summary.data?.last_updated)}</dd>
            </dl>
            {summary.error && <Note tone="warn">{summary.error}</Note>}
          </div>
        </Card>

        <Card title="Сброс демонстрации">
          {mock ? (
            <div className="form">
              <p>Восстанавливает исходный синтетический набор: решения, применённые сценарии, параметры формулы и сохранённые брифы сбрасываются.</p>
              <button
                className="btn btn-primary"
                onClick={() => {
                  resetDemo();
                  setDone(true);
                }}
              >
                <RotateCcw size={14} /> Сбросить демо
              </button>
              {done && <Note>Исходные данные восстановлены.</Note>}
            </div>
          ) : (
            <Note>В режиме сервера исходные демо-данные восстанавливаются на сервере при перезапуске демонстрации.</Note>
          )}
        </Card>
      </div>

      <div className="setting-section" id="set-bench">
      <Card title="Измерение эффекта (заполняется по результатам замеров)">
        <p className="muted">
          Формула организаторов: операций в месяц × (время вручную − время с HYQANOT RADAR) = часов в месяц. Значения не заполнены заранее: их нужно
          измерить на одном и том же наборе событий (см. frontend/docs/BENCHMARK.md).
        </p>
        <div className="form-grid">
          <label>
            Операций в месяц
            <input type="number" min={0} value={bench.ops} onChange={(e) => setBench({ ...bench, ops: e.target.value })} />
          </label>
          <label>
            Время вручную, мин
            <input type="number" min={0} value={bench.manual} onChange={(e) => setBench({ ...bench, manual: e.target.value })} />
          </label>
          <label>
            Время с системой (включая проверку), мин
            <input type="number" min={0} value={bench.assisted} onChange={(e) => setBench({ ...bench, assisted: e.target.value })} />
          </label>
        </div>
        <div className="bench-result">
          {hours === null ? (
            <span className="muted">Введите измеренные значения.</span>
          ) : (
            <>
              <strong>{fmt.num(hours, 1)} ч/мес.</strong> <span className="muted">— расчёт по введённым замерам, не проверенный результат.</span>
            </>
          )}
        </div>
      </Card>

      </div>
      <Card title="Датасет для бенчмарка (синтетический)">
        <p className="muted">
          Исходный синтетический набор (seed фиксирован, без применённых сценариев): 12 недель расписания и минимальных объявленных тарифов
          по 8 маршрутам и 5 событий. Используется для ручного анализа (вариант A) в протоколе frontend/docs/BENCHMARK.md. Пустая ячейка = неизвестно.
        </p>
        {mock ? (
          <div className="row">
            <button className="btn" onClick={() => downloadText('hyqanot-radar-weekly-synthetic.csv', weeklyCsv(mock.baseDataset()))}>
              <Download size={14} /> Расписание и тарифы (CSV)
            </button>
            <button className="btn" onClick={() => downloadText('hyqanot-radar-events-synthetic.csv', eventsCsv(mock.baseDataset()))}>
              <Download size={14} /> События (CSV)
            </button>
          </div>
        ) : (
          <Note>Доступно в режиме локальной симуляции. Файлы также лежат в репозитории: frontend/benchmark/.</Note>
        )}
      </Card>

      <div className="setting-section" id="set-look">
        <Card title="Оформление">
          {shell ? (
            <div className="stack" style={{ gap: 10 }}>
              <label className="row" style={{ gap: 8 }}>
                <input type="checkbox" checked={shell.theme === 'dark'} onChange={shell.toggleTheme} /> Тёмная тема
              </label>
              <label className="row" style={{ gap: 8 }}>
                <input type="checkbox" checked={shell.collapsed} onChange={shell.toggleCollapsed} /> Компактная панель навигации
              </label>
              <span className="muted small">Те же настройки, что и кнопки в верхней панели и внизу навигации. Сохраняются в этом браузере.</span>
            </div>
          ) : null}
        </Card>
      </div>
      <div className="setting-section" id="set-security">
      <Card title="Безопасность и данные">
        <ul className="plain">
          <li>Все данные демо — синтетические. Реальные данные Uzbekistan Airways не используются.</li>
          <li>Ключи LLM и поставщиков данных хранятся только на сервере; в браузере ключей нет.</li>
          <li>Тексты событий отображаются как обычный текст, не исполняются как HTML.</li>
          <li>Промышленный сбор данных — только через разрешённые API, лицензированные фиды или допустимые источники, без обхода ограничений сайтов.</li>
          <li>HYQANOT RADAR рассматривается как возможное дополнение к существующим инструментам (например, RateGain AirGain), а не их замена.</li>
        </ul>
      </Card>
      </div>
      </div>
      </div>
    </div>
  );
}

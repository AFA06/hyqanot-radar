import { Bell, LayoutDashboard, MessageSquareText, Moon, RotateCcw, Settings, SlidersHorizontal, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ru } from './i18n/ru';
import { PUBLIC_DEMO, useApp, useLoad } from './state/app';
import { SyntheticBadge, fmt } from './ui/common';
import { Overview } from './pages/Overview';
import { RoutePage } from './pages/RoutePage';
import { AlertPage } from './pages/AlertPage';
import { AlertsPage } from './pages/AlertsPage';
import { ScenarioPage } from './pages/ScenarioPage';
import { AskPage } from './pages/AskPage';
import { SettingsPage } from './pages/SettingsPage';
import { ReportPage } from './pages/ReportPage';

const NAV = [
  { path: '', label: ru.nav.overview, icon: LayoutDashboard },
  { path: 'alerts', label: ru.nav.alerts, icon: Bell },
  { path: 'scenario', label: ru.nav.scenario, icon: SlidersHorizontal },
  { path: 'ask', label: ru.nav.ask, icon: MessageSquareText },
  { path: 'settings', label: ru.nav.settings, icon: Settings },
];

function useTheme() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => (localStorage.getItem('hyqanot-radar:theme') as 'dark') || 'light');
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('hyqanot-radar:theme', theme);
  }, [theme]);
  return [theme, () => setTheme((t) => (t === 'light' ? 'dark' : 'light'))] as const;
}

function Page() {
  const { route } = useApp();
  const [head, arg] = route;
  switch (head) {
    case undefined:
    case '':
      return <Overview />;
    case 'route':
      return <RoutePage routeId={arg ?? ''} />;
    case 'alert':
      return <AlertPage alertId={Number(arg)} />;
    case 'alerts':
      return <AlertsPage />;
    case 'scenario':
      return <ScenarioPage />;
    case 'ask':
      return <AskPage />;
    case 'settings':
      return <SettingsPage />;
    case 'report':
      return <ReportPage alertId={Number(arg)} />;
    default:
      return (
        <div className="state state-empty">
          Страница не найдена. <a href="#/">Вернуться к обзору</a>
        </div>
      );
  }
}

export default function App() {
  const { route, mode, mock, resetDemo, apiBaseUrl } = useApp();
  const [theme, toggleTheme] = useTheme();
  const summary = useLoad((c) => c.getSummary());
  const isReport = route[0] === 'report';
  const active = route[0] === 'route' ? '' : route[0] === 'alert' ? 'alerts' : (route[0] ?? '');

  if (isReport) return <Page />;

  const openTotal = summary.data
    ? Object.values(summary.data.open_alerts).reduce((a, b) => a + (b ?? 0), 0)
    : null;

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">HQ</div>
          <div>
            <div className="brand-name">{ru.product}</div>
            <div className="brand-sub">{ru.tagline}</div>
          </div>
        </div>
        <nav>
          {NAV.map(({ path, label, icon: Icon }) => (
            <a key={path} href={`#/${path}`} className={`nav-item ${active === path ? 'active' : ''}`}>
              <Icon size={16} />
              <span>{label}</span>
              {path === 'alerts' && openTotal ? <span className="nav-count">{openTotal}</span> : null}
            </a>
          ))}
        </nav>
        <div className="sidebar-foot">
          <div>Задача №5 · Uzbekistan Airways</div>
          <div>Команда HYQANOT · AI Ideathon 2026</div>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <SyntheticBadge />
          <span className={`badge mode-${mode}`} title={mode === 'connected' ? apiBaseUrl : 'Данные вычисляются в браузере, сеть не используется'}>
            {mode === 'mock' ? `${ru.mode.mock}${PUBLIC_DEMO ? ' · публичное демо, без бэкенда и LLM' : ''}` : `${ru.mode.connected} · ${apiBaseUrl}`}
          </span>
          {summary.error && mode === 'connected' && <span className="badge sev-high">Бэкенд недоступен</span>}
          <span className="topbar-meta">
            Данные на: <strong>{summary.data ? fmt.dateTime(summary.data.last_updated) : '—'}</strong>
          </span>
          <div className="topbar-actions">
            {mock && (
              <button
                className="btn btn-ghost"
                onClick={resetDemo}
                title="Восстановить исходные синтетические данные: решения, сценарии и настройки будут сброшены"
              >
                <RotateCcw size={14} /> Сбросить демо
              </button>
            )}
            <button className="btn btn-ghost icon" onClick={toggleTheme} title="Тема оформления" aria-label="Тема оформления">
              {theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
            </button>
          </div>
        </header>
        <main className="content">
          <Page />
        </main>
      </div>
    </div>
  );
}

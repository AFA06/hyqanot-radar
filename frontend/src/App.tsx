import { Bell, ChevronRight, LayoutDashboard, Moon, PanelLeftClose, PanelLeftOpen, RotateCcw, Settings, SlidersHorizontal, Sparkles, Sun } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type ComponentType } from 'react';
import { ru } from './i18n/ru';
import { PUBLIC_DEMO, useApp, useLoad } from './state/app';
import { SyntheticBadge, fmt } from './ui/common';
import { RadarMark, Wordmark } from './ui/brand';
import { Overview } from './pages/Overview';
import { RoutePage } from './pages/RoutePage';
import { SignalsWorkspace } from './pages/AlertsPage';
import { ScenarioPage } from './pages/ScenarioPage';
import { AskPage } from './pages/AskPage';
import { SettingsPage } from './pages/SettingsPage';
import { ShellContext } from './state/shell';
import { ReportPage } from './pages/ReportPage';

type NavItem = { path: string; label: string; icon: ComponentType<{ size?: number }> };
const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: 'Мониторинг',
    items: [
      { path: '', label: ru.nav.overview, icon: LayoutDashboard },
      { path: 'alerts', label: ru.nav.alerts, icon: Bell },
    ],
  },
  {
    group: 'Анализ',
    items: [
      { path: 'ask', label: ru.nav.ask, icon: Sparkles },
      { path: 'scenario', label: ru.nav.scenario, icon: SlidersHorizontal },
    ],
  },
  { group: 'Система', items: [{ path: 'settings', label: ru.nav.settings, icon: Settings }] },
];

const COLLAPSE_KEY = 'hyqanot-radar:sidebar-collapsed';

function useTheme() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => (localStorage.getItem('hyqanot-radar:theme') as 'dark') || 'light');
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('hyqanot-radar:theme', theme);
  }, [theme]);
  const toggle = useCallback(() => setTheme((t) => (t === 'light' ? 'dark' : 'light')), []);
  return [theme, toggle] as const;
}

function useCollapsed() {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === '1');
  useEffect(() => {
    localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0');
  }, [collapsed]);
  const toggle = useCallback(() => setCollapsed((c) => !c), []);
  return [collapsed, toggle] as const;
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
      return <SignalsWorkspace selectedId={Number(arg)} />;
    case 'alerts':
      return <SignalsWorkspace selectedId={null} />;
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
          Страница не найдена. <a href="#/">Открыть обзор рынка</a>
        </div>
      );
  }
}

function crumbsFor(route: string[]): { label: string; href?: string }[] {
  const [head, arg] = route;
  switch (head) {
    case 'route':
      return [{ label: ru.nav.overview, href: '#/' }, { label: `Маршрут ${arg ?? ''}` }];
    case 'alert':
      return [{ label: ru.nav.alerts, href: '#/alerts' }, { label: `Сигнал #${arg ?? ''}` }];
    case 'alerts':
      return [{ label: ru.nav.alerts }];
    case 'scenario':
      return [{ label: ru.nav.scenario }];
    case 'ask':
      return [{ label: ru.nav.ask }];
    case 'settings':
      return [{ label: ru.nav.settings }];
    default:
      return [{ label: ru.nav.overview }];
  }
}

export default function App() {
  const { route, mode, mock, resetDemo } = useApp();
  const [theme, toggleTheme] = useTheme();
  const [collapsed, toggleCollapsed] = useCollapsed();
  const shell = useMemo(() => ({ theme, toggleTheme, collapsed, toggleCollapsed }), [theme, toggleTheme, collapsed, toggleCollapsed]);
  const summary = useLoad((c) => c.getSummary());
  const isReport = route[0] === 'report';
  const active = route[0] === 'route' ? '' : route[0] === 'alert' ? 'alerts' : (route[0] ?? '');

  if (isReport) return <Page />;

  const openTotal = summary.data ? Object.values(summary.data.open_alerts).reduce((a, b) => a + (b ?? 0), 0) : null;
  const crumbs = crumbsFor(route);
  const conn =
    mode === 'mock'
      ? { cls: 'local', text: PUBLIC_DEMO ? 'Локальная симуляция · публичное демо' : 'Локальная симуляция', title: 'Данные вычисляются в браузере, сеть не используется' }
      : summary.error
        ? { cls: 'err', text: 'Сервер недоступен', title: summary.error }
        : summary.data
          ? { cls: 'ok', text: 'Сервер подключён', title: 'Данные загружаются с сервера аналитики. Адрес — в разделе «Данные и настройки».' }
          : { cls: '', text: 'Подключение…', title: '' };

  return (
    <div className={`shell ${collapsed ? 'collapsed' : ''}`}>
      <aside className="sidebar" aria-label="Основная навигация">
        <a className="brand" href="#/" aria-label="HYQANOT RADAR — обзор рынка">
          <RadarMark size={30} />
          <span className="brand-text">
            <Wordmark />
            <span className="brand-sub">Конкурентная разведка</span>
          </span>
        </a>
        <nav>
          {NAV.map(({ group, items }) => (
            <div className="nav-group" key={group}>
              <div className="nav-label">{group}</div>
              {items.map(({ path, label, icon: Icon }) => (
                <a
                  key={path}
                  href={`#/${path}`}
                  className={`nav-item ${active === path ? 'active' : ''}`}
                  aria-current={active === path ? 'page' : undefined}
                  data-tip={label}
                >
                  <Icon size={16} />
                  <span className="nav-text">{label}</span>
                  {path === 'alerts' && openTotal ? (
                    <span className="nav-count" aria-label={`${openTotal} ожидают решения`}>
                      {openTotal}
                    </span>
                  ) : null}
                </a>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-foot">
          <div className="sidebar-foot-text">
            <strong>Коммерческий анализ</strong>
            <div>Партнёр задачи: Uzbekistan Airways</div>
            <div>Прототип · AI Ideathon 2026</div>
          </div>
        </div>
      </aside>
      <div className="main">
        <header className="topbar">
          <button
            className="btn btn-ghost icon icon-tip shell-toggle"
            onClick={toggleCollapsed}
            data-tip={collapsed ? 'Развернуть навигацию' : 'Свернуть навигацию'}
            aria-label={collapsed ? 'Развернуть панель навигации' : 'Свернуть панель навигации'}
            aria-expanded={!collapsed}
          >
            {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </button>
          <span className="topbar-sep" aria-hidden />
          <nav className="crumbs-bar" aria-label="Навигационная цепочка">
            {crumbs.map((c, i) => (
              <span key={c.label} className="row" style={{ gap: 6, minWidth: 0 }}>
                {i > 0 && <ChevronRight size={13} />}
                {c.href ? <a href={c.href}>{c.label}</a> : <span className="here">{c.label}</span>}
              </span>
            ))}
          </nav>
          <div className="topbar-status">
            <span className="hide-md">
              Данные на <strong className="tnum">{summary.data ? fmt.dateTime(summary.data.last_updated) : '—'}</strong>
            </span>
            <span className="sep hide-md" />
            <span className="conn" title={conn.title}>
              <span className={`dot ${conn.cls}`} />
              <span className="hide-sm">{conn.text}</span>
            </span>
            <span className="hide-sm">
              {summary.data && <SyntheticBadge mode={summary.data.data_mode} />}
            </span>
          </div>
          <div className="topbar-actions">
            {mock && (
              <button className="btn btn-ghost btn-sm" onClick={resetDemo} title="Восстановить исходные синтетические данные: решения, сценарии и настройки будут сброшены">
                <RotateCcw size={14} /> Сбросить демо
              </button>
            )}
            <button className="btn btn-ghost icon icon-tip" onClick={toggleTheme} data-tip={theme === 'light' ? 'Тёмная тема' : 'Светлая тема'} aria-label={theme === 'light' ? 'Включить тёмную тему' : 'Включить светлую тему'}>
              {theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
            </button>
          </div>
        </header>
        <main className="content" key={active === 'alerts' ? 'alerts' : route.join('/')}>
          <div className="page-enter">
            <ShellContext.Provider value={shell}>
              <Page />
            </ShellContext.Provider>
          </div>
        </main>
      </div>
    </div>
  );
}

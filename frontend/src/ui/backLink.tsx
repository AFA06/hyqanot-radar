import { ArrowLeft } from 'lucide-react';
import { PREV_KEY } from '../state/app';

const labelFor = (hash: string): string | null => {
  const [head, arg] = hash.replace(/^#\/?/, '').split('/');
  switch (head) {
    case '':
    case undefined:
      return 'Назад к обзору';
    case 'alerts':
    case 'alert':
      return 'Назад к сигналам';
    case 'route':
      return arg ? `Назад к маршруту ${decodeURIComponent(arg)}` : 'Назад к маршрутам';
    case 'ask':
      return 'Назад к AI-аналитику';
    case 'scenario':
      return 'Назад к сценарию';
    default:
      return null;
  }
};

/**
 * Contextual back link: returns to the page the analyst came from (browser history, so filters and
 * scroll are kept); when the page was opened directly it links to a sensible fallback instead.
 */
export function BackLink({ fallbackHref, fallbackLabel, exclude }: { fallbackHref: string; fallbackLabel: string; exclude?: (hash: string) => boolean }) {
  let prev: string | null = null;
  try {
    prev = sessionStorage.getItem(PREV_KEY);
  } catch {
    prev = null;
  }
  const usable = prev && prev !== window.location.hash && !(exclude?.(prev) ?? false) && labelFor(prev) && window.history.length > 1;
  if (usable) {
    return (
      <button type="button" className="back-link" onClick={() => window.history.back()}>
        <ArrowLeft size={14} /> {labelFor(prev!)}
      </button>
    );
  }
  return (
    <a className="back-link" href={fallbackHref}>
      <ArrowLeft size={14} /> {fallbackLabel}
    </a>
  );
}

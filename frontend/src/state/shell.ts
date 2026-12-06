import { createContext, useContext } from 'react';

/** Theme and sidebar state owned by the app shell, shared so Settings uses the same controls. */
export interface ShellState {
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  collapsed: boolean;
  toggleCollapsed: () => void;
}

export const ShellContext = createContext<ShellState | null>(null);

export const useShell = () => useContext(ShellContext);

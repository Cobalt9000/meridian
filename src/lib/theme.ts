import { useSyncExternalStore } from 'react';

export type Theme = 'dark' | 'light';

const THEME_KEY = 'meridian:theme';
const THEME_COLORS: Record<Theme, string> = {
  dark: '#070a0f',
  light: '#f4f7f9',
};

const listeners = new Set<() => void>();

function readStoredTheme(): Theme {
  try {
    return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

let current: Theme = readStoredTheme();

export function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  root.classList.toggle('light', theme === 'light');
  root.classList.toggle('dark', theme === 'dark');
  root.style.setProperty('color-scheme', theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', THEME_COLORS[theme]);
}

export function setTheme(theme: Theme): void {
  if (theme === current) return;
  current = theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Storage can be unavailable in private browsing; the theme still applies.
  }
  applyTheme(theme);
  for (const listener of listeners) listener();
}

export function toggleTheme(): void {
  setTheme(current === 'dark' ? 'light' : 'dark');
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): Theme {
  return current;
}

if (typeof window !== 'undefined') {
  // Keep other open tabs in sync when the theme changes in one of them.
  window.addEventListener('storage', (event) => {
    if (event.key !== THEME_KEY) return;
    const next: Theme = event.newValue === 'light' ? 'light' : 'dark';
    if (next === current) return;
    current = next;
    applyTheme(next);
    for (const listener of listeners) listener();
  });
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, getSnapshot, () => 'dark' as const);
}

/** Keep the document in sync with the stored theme after the app mounts. */
export function initTheme(): void {
  applyTheme(current);
}

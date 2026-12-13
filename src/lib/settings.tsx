import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { MotionConfig } from 'framer-motion';

export type ThemeChoice = 'system' | 'light' | 'dark';
export type MotionChoice = 'system' | 'reduce' | 'full';

export const THEME_KEY = 'quantum-explorer:theme';
export const MOTION_KEY = 'quantum-explorer:motion';

function read<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const v = localStorage.getItem(key) as T | null;
    return v && allowed.includes(v) ? v : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: string) {
  try {
    if (value === 'system') localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* storage may be blocked; the choice then lasts for this visit only */
  }
}

function media(query: string): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches;
}

/** Subscribe to a media query (e.g. the OS dark-mode setting). */
function useMedia(query: string): boolean {
  const [match, setMatch] = useState(() => media(query));
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(query);
    const on = () => setMatch(mq.matches);
    on();
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, [query]);
  return match;
}

/** Resolve a theme choice against the OS preference. */
export const resolveTheme = (choice: ThemeChoice, systemDark: boolean): 'light' | 'dark' => (choice === 'system' ? (systemDark ? 'dark' : 'light') : choice);

interface SettingsValue {
  theme: ThemeChoice;
  resolvedTheme: 'light' | 'dark';
  setTheme: (t: ThemeChoice) => void;
  /** Flip between light and dark (leaves "system" mode). */
  toggleTheme: () => void;
  motion: MotionChoice;
  reducedMotion: boolean;
  setMotion: (m: MotionChoice) => void;
}

const SettingsContext = createContext<SettingsValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeChoice>(() => read(THEME_KEY, ['system', 'light', 'dark'] as const, 'system'));
  const [motion, setMotionState] = useState<MotionChoice>(() => read(MOTION_KEY, ['system', 'reduce', 'full'] as const, 'system'));
  const systemDark = useMedia('(prefers-color-scheme: dark)');
  const systemReduce = useMedia('(prefers-reduced-motion: reduce)');
  const resolvedTheme = resolveTheme(theme, systemDark);
  const reducedMotion = motion === 'system' ? systemReduce : motion === 'reduce';

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', resolvedTheme === 'dark');
    root.style.colorScheme = resolvedTheme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolvedTheme === 'dark' ? '#17140f' : '#f3ece1');
  }, [resolvedTheme]);

  useEffect(() => {
    document.documentElement.classList.toggle('reduce-motion', motion === 'reduce');
  }, [motion]);

  const setTheme = useCallback((t: ThemeChoice) => {
    setThemeState(t);
    write(THEME_KEY, t);
  }, []);
  const toggleTheme = useCallback(() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark'), [resolvedTheme, setTheme]);
  const setMotion = useCallback((m: MotionChoice) => {
    setMotionState(m);
    write(MOTION_KEY, m);
  }, []);

  const value = useMemo(() => ({ theme, resolvedTheme, setTheme, toggleTheme, motion, reducedMotion, setMotion }), [theme, resolvedTheme, setTheme, toggleTheme, motion, reducedMotion, setMotion]);
  return (
    <SettingsContext.Provider value={value}>
      <MotionConfig reducedMotion={reducedMotion ? 'always' : 'never'}>{children}</MotionConfig>
    </SettingsContext.Provider>
  );
}

const FALLBACK: SettingsValue = {
  theme: 'light',
  resolvedTheme: 'light',
  setTheme: () => {},
  toggleTheme: () => {},
  motion: 'system',
  reducedMotion: false,
  setMotion: () => {},
};

/** Theme and motion settings. Works outside the provider (tests render lessons alone) with light/full-motion defaults. */
export function useSettings(): SettingsValue {
  return useContext(SettingsContext) ?? FALLBACK;
}

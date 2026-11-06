import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

export type BoardBackground = 'light' | 'dark' | 'custom';
export type AppTheme = 'dark' | 'light';
export type AppAccent = 'petrol' | 'blue' | 'gold';
export type InterfaceDensity = 'comfortable' | 'compact';
export type StartupBehavior = 'library' | 'last-document';

export interface Settings {
  english: boolean;
  boardBackground: BoardBackground;
  boardCustomColor: string;
  boardRuled: boolean;
  boardLineSpacing: number;
  boardLineColor: string;
  theme: AppTheme;
  accent: AppAccent;
  density: InterfaceDensity;
  fontScale: number;
  startupBehavior: StartupBehavior;
  confirmBeforeDelete: boolean;
}
interface Ctx extends Settings {
  setEnglish: (v: boolean) => void;
  setBoardBackground: (v: BoardBackground) => void;
  setValue: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
  t: (ar: string, en: string) => string;
}

const KEY = 'aew:settings';
export const DEFAULT_SETTINGS: Settings = {
  english: false,
  boardBackground: 'light',
  boardCustomColor: '#ffffff',
  boardRuled: false,
  boardLineSpacing: 32,
  boardLineColor: '#c4d5df',
  theme: 'dark',
  accent: 'petrol',
  density: 'comfortable',
  fontScale: 100,
  startupBehavior: 'library',
  confirmBeforeDelete: true,
};
const SettingsCtx = createContext<Ctx | null>(null);

export function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const saved = JSON.parse(raw);
    if (saved === null) return fallback;
    return typeof saved === 'object' && !Array.isArray(saved) ? { ...fallback, ...saved } : saved;
  } catch {
    return fallback;
  }
}
export function writeJSON(key: string, v: unknown) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage full or blocked */ }
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [s, setS] = useState<Settings>(() => {
    const saved = readJSON<Partial<Settings>>(KEY, DEFAULT_SETTINGS);
    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      english: saved.english === true,
      boardBackground: saved.boardBackground === 'dark' || saved.boardBackground === 'custom' ? saved.boardBackground : 'light',
      boardCustomColor: typeof saved.boardCustomColor === 'string' && /^#[0-9a-f]{6}$/i.test(saved.boardCustomColor)
        ? saved.boardCustomColor : DEFAULT_SETTINGS.boardCustomColor,
      boardRuled: saved.boardRuled === true,
      boardLineSpacing: Number.isFinite(saved.boardLineSpacing)
        ? Math.round(Math.max(12, Math.min(72, saved.boardLineSpacing!))) : DEFAULT_SETTINGS.boardLineSpacing,
      boardLineColor: typeof saved.boardLineColor === 'string' && /^#[0-9a-f]{6}$/i.test(saved.boardLineColor)
        ? saved.boardLineColor : DEFAULT_SETTINGS.boardLineColor,
      theme: saved.theme === 'light' ? 'light' : 'dark',
      accent: saved.accent === 'blue' || saved.accent === 'gold' ? saved.accent : 'petrol',
      density: saved.density === 'compact' ? 'compact' : 'comfortable',
      fontScale: Number.isFinite(saved.fontScale) ? Math.max(90, Math.min(110, saved.fontScale!)) : 100,
      startupBehavior: saved.startupBehavior === 'last-document' ? 'last-document' : 'library',
      confirmBeforeDelete: saved.confirmBeforeDelete !== false,
    };
  });
  useEffect(() => writeJSON(KEY, s), [s]);
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.aewTheme = s.theme;
    root.dataset.aewAccent = s.accent;
    root.dataset.aewDensity = s.density;
    root.classList.toggle('dark', s.theme === 'dark');
    root.style.fontSize = `${s.fontScale}%`;
  }, [s.theme, s.accent, s.density, s.fontScale]);
  const setEnglish = useCallback((english: boolean) => setS((p) => ({ ...p, english })), []);
  const setBoardBackground = useCallback((boardBackground: BoardBackground) => setS((p) => ({ ...p, boardBackground })), []);
  const setValue = useCallback(<K extends keyof Settings>(key: K, value: Settings[K]) => {
    setS((p) => ({ ...p, [key]: value }));
  }, []);
  const t = useCallback((ar: string, en: string) => (s.english ? `${ar} · ${en}` : ar), [s.english]);
  return <SettingsCtx.Provider value={{ ...s, setEnglish, setBoardBackground, setValue, t }}>{children}</SettingsCtx.Provider>;
}

export function useSettings() {
  const c = useContext(SettingsCtx);
  if (!c) throw new Error('SettingsProvider missing');
  return c;
}

/** Arabic label with optional secondary English line. */
export function L({ ar, en, inline = false, className }: { ar: string; en: string; inline?: boolean; className?: string }) {
  const { english } = useSettings();
  if (!english) return <span className={className}>{ar}</span>;
  return (
    <span className={`${className ?? ''} ${inline ? 'inline-flex items-baseline gap-1.5' : 'inline-flex flex-col leading-tight'}`}>
      <span>{ar}</span>
      <span dir="ltr" className="text-[0.72em] font-normal opacity-60 tracking-wide">{en}</span>
    </span>
  );
}

export function isTypingTarget(t: EventTarget | null) {
  const el = t as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

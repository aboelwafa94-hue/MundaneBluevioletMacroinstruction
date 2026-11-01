import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

export type BoardBackground = 'light' | 'dark';

interface Settings {
  english: boolean;
  boardBackground: BoardBackground;
}
interface Ctx extends Settings {
  setEnglish: (v: boolean) => void;
  setBoardBackground: (v: BoardBackground) => void;
  t: (ar: string, en: string) => string;
}

const KEY = 'aew:settings';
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
    const saved = readJSON<Partial<Settings>>(KEY, { english: false, boardBackground: 'light' });
    return { english: saved.english === true, boardBackground: saved.boardBackground === 'dark' ? 'dark' : 'light' };
  });
  useEffect(() => writeJSON(KEY, s), [s]);
  const setEnglish = useCallback((english: boolean) => setS((p) => ({ ...p, english })), []);
  const setBoardBackground = useCallback((boardBackground: BoardBackground) => setS((p) => ({ ...p, boardBackground })), []);
  const t = useCallback((ar: string, en: string) => (s.english ? `${ar} · ${en}` : ar), [s.english]);
  return <SettingsCtx.Provider value={{ ...s, setEnglish, setBoardBackground, t }}>{children}</SettingsCtx.Provider>;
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

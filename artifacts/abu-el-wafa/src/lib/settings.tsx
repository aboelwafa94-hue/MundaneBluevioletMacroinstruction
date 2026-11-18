import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  deleteStartupPortrait, deleteThemeWallpaper, getStartupPortrait, getThemeWallpaper,
  saveStartupPortrait, saveThemeWallpaper, type ThemeWallpaper,
} from './db';
import { applyAppLanguage, localizeText, normalizeAppLanguage } from './app-language';
import {
  DEFAULT_WHITEBOARD_DISPLAY, normalizeWhiteboardDisplaySettings,
  type WhiteboardDisplaySettings,
} from './whiteboard-state';

export type BoardBackground = 'light' | 'dark' | 'custom';
export type AppTheme = 'dark' | 'light';
export type AppAccent = 'petrol' | 'blue' | 'gold';
export type InterfaceDensity = 'comfortable' | 'compact';
export type StartupBehavior = 'library' | 'last-document';
export type { AppLanguage } from './app-language';
import type { AppLanguage } from './app-language';

export interface Settings {
  language: AppLanguage;
  english: boolean;
  boardBackground: BoardBackground;
  boardCustomColor: string;
  boardRuled: boolean;
  boardLineSpacing: number;
  boardLineColor: string;
  whiteboardDisplay: WhiteboardDisplaySettings;
  theme: AppTheme;
  themeWallpaperOverlay: Record<AppTheme, number>;
  startupCaptionAr: string;
  startupCaptionEn: string;
  accent: AppAccent;
  density: InterfaceDensity;
  fontScale: number;
  startupBehavior: StartupBehavior;
  confirmBeforeDelete: boolean;
}
interface Ctx extends Settings {
  setLanguage: (v: AppLanguage) => void;
  setEnglish: (v: boolean) => void;
  setBoardBackground: (v: BoardBackground) => void;
  themeWallpaperUrls: Record<AppTheme, string | null>;
  saveThemeWallpaper: (theme: ThemeWallpaper, blob: Blob) => Promise<void>;
  clearThemeWallpaper: (theme: ThemeWallpaper) => Promise<void>;
  startupPortraitUrl: string | null;
  saveStartupPortrait: (blob: Blob) => Promise<void>;
  clearStartupPortrait: () => Promise<void>;
  setValue: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
  t: (ar: string, en: string) => string;
}

const KEY = 'aew:settings';
export const DEFAULT_SETTINGS: Settings = {
  language: 'ar',
  english: false,
  boardBackground: 'light',
  boardCustomColor: '#ffffff',
  boardRuled: false,
  boardLineSpacing: 32,
  boardLineColor: '#c4d5df',
  whiteboardDisplay: { ...DEFAULT_WHITEBOARD_DISPLAY },
  theme: 'dark',
  themeWallpaperOverlay: { dark: 48, light: 58 },
  startupCaptionAr: 'مساحة هادئة للشرح، والقراءة، وإضافة الملاحظات على ملفاتك التعليمية.',
  startupCaptionEn: 'A focused workspace for teaching, reading, and annotating your study materials.',
  accent: 'petrol',
  density: 'comfortable',
  fontScale: 100,
  startupBehavior: 'library',
  confirmBeforeDelete: true,
};
function normalizeWallpaperOverlay(value: unknown, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.round(Math.max(0, Math.min(85, value)))
    : fallback;
}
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
    let persisted: Record<string, unknown> = {};
    try {
      const raw = localStorage.getItem(KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : {};
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) persisted = parsed as Record<string, unknown>;
    } catch { /* use the normalized defaults if stored preferences are unavailable */ }
    const persistedWhiteboard = persisted.whiteboardDisplay && typeof persisted.whiteboardDisplay === 'object'
      ? persisted.whiteboardDisplay as Record<string, unknown>
      : {};
    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      language: normalizeAppLanguage(saved.language),
      english: saved.english === true,
      boardBackground: saved.boardBackground === 'dark' || saved.boardBackground === 'custom' ? saved.boardBackground : 'light',
      boardCustomColor: typeof saved.boardCustomColor === 'string' && /^#[0-9a-f]{6}$/i.test(saved.boardCustomColor)
        ? saved.boardCustomColor : DEFAULT_SETTINGS.boardCustomColor,
      boardRuled: saved.boardRuled === true,
      boardLineSpacing: Number.isFinite(saved.boardLineSpacing)
        ? Math.round(Math.max(12, Math.min(72, saved.boardLineSpacing!))) : DEFAULT_SETTINGS.boardLineSpacing,
      boardLineColor: typeof saved.boardLineColor === 'string' && /^#[0-9a-f]{6}$/i.test(saved.boardLineColor)
        ? saved.boardLineColor : DEFAULT_SETTINGS.boardLineColor,
      whiteboardDisplay: normalizeWhiteboardDisplaySettings({
        ...(saved.whiteboardDisplay ?? DEFAULT_SETTINGS.whiteboardDisplay),
        ...(persistedWhiteboard.template == null && persisted.boardRuled === true ? { template: 'ruled' as const } : {}),
      }),
      theme: saved.theme === 'light' ? 'light' : 'dark',
      themeWallpaperOverlay: {
        dark: normalizeWallpaperOverlay(saved.themeWallpaperOverlay?.dark, DEFAULT_SETTINGS.themeWallpaperOverlay.dark),
        light: normalizeWallpaperOverlay(saved.themeWallpaperOverlay?.light, DEFAULT_SETTINGS.themeWallpaperOverlay.light),
      },
      startupCaptionAr: typeof saved.startupCaptionAr === 'string'
        ? saved.startupCaptionAr.slice(0, 180)
        : DEFAULT_SETTINGS.startupCaptionAr,
      startupCaptionEn: typeof saved.startupCaptionEn === 'string'
        ? saved.startupCaptionEn.slice(0, 180)
        : DEFAULT_SETTINGS.startupCaptionEn,
      accent: saved.accent === 'blue' || saved.accent === 'gold' ? saved.accent : 'petrol',
      density: saved.density === 'compact' ? 'compact' : 'comfortable',
      fontScale: Number.isFinite(saved.fontScale) ? Math.max(90, Math.min(110, saved.fontScale!)) : 100,
      startupBehavior: saved.startupBehavior === 'last-document' ? 'last-document' : 'library',
      confirmBeforeDelete: saved.confirmBeforeDelete !== false,
    };
  });
  const [themeWallpaperUrls, setThemeWallpaperUrls] = useState<Record<AppTheme, string | null>>({ dark: null, light: null });
  const wallpaperUrlsRef = useRef<Record<AppTheme, string | null>>({ dark: null, light: null });
  const wallpaperRequestRef = useRef<Record<AppTheme, number>>({ dark: 0, light: 0 });
  const [startupPortraitUrl, setStartupPortraitUrl] = useState<string | null>(null);
  const startupPortraitUrlRef = useRef<string | null>(null);
  const startupPortraitRequestRef = useRef(0);
  const replaceWallpaperUrl = useCallback((theme: AppTheme, nextUrl: string | null) => {
    const previousUrl = wallpaperUrlsRef.current[theme];
    if (previousUrl && previousUrl !== nextUrl) URL.revokeObjectURL(previousUrl);
    const next = { ...wallpaperUrlsRef.current, [theme]: nextUrl };
    wallpaperUrlsRef.current = next;
    setThemeWallpaperUrls(next);
  }, []);
  useEffect(() => {
    for (const theme of ['dark', 'light'] as const) {
      const requestId = ++wallpaperRequestRef.current[theme];
      void getThemeWallpaper(theme).then((blob) => {
        if (requestId !== wallpaperRequestRef.current[theme] || !blob) return;
        replaceWallpaperUrl(theme, URL.createObjectURL(blob));
      }).catch(() => {
        // A missing/unavailable wallpaper must not prevent the app from opening.
      });
    }
  }, [replaceWallpaperUrl]);
  const replaceStartupPortraitUrl = useCallback((nextUrl: string | null) => {
    const previousUrl = startupPortraitUrlRef.current;
    if (previousUrl && previousUrl !== nextUrl) URL.revokeObjectURL(previousUrl);
    startupPortraitUrlRef.current = nextUrl;
    setStartupPortraitUrl(nextUrl);
  }, []);
  useEffect(() => {
    const requestId = ++startupPortraitRequestRef.current;
    void getStartupPortrait().then((blob) => {
      if (requestId === startupPortraitRequestRef.current && blob) {
        replaceStartupPortraitUrl(URL.createObjectURL(blob));
      }
    }).catch(() => {
      // A missing or unavailable custom portrait must not delay startup.
    });
    return () => { startupPortraitRequestRef.current += 1; };
  }, [replaceStartupPortraitUrl]);
  useEffect(() => () => {
    for (const url of Object.values(wallpaperUrlsRef.current)) if (url) URL.revokeObjectURL(url);
    if (startupPortraitUrlRef.current) URL.revokeObjectURL(startupPortraitUrlRef.current);
    const root = document.documentElement;
    root.style.removeProperty('--aew-app-wallpaper');
    root.style.removeProperty('--aew-app-wallpaper-overlay');
    delete root.dataset.aewWallpaperActive;
  }, []);
  const persistThemeWallpaper = useCallback(async (theme: ThemeWallpaper, blob: Blob) => {
    const requestId = ++wallpaperRequestRef.current[theme];
    await saveThemeWallpaper(theme, blob);
    if (requestId === wallpaperRequestRef.current[theme]) {
      replaceWallpaperUrl(theme, URL.createObjectURL(blob));
    }
  }, [replaceWallpaperUrl]);
  const removeThemeWallpaper = useCallback(async (theme: ThemeWallpaper) => {
    const requestId = ++wallpaperRequestRef.current[theme];
    await deleteThemeWallpaper(theme);
    if (requestId === wallpaperRequestRef.current[theme]) replaceWallpaperUrl(theme, null);
  }, [replaceWallpaperUrl]);
  const persistStartupPortrait = useCallback(async (blob: Blob) => {
    const requestId = ++startupPortraitRequestRef.current;
    await saveStartupPortrait(blob);
    if (requestId === startupPortraitRequestRef.current) {
      replaceStartupPortraitUrl(URL.createObjectURL(blob));
    }
  }, [replaceStartupPortraitUrl]);
  const removeStartupPortrait = useCallback(async () => {
    const requestId = ++startupPortraitRequestRef.current;
    await deleteStartupPortrait();
    if (requestId === startupPortraitRequestRef.current) replaceStartupPortraitUrl(null);
  }, [replaceStartupPortraitUrl]);
  useEffect(() => writeJSON(KEY, s), [s]);
  useEffect(() => {
    const root = document.documentElement;
    applyAppLanguage(root, s.language);
    document.title = s.language === 'en' ? 'Abu El Wafa Studio · Study Workspace' : 'استوديو ابوالوفا · Abu El Wafa Studio';
    root.dataset.aewTheme = s.theme;
    root.dataset.aewAccent = s.accent;
    root.dataset.aewDensity = s.density;
    root.classList.toggle('dark', s.theme === 'dark');
    root.style.fontSize = `${s.fontScale}%`;
    const wallpaperUrl = themeWallpaperUrls[s.theme];
    const wallpaperOverlay = s.themeWallpaperOverlay[s.theme] / 100;
    root.style.setProperty('--aew-app-wallpaper', wallpaperUrl ? `url("${wallpaperUrl}")` : 'none');
    root.style.setProperty(
      '--aew-app-wallpaper-overlay',
      s.theme === 'dark' ? `rgba(7, 17, 29, ${wallpaperOverlay})` : `rgba(248, 246, 239, ${wallpaperOverlay})`,
    );
    root.dataset.aewWallpaperActive = wallpaperUrl ? 'true' : 'false';
  }, [s.language, s.theme, s.accent, s.density, s.fontScale, s.themeWallpaperOverlay, themeWallpaperUrls]);
  const setLanguage = useCallback((language: AppLanguage) => setS((p) => ({ ...p, language })), []);
  const setEnglish = useCallback((english: boolean) => setS((p) => ({ ...p, english })), []);
  const setBoardBackground = useCallback((boardBackground: BoardBackground) => setS((p) => ({ ...p, boardBackground })), []);
  const setValue = useCallback(<K extends keyof Settings>(key: K, value: Settings[K]) => {
    setS((p) => ({ ...p, [key]: value }));
  }, []);
  const t = useCallback((ar: string, en: string) => (
    localizeText(ar, en, s.language, s.english)
  ), [s.language, s.english]);
  return <SettingsCtx.Provider value={{
    ...s, setLanguage, setEnglish, setBoardBackground, setValue, t,
    themeWallpaperUrls, saveThemeWallpaper: persistThemeWallpaper, clearThemeWallpaper: removeThemeWallpaper,
    startupPortraitUrl, saveStartupPortrait: persistStartupPortrait, clearStartupPortrait: removeStartupPortrait,
  }}>{children}</SettingsCtx.Provider>;
}

export function useSettings() {
  const c = useContext(SettingsCtx);
  if (!c) throw new Error('SettingsProvider missing');
  return c;
}

/** Arabic label with optional secondary English line. */
export function L({ ar, en, inline = false, className }: { ar: string; en: string; inline?: boolean; className?: string }) {
  const { english, language } = useSettings();
  if (language === 'en') return <span className={className} lang="en">{en}</span>;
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

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  deleteStartupBackground, deleteStartupPortrait, deleteThemeWallpaper, getStartupBackground,
  getStartupPortrait, getThemeWallpaper, saveStartupBackground, saveStartupPortrait, saveThemeWallpaper,
  type ThemeWallpaper,
} from './db';
import { applyAppLanguage, localizeText, normalizeAppLanguage } from './app-language';
import {
  DEFAULT_WHITEBOARD_DISPLAY, normalizeWhiteboardCustomPresets, normalizeWhiteboardDisplaySettings,
  type WhiteboardCustomPreset, type WhiteboardDisplaySettings,
} from './whiteboard-state';
import {
  DEFAULT_STARTUP_PORTRAIT_ADJUSTMENTS, DEFAULT_STARTUP_PORTRAIT_OVERLAY,
  DEFAULT_THEME_SURFACE_COLORS, DEFAULT_WALLPAPER_ADJUSTMENTS, hexToHslChannels, hexToRgba,
  normalizeHexColor, normalizeThemeSurfaceColors, normalizeWallpaperAdjustments, readableForeground,
  type AppTheme, type ThemePreference, type ThemeSurfaceColors, type ThemeWallpaperAdjustments,
} from './theme-appearance';
import {
  findThemePalette, normalizeCustomThemePalettes,
  resolveThemePaletteRecord, THEME_PALETTE_CSS_VARIABLE_NAMES, themePaletteCssVariables,
  type ThemePaletteRecord,
} from './theme-palette-catalog';
import {
  createDefaultStartupSplashDesign, normalizeStartupSplashDesign, type StartupSplashDesign,
} from './startup-splash-design';

export type BoardBackground = 'light' | 'dark' | 'custom';
export type { AppTheme, ThemePreference, ThemeSurfaceColors, ThemeWallpaperAdjustments } from './theme-appearance';
export type AppAccent = 'petrol' | 'blue' | 'gold' | 'custom';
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
  boardLineOpacity: number;
  whiteboardDisplay: WhiteboardDisplaySettings;
  whiteboardCustomPresets: WhiteboardCustomPreset[];
  theme: AppTheme;
  themePreference: ThemePreference;
  themeSurfaceColors: Record<AppTheme, ThemeSurfaceColors>;
  themePaletteId: string | null;
  appliedThemePaletteSnapshot: ThemePaletteRecord | null;
  themePaletteFavoriteIds: string[];
  customThemePalettes: ThemePaletteRecord[];
  calculatorFollowsThemePalette: boolean;
  customAccentColor: string;
  themeWallpaperOverlay: Record<AppTheme, number>;
  themeWallpaperAdjustments: Record<AppTheme, ThemeWallpaperAdjustments>;
  startupPortraitAdjustments: ThemeWallpaperAdjustments;
  startupPortraitOverlay: number;
  startupCaptionAr: string;
  startupCaptionEn: string;
  startupSplashDesign: StartupSplashDesign;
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
  startupImagesLoaded: boolean;
  saveStartupPortrait: (blob: Blob) => Promise<void>;
  clearStartupPortrait: () => Promise<void>;
  startupBackgroundUrl: string | null;
  saveStartupBackground: (blob: Blob) => Promise<void>;
  clearStartupBackground: () => Promise<void>;
  setValue: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
  previewThemePaletteId: string | null;
  previewThemePalette: (id: string | null) => void;
  applyThemePalette: (id: string) => void;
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
  boardLineOpacity: 68,
  whiteboardDisplay: { ...DEFAULT_WHITEBOARD_DISPLAY },
  whiteboardCustomPresets: [],
  theme: 'dark',
  themePreference: 'dark',
  themeSurfaceColors: DEFAULT_THEME_SURFACE_COLORS,
  themePaletteId: null,
  appliedThemePaletteSnapshot: null,
  themePaletteFavoriteIds: [],
  customThemePalettes: [],
  calculatorFollowsThemePalette: true,
  customAccentColor: '#168b8b',
  themeWallpaperOverlay: { dark: 48, light: 58 },
  themeWallpaperAdjustments: DEFAULT_WALLPAPER_ADJUSTMENTS,
  startupPortraitAdjustments: DEFAULT_STARTUP_PORTRAIT_ADJUSTMENTS,
  startupPortraitOverlay: DEFAULT_STARTUP_PORTRAIT_OVERLAY,
  startupCaptionAr: 'مساحة هادئة للشرح، والقراءة، وإضافة الملاحظات على ملفاتك التعليمية.',
  startupCaptionEn: 'A focused workspace for teaching, reading, and annotating your study materials.',
  startupSplashDesign: createDefaultStartupSplashDesign('dark'),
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

// Keys whose stored value existed but could not be read on this load. The first
// save after such a read is the mount echo of the fallback, so it is skipped:
// a failed read can never write defaults over the user's stored preferences.
const unreadableKeys = new Set<string>();

export function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const saved = JSON.parse(raw);
    if (saved === null) return fallback;
    return typeof saved === 'object' && !Array.isArray(saved) ? { ...fallback, ...saved } : saved;
  } catch {
    unreadableKeys.add(key);
    return fallback;
  }
}
export function writeJSON(key: string, v: unknown) {
  if (unreadableKeys.has(key)) {
    unreadableKeys.delete(key);
    return;
  }
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage full or blocked */ }
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  // True when stored settings existed but could not be read. In that case the
  // first save is skipped, so a failed read can never persist defaults over the
  // user's own settings.
  const storedSettingsUnreadable = useRef(false);
  const [s, setS] = useState<Settings>(() => {
    const saved = readJSON<Partial<Settings>>(KEY, DEFAULT_SETTINGS);
    let persisted: Record<string, unknown> = {};
    try {
      const raw = localStorage.getItem(KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : {};
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) persisted = parsed as Record<string, unknown>;
    } catch {
      // Use the normalized defaults for this session, but remember that stored
      // preferences were there and unreadable so they are not overwritten.
      try {
        storedSettingsUnreadable.current = localStorage.getItem(KEY) !== null;
      } catch {
        // Storage itself is refusing reads; assume saved settings exist.
        storedSettingsUnreadable.current = true;
      }
    }
    const persistedWhiteboard = persisted.whiteboardDisplay && typeof persisted.whiteboardDisplay === 'object'
      ? persisted.whiteboardDisplay as Record<string, unknown>
      : {};
    const customThemePalettes = normalizeCustomThemePalettes(saved.customThemePalettes);
    const appliedThemePaletteSnapshot = normalizeCustomThemePalettes(
      saved.appliedThemePaletteSnapshot ? [saved.appliedThemePaletteSnapshot] : [],
    )[0] ?? null;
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
      boardLineOpacity: Number.isFinite(saved.boardLineOpacity)
        ? Math.round(Math.max(0, Math.min(100, saved.boardLineOpacity!))) : DEFAULT_SETTINGS.boardLineOpacity,
      whiteboardDisplay: normalizeWhiteboardDisplaySettings({
        ...(saved.whiteboardDisplay ?? DEFAULT_SETTINGS.whiteboardDisplay),
        ...(persistedWhiteboard.template == null && persisted.boardRuled === true ? { template: 'ruled' as const } : {}),
      }),
      whiteboardCustomPresets: normalizeWhiteboardCustomPresets(saved.whiteboardCustomPresets),
      theme: saved.theme === 'light' ? 'light' : 'dark',
      themePreference: saved.themePreference === 'light' || saved.themePreference === 'system'
        ? saved.themePreference
        : saved.themePreference === 'dark' ? 'dark' : saved.theme === 'light' ? 'light' : 'dark',
      themeSurfaceColors: {
        dark: normalizeThemeSurfaceColors(saved.themeSurfaceColors?.dark, 'dark'),
        light: normalizeThemeSurfaceColors(saved.themeSurfaceColors?.light, 'light'),
      },
      themePaletteId: typeof saved.themePaletteId === 'string'
        && findThemePalette(saved.themePaletteId, customThemePalettes)
        ? saved.themePaletteId
        : null,
      appliedThemePaletteSnapshot: appliedThemePaletteSnapshot?.id === saved.themePaletteId
        ? appliedThemePaletteSnapshot
        : null,
      themePaletteFavoriteIds: Array.isArray(saved.themePaletteFavoriteIds)
        ? [...new Set(saved.themePaletteFavoriteIds.filter((id): id is string => typeof id === 'string'))]
          .filter((id) => findThemePalette(id, customThemePalettes) !== undefined)
          .slice(0, 200)
        : [],
      customThemePalettes,
      calculatorFollowsThemePalette: saved.calculatorFollowsThemePalette !== false,
      customAccentColor: normalizeHexColor(saved.customAccentColor, DEFAULT_SETTINGS.customAccentColor),
      themeWallpaperOverlay: {
        dark: normalizeWallpaperOverlay(saved.themeWallpaperOverlay?.dark, DEFAULT_SETTINGS.themeWallpaperOverlay.dark),
        light: normalizeWallpaperOverlay(saved.themeWallpaperOverlay?.light, DEFAULT_SETTINGS.themeWallpaperOverlay.light),
      },
      themeWallpaperAdjustments: {
        dark: normalizeWallpaperAdjustments(saved.themeWallpaperAdjustments?.dark, 'dark'),
        light: normalizeWallpaperAdjustments(saved.themeWallpaperAdjustments?.light, 'light'),
      },
      startupPortraitAdjustments: normalizeWallpaperAdjustments({
        ...DEFAULT_STARTUP_PORTRAIT_ADJUSTMENTS,
        ...saved.startupPortraitAdjustments,
      }, 'dark'),
      startupPortraitOverlay: normalizeWallpaperOverlay(
        saved.startupPortraitOverlay,
        DEFAULT_STARTUP_PORTRAIT_OVERLAY,
      ),
      startupCaptionAr: typeof saved.startupCaptionAr === 'string'
        ? saved.startupCaptionAr.slice(0, 180)
        : DEFAULT_SETTINGS.startupCaptionAr,
      startupCaptionEn: typeof saved.startupCaptionEn === 'string'
        ? saved.startupCaptionEn.slice(0, 180)
        : DEFAULT_SETTINGS.startupCaptionEn,
      startupSplashDesign: normalizeStartupSplashDesign(saved.startupSplashDesign, {
        theme: saved.theme === 'light' ? 'light' : 'dark',
        captionAr: typeof saved.startupCaptionAr === 'string' ? saved.startupCaptionAr : DEFAULT_SETTINGS.startupCaptionAr,
        captionEn: typeof saved.startupCaptionEn === 'string' ? saved.startupCaptionEn : DEFAULT_SETTINGS.startupCaptionEn,
        portraitAdjustments: saved.startupPortraitAdjustments,
        portraitOverlay: saved.startupPortraitOverlay,
      }),
      accent: saved.accent === 'blue' || saved.accent === 'gold' || saved.accent === 'custom' ? saved.accent : 'petrol',
      density: saved.density === 'compact' ? 'compact' : 'comfortable',
      fontScale: Number.isFinite(saved.fontScale) ? Math.max(90, Math.min(110, saved.fontScale!)) : 100,
      startupBehavior: saved.startupBehavior === 'last-document' ? 'last-document' : 'library',
      confirmBeforeDelete: saved.confirmBeforeDelete !== false,
    };
  });
  const [previewThemePaletteId, setPreviewThemePaletteId] = useState<string | null>(null);
  const [themeWallpaperUrls, setThemeWallpaperUrls] = useState<Record<AppTheme, string | null>>({ dark: null, light: null });
  const wallpaperUrlsRef = useRef<Record<AppTheme, string | null>>({ dark: null, light: null });
  const wallpaperRequestRef = useRef<Record<AppTheme, number>>({ dark: 0, light: 0 });
  const [startupPortraitUrl, setStartupPortraitUrl] = useState<string | null>(null);
  const startupPortraitUrlRef = useRef<string | null>(null);
  const startupPortraitRequestRef = useRef(0);
  const [startupBackgroundUrl, setStartupBackgroundUrl] = useState<string | null>(null);
  const startupBackgroundUrlRef = useRef<string | null>(null);
  const startupBackgroundRequestRef = useRef(0);
  const [startupImagesLoaded, setStartupImagesLoaded] = useState(false);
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
  const replaceStartupBackgroundUrl = useCallback((nextUrl: string | null) => {
    const previousUrl = startupBackgroundUrlRef.current;
    if (previousUrl && previousUrl !== nextUrl) URL.revokeObjectURL(previousUrl);
    startupBackgroundUrlRef.current = nextUrl;
    setStartupBackgroundUrl(nextUrl);
  }, []);
  useEffect(() => {
    const portraitRequestId = ++startupPortraitRequestRef.current;
    const backgroundRequestId = ++startupBackgroundRequestRef.current;
    let alive = true;
    void Promise.all([
      getStartupPortrait().catch(() => undefined),
      getStartupBackground().catch(() => undefined),
    ]).then(([portrait, background]) => {
      if (!alive) return;
      if (portraitRequestId === startupPortraitRequestRef.current && portrait) {
        replaceStartupPortraitUrl(URL.createObjectURL(portrait));
      }
      if (backgroundRequestId === startupBackgroundRequestRef.current && background) {
        replaceStartupBackgroundUrl(URL.createObjectURL(background));
      }
    }).finally(() => {
      if (alive) setStartupImagesLoaded(true);
    });
    return () => {
      alive = false;
      startupPortraitRequestRef.current += 1;
      startupBackgroundRequestRef.current += 1;
    };
  }, [replaceStartupBackgroundUrl, replaceStartupPortraitUrl]);
  useEffect(() => () => {
    for (const url of Object.values(wallpaperUrlsRef.current)) if (url) URL.revokeObjectURL(url);
    if (startupPortraitUrlRef.current) URL.revokeObjectURL(startupPortraitUrlRef.current);
    if (startupBackgroundUrlRef.current) URL.revokeObjectURL(startupBackgroundUrlRef.current);
    const root = document.documentElement;
    root.style.removeProperty('--aew-app-wallpaper');
    root.style.removeProperty('--aew-app-wallpaper-overlay');
    root.style.removeProperty('--aew-app-wallpaper-fit');
    root.style.removeProperty('--aew-app-wallpaper-position');
    root.style.removeProperty('--aew-app-wallpaper-zoom');
    root.style.removeProperty('--aew-app-wallpaper-opacity');
    root.style.removeProperty('--aew-app-wallpaper-blur');
    root.style.removeProperty('--aew-app-wallpaper-brightness');
    for (const property of [
      ...THEME_PALETTE_CSS_VARIABLE_NAMES,
      '--background', '--foreground', '--card', '--card-foreground', '--popover', '--popover-foreground',
      '--sidebar', '--sidebar-foreground', '--primary', '--petrol', '--ring', '--sidebar-primary',
      '--chart-1', '--primary-foreground', '--sidebar-primary-foreground',
    ]) root.style.removeProperty(property);
    delete root.dataset.aewWallpaperActive;
    delete root.dataset.aewPalette;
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
  const persistStartupBackground = useCallback(async (blob: Blob) => {
    const requestId = ++startupBackgroundRequestRef.current;
    await saveStartupBackground(blob);
    if (requestId === startupBackgroundRequestRef.current) {
      replaceStartupBackgroundUrl(URL.createObjectURL(blob));
    }
  }, [replaceStartupBackgroundUrl]);
  const removeStartupBackground = useCallback(async () => {
    const requestId = ++startupBackgroundRequestRef.current;
    await deleteStartupBackground();
    if (requestId === startupBackgroundRequestRef.current) replaceStartupBackgroundUrl(null);
  }, [replaceStartupBackgroundUrl]);
  useEffect(() => {
    if (storedSettingsUnreadable.current) {
      // Saved settings were there but could not be read on this load. Leave the
      // stored bytes alone and only save once the user changes a setting.
      storedSettingsUnreadable.current = false;
      return;
    }
    writeJSON(KEY, s);
  }, [s]);
  useEffect(() => {
    if (s.themePreference !== 'system' || typeof window === 'undefined' || !window.matchMedia) return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const syncTheme = () => {
      const theme = media.matches ? 'dark' : 'light';
      setS((current) => current.themePreference === 'system' && current.theme !== theme ? { ...current, theme } : current);
    };
    syncTheme();
    media.addEventListener?.('change', syncTheme);
    return () => media.removeEventListener?.('change', syncTheme);
  }, [s.themePreference]);
  useEffect(() => {
    const root = document.documentElement;
    applyAppLanguage(root, s.language);
    document.title = s.language === 'en' ? 'Abu El Wafa Studio · Study Workspace' : 'استوديو ابوالوفا · Abu El Wafa Studio';
    const palette = resolveThemePaletteRecord(
      s.themePaletteId,
      previewThemePaletteId,
      s.customThemePalettes,
      s.appliedThemePaletteSnapshot,
    );
    const activeTheme = palette?.mode ?? s.theme;
    root.dataset.aewTheme = activeTheme;
    root.dataset.aewAccent = s.accent === 'custom' ? 'custom' : s.accent;
    root.dataset.aewDensity = s.density;
    if (palette) root.dataset.aewPalette = palette.id;
    else delete root.dataset.aewPalette;
    root.classList.toggle('dark', activeTheme === 'dark');
    root.style.fontSize = `${s.fontScale}%`;
    for (const property of THEME_PALETTE_CSS_VARIABLE_NAMES) root.style.removeProperty(property);
    const surfaceColors = palette
      ? { background: palette.colors[0], surface: palette.colors[1] }
      : s.themeSurfaceColors[activeTheme];
    const backgroundForeground = readableForeground(surfaceColors.background);
    const surfaceForeground = readableForeground(surfaceColors.surface);
    root.style.setProperty('--background', hexToHslChannels(surfaceColors.background));
    root.style.setProperty('--foreground', hexToHslChannels(backgroundForeground));
    root.style.setProperty('--card', hexToHslChannels(surfaceColors.surface));
    root.style.setProperty('--card-foreground', hexToHslChannels(surfaceForeground));
    root.style.setProperty('--popover', hexToHslChannels(surfaceColors.surface));
    root.style.setProperty('--popover-foreground', hexToHslChannels(surfaceForeground));
    root.style.setProperty('--sidebar', hexToHslChannels(surfaceColors.surface));
    root.style.setProperty('--sidebar-foreground', hexToHslChannels(surfaceForeground));
    if (palette) {
      for (const [property, value] of Object.entries(themePaletteCssVariables(palette.colors))) {
        root.style.setProperty(property, value);
      }
    } else if (s.accent === 'custom') {
      const customAccent = hexToHslChannels(s.customAccentColor);
      root.style.setProperty('--primary', customAccent);
      root.style.setProperty('--petrol', customAccent);
      root.style.setProperty('--ring', customAccent);
      root.style.setProperty('--sidebar-primary', customAccent);
      root.style.setProperty('--chart-1', customAccent);
      root.style.setProperty('--primary-foreground', hexToHslChannels(readableForeground(s.customAccentColor)));
      root.style.setProperty('--sidebar-primary-foreground', hexToHslChannels(readableForeground(s.customAccentColor)));
    } else {
      for (const property of ['--primary', '--petrol', '--ring', '--sidebar-primary', '--chart-1', '--primary-foreground', '--sidebar-primary-foreground']) {
        root.style.removeProperty(property);
      }
    }
    const wallpaperUrl = themeWallpaperUrls[activeTheme];
    const wallpaperOverlay = s.themeWallpaperOverlay[activeTheme] / 100;
    const wallpaper = s.themeWallpaperAdjustments[activeTheme];
    root.style.setProperty('--aew-app-wallpaper', wallpaperUrl ? `url("${wallpaperUrl}")` : 'none');
    root.style.setProperty('--aew-app-wallpaper-overlay', hexToRgba(wallpaper.overlayColor, wallpaperOverlay * 100));
    root.style.setProperty('--aew-app-wallpaper-fit', wallpaper.fit === 'fill' ? '100% 100%' : wallpaper.fit === 'original' ? 'auto' : wallpaper.fit);
    root.style.setProperty('--aew-app-wallpaper-position', `${wallpaper.x}% ${wallpaper.y}%`);
    root.style.setProperty('--aew-app-wallpaper-zoom', String(wallpaper.zoom / 100));
    root.style.setProperty('--aew-app-wallpaper-opacity', String(wallpaper.opacity / 100));
    root.style.setProperty('--aew-app-wallpaper-blur', `${wallpaper.blur}px`);
    root.style.setProperty('--aew-app-wallpaper-brightness', String(wallpaper.brightness / 100));
    root.dataset.aewWallpaperActive = wallpaperUrl ? 'true' : 'false';
  }, [s.language, s.theme, s.themePaletteId, s.customThemePalettes, s.appliedThemePaletteSnapshot, previewThemePaletteId, s.accent, s.customAccentColor, s.themeSurfaceColors, s.density, s.fontScale, s.themeWallpaperOverlay, s.themeWallpaperAdjustments, themeWallpaperUrls]);
  const setLanguage = useCallback((language: AppLanguage) => setS((p) => ({ ...p, language })), []);
  const setEnglish = useCallback((english: boolean) => setS((p) => ({ ...p, english })), []);
  const setBoardBackground = useCallback((boardBackground: BoardBackground) => setS((p) => ({ ...p, boardBackground })), []);
  const setValue = useCallback(<K extends keyof Settings>(key: K, value: Settings[K]) => {
    const exitsPaletteMode = key === 'themePreference'
      || key === 'themeSurfaceColors'
      || key === 'accent'
      || key === 'customAccentColor';
    if (exitsPaletteMode) setPreviewThemePaletteId(null);
    setS((p) => {
      if (key === 'themePreference') {
        const preference = value as ThemePreference;
        const theme = preference === 'system'
          ? (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
          : preference;
        return { ...p, themePreference: preference, theme, themePaletteId: null, appliedThemePaletteSnapshot: null };
      }
      if (key === 'themePaletteId') {
        return { ...p, themePaletteId: value as Settings['themePaletteId'], appliedThemePaletteSnapshot: null };
      }
      if (key === 'themeSurfaceColors' || key === 'accent' || key === 'customAccentColor') {
        return { ...p, [key]: value, themePaletteId: null, appliedThemePaletteSnapshot: null };
      }
      return { ...p, [key]: value };
    });
  }, []);
  const previewThemePalette = useCallback((id: string | null) => setPreviewThemePaletteId(id), []);
  const applyThemePalette = useCallback((id: string) => {
    const palette = findThemePalette(id, s.customThemePalettes);
    if (!palette) return;
    setPreviewThemePaletteId(null);
    setS((current) => ({
      ...current,
      themePaletteId: id,
      appliedThemePaletteSnapshot: palette.isCustom ? palette : null,
      themePreference: palette.mode,
      theme: palette.mode,
    }));
  }, [s.customThemePalettes]);
  const t = useCallback((ar: string, en: string) => (
    localizeText(ar, en, s.language, s.english)
  ), [s.language, s.english]);
  return <SettingsCtx.Provider value={{
    ...s, setLanguage, setEnglish, setBoardBackground, setValue, t,
    previewThemePaletteId, previewThemePalette, applyThemePalette,
    themeWallpaperUrls, saveThemeWallpaper: persistThemeWallpaper, clearThemeWallpaper: removeThemeWallpaper,
    startupPortraitUrl, startupImagesLoaded, saveStartupPortrait: persistStartupPortrait, clearStartupPortrait: removeStartupPortrait,
    startupBackgroundUrl, saveStartupBackground: persistStartupBackground, clearStartupBackground: removeStartupBackground,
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

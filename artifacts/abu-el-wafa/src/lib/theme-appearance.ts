export type AppTheme = 'dark' | 'light';
export type ThemePreference = AppTheme | 'system';
export type WallpaperFit = 'cover' | 'contain' | 'fill' | 'original';

export interface ThemeWallpaperAdjustments {
  fit: WallpaperFit;
  x: number;
  y: number;
  zoom: number;
  opacity: number;
  blur: number;
  brightness: number;
  overlayColor: string;
}

export interface ThemeSurfaceColors {
  background: string;
  surface: string;
}

export const DEFAULT_THEME_SURFACE_COLORS: Record<AppTheme, ThemeSurfaceColors> = {
  light: { background: '#f8f6ef', surface: '#fdfcf8' },
  dark: { background: '#0d1420', surface: '#131e2a' },
};

export const DEFAULT_WALLPAPER_ADJUSTMENTS: Record<AppTheme, ThemeWallpaperAdjustments> = {
  light: {
    fit: 'cover',
    x: 50,
    y: 50,
    zoom: 100,
    opacity: 100,
    blur: 0,
    brightness: 100,
    overlayColor: '#f8f6ef',
  },
  dark: {
    fit: 'cover',
    x: 50,
    y: 50,
    zoom: 100,
    opacity: 100,
    blur: 0,
    brightness: 100,
    overlayColor: '#07111d',
  },
};

export const DEFAULT_STARTUP_PORTRAIT_ADJUSTMENTS: ThemeWallpaperAdjustments = {
  ...DEFAULT_WALLPAPER_ADJUSTMENTS.dark,
  fit: 'contain',
};
export const DEFAULT_STARTUP_PORTRAIT_OVERLAY = 0;

export function normalizeHexColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const normalized = value.trim();
  if (/^#[0-9a-f]{6}$/i.test(normalized)) return normalized.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(normalized)) {
    return `#${normalized.slice(1).split('').map((part) => `${part}${part}`).join('')}`.toLowerCase();
  }
  return fallback;
}

function clampNumber(value: unknown, fallback: number, min: number, max: number, step = 1) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const snapped = Math.round(value / step) * step;
  return Math.max(min, Math.min(max, snapped));
}

export function normalizeThemeSurfaceColors(value: unknown, theme: AppTheme): ThemeSurfaceColors {
  const fallback = DEFAULT_THEME_SURFACE_COLORS[theme];
  const candidate = value && typeof value === 'object' ? value as Partial<ThemeSurfaceColors> : {};
  return {
    background: normalizeHexColor(candidate.background, fallback.background),
    surface: normalizeHexColor(candidate.surface, fallback.surface),
  };
}

export function normalizeWallpaperAdjustments(value: unknown, theme: AppTheme): ThemeWallpaperAdjustments {
  const fallback = DEFAULT_WALLPAPER_ADJUSTMENTS[theme];
  const candidate = value && typeof value === 'object' ? value as Partial<ThemeWallpaperAdjustments> : {};
  const fit: WallpaperFit = candidate.fit === 'contain' || candidate.fit === 'fill' || candidate.fit === 'original'
    ? candidate.fit
    : 'cover';
  return {
    fit,
    x: clampNumber(candidate.x, fallback.x, 0, 100),
    y: clampNumber(candidate.y, fallback.y, 0, 100),
    zoom: clampNumber(candidate.zoom, fallback.zoom, 50, 250),
    opacity: clampNumber(candidate.opacity, fallback.opacity, 0, 100),
    blur: clampNumber(candidate.blur, fallback.blur, 0, 20),
    brightness: clampNumber(candidate.brightness, fallback.brightness, 40, 160),
    overlayColor: normalizeHexColor(candidate.overlayColor, fallback.overlayColor),
  };
}

export function hexToHslChannels(value: string): string {
  const hex = normalizeHexColor(value, '#000000').slice(1);
  const r = Number.parseInt(hex.slice(0, 2), 16) / 255;
  const g = Number.parseInt(hex.slice(2, 4), 16) / 255;
  const b = Number.parseInt(hex.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  let hue = 0;
  let saturation = 0;
  const lightness = (max + min) / 2;
  if (delta !== 0) {
    saturation = delta / (1 - Math.abs(2 * lightness - 1));
    if (max === r) hue = ((g - b) / delta) % 6;
    else if (max === g) hue = (b - r) / delta + 2;
    else hue = (r - g) / delta + 4;
    hue *= 60;
    if (hue < 0) hue += 360;
  }
  return `${Math.round(hue)} ${Math.round(saturation * 100)}% ${Math.round(lightness * 100)}%`;
}

export function readableForeground(value: string): '#000000' | '#ffffff' {
  const hex = normalizeHexColor(value, '#000000').slice(1);
  const channels = [0, 2, 4].map((start) => Number.parseInt(hex.slice(start, start + 2), 16) / 255);
  const linear = channels.map((channel) => (
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  ));
  const luminance = linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
  return luminance > 0.179 ? '#000000' : '#ffffff';
}

export function hexToRgba(value: string, opacity: number): string {
  const hex = normalizeHexColor(value, '#000000').slice(1);
  const channels = [0, 2, 4].map((start) => Number.parseInt(hex.slice(start, start + 2), 16));
  return `rgba(${channels[0]}, ${channels[1]}, ${channels[2]}, ${Math.max(0, Math.min(100, opacity)) / 100})`;
}

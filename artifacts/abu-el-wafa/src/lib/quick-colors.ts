import { normalizeStoredColor } from './color-safety.js';

export const QUICK_COLORS_KEY = 'aew:quick-colors';
export const DEFAULT_QUICK_COLORS = ['#dc2626', '#111827', '#2563eb'] as const;
export const QUICK_COLOR_OPACITIES_KEY = 'aew:quick-color-opacities';
export type QuickColorOpacities = [number | null, number | null, number | null];
export const DEFAULT_QUICK_COLOR_OPACITIES: QuickColorOpacities = [null, null, null];

export function normalizeQuickColors(value: unknown): [string, string, string] {
  const colors = Array.isArray(value) ? value : [];
  return DEFAULT_QUICK_COLORS.map((fallback, index) => normalizeStoredColor(colors[index], fallback)) as [string, string, string];
}

export function normalizeQuickColorOpacities(value: unknown): QuickColorOpacities {
  const opacities = Array.isArray(value) ? value : [];
  return DEFAULT_QUICK_COLOR_OPACITIES.map((fallback, index) => {
    const opacity = opacities[index];
    return typeof opacity === 'number' && Number.isFinite(opacity)
      ? Math.round(Math.max(0, Math.min(100, opacity)))
      : fallback;
  }) as QuickColorOpacities;
}

import { normalizeStoredColor } from './color-safety.js';

export const QUICK_COLORS_KEY = 'aew:quick-colors';
export const DEFAULT_QUICK_COLORS = ['#dc2626', '#111827', '#2563eb'] as const;

export function normalizeQuickColors(value: unknown): [string, string, string] {
  const colors = Array.isArray(value) ? value : [];
  return DEFAULT_QUICK_COLORS.map((fallback, index) => normalizeStoredColor(colors[index], fallback)) as [string, string, string];
}

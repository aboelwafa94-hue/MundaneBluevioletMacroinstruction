import { useCallback, useSyncExternalStore } from 'react';

/**
 * Magnifier lens v1: display-only, pointer-following lens that shows a 2x bitmap copy of the page canvas
 * under the pointer. It never touches documents, annotations or stored data. Additive localStorage key.
 * v1 limit: it magnifies the page bitmap only (not ink strokes drawn on top).
 */
export const MAGNIFIER_KEY = 'aew:magnifier:v1';
export type MagnifierSettings = { enabled: boolean; zoom: number; size: number };
export const DEFAULT_MAGNIFIER: MagnifierSettings = { enabled: false, zoom: 2, size: 180 };

export function normalizeMagnifier(value: unknown): MagnifierSettings {
  const r = value && typeof value === 'object' ? value as Partial<MagnifierSettings> : {};
  const num = (v: unknown, lo: number, hi: number, d: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d;
  return { enabled: r.enabled === true, zoom: num(r.zoom, 1.5, 4, DEFAULT_MAGNIFIER.zoom), size: Math.round(num(r.size, 120, 320, DEFAULT_MAGNIFIER.size)) };
}

/** Lens centre: above the pointer so the pen/finger does not cover it; flips below near the top edge. */
export function lensCenter(pointer: { x: number; y: number }, size: number, viewport: { width: number; height: number }) {
  const r = size / 2;
  const gap = 28;
  let y = pointer.y - r - gap;
  if (y - r < 4) y = pointer.y + r + gap;
  return {
    x: Math.max(r + 4, Math.min(viewport.width - r - 4, pointer.x)),
    y: Math.max(r + 4, Math.min(viewport.height - r - 4, y)),
  };
}

/** Where, in a canvas's bitmap pixels, the lens source square falls (null when it does not overlap). */
export function canvasSourceRect(
  canvasRect: { left: number; top: number; width: number; height: number },
  bitmap: { width: number; height: number },
  source: { left: number; top: number; size: number },
) {
  const left = Math.max(source.left, canvasRect.left);
  const top = Math.max(source.top, canvasRect.top);
  const right = Math.min(source.left + source.size, canvasRect.left + canvasRect.width);
  const bottom = Math.min(source.top + source.size, canvasRect.top + canvasRect.height);
  if (right <= left || bottom <= top || canvasRect.width <= 0 || canvasRect.height <= 0) return null;
  const sx = bitmap.width / canvasRect.width;
  const sy = bitmap.height / canvasRect.height;
  return {
    sx: (left - canvasRect.left) * sx, sy: (top - canvasRect.top) * sy,
    sw: (right - left) * sx, sh: (bottom - top) * sy,
    dx: left - source.left, dy: top - source.top, dw: right - left, dh: bottom - top,
  };
}

let snapshot: MagnifierSettings | null = null;
const subscribers = new Set<() => void>();
function read(): MagnifierSettings {
  if (!snapshot) {
    try { snapshot = normalizeMagnifier(JSON.parse(localStorage.getItem(MAGNIFIER_KEY) ?? 'null')); } catch { snapshot = { ...DEFAULT_MAGNIFIER }; }
  }
  return snapshot;
}
function write(next: MagnifierSettings) {
  snapshot = normalizeMagnifier(next);
  try { localStorage.setItem(MAGNIFIER_KEY, JSON.stringify(snapshot)); } catch { /* session-only */ }
  subscribers.forEach((fn) => fn());
}
function subscribe(fn: () => void) {
  subscribers.add(fn);
  return () => { subscribers.delete(fn); };
}

export function useMagnifier(): [MagnifierSettings, () => void] {
  const settings = useSyncExternalStore(subscribe, read, read);
  const toggle = useCallback(() => write({ ...read(), enabled: !read().enabled }), []);
  return [settings, toggle];
}

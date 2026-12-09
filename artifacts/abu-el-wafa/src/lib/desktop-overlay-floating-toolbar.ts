import {
  readSystemControlBarSettings, systemControlBarStartingPosition, systemControlBarWindowSize,
} from './system-control-bar';

/**
 * Optional in-overlay floating toolbar for the Windows Desktop Drawing Overlay.
 * Additive localStorage key. OFF by default so the current overlay behaviour is unchanged.
 * UNTESTED ON WINDOWS: logic here is unit-tested, the native window behaviour is not.
 */
export const OVERLAY_FLOATING_TOOLBAR_KEY = 'aew:desktop-overlay:floating-toolbar:v1';
export const OVERLAY_TOOLBAR_FADE_OPACITY = 0.18;
export const OVERLAY_TOOLBAR_SIZE = { width: 360, height: 52 };
const MARGIN = 12;

export type OverlayFloatingToolbarSettings = { enabled: boolean; x: number | null; y: number | null };
export type Rect = { x: number; y: number; width: number; height: number };

export function normalizeOverlayFloatingToolbarSettings(value: unknown): OverlayFloatingToolbarSettings {
  const r = value && typeof value === 'object' ? value as Partial<OverlayFloatingToolbarSettings> : {};
  const pos = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.round(n)) : null);
  return { enabled: r.enabled === true, x: pos(r.x), y: pos(r.y) };
}

export function readOverlayFloatingToolbarSettings(): OverlayFloatingToolbarSettings {
  try {
    const raw = localStorage.getItem(OVERLAY_FLOATING_TOOLBAR_KEY);
    return normalizeOverlayFloatingToolbarSettings(raw ? JSON.parse(raw) : null);
  } catch {
    return normalizeOverlayFloatingToolbarSettings(null);
  }
}

export function writeOverlayFloatingToolbarSettings(value: unknown): OverlayFloatingToolbarSettings {
  const next = normalizeOverlayFloatingToolbarSettings(value);
  try { localStorage.setItem(OVERLAY_FLOATING_TOOLBAR_KEY, JSON.stringify(next)); } catch { /* keep session state */ }
  return next;
}

export function rectsOverlap(a: Rect, b: Rect, gap = 0) {
  return a.x < b.x + b.width + gap && a.x + a.width + gap > b.x
    && a.y < b.y + b.height + gap && a.y + a.height + gap > b.y;
}

/** The System Bar's largest footprint (expanded with overlay tools), in screen px. */
export function systemBarAvoidRect(screenWidth: number, screenHeight: number): Rect {
  const settings = readSystemControlBarSettings();
  const dims = systemControlBarWindowSize(settings, true, true);
  const width = Math.min(dims.width, screenWidth - 16);
  const height = Math.min(dims.height, screenHeight - 16);
  const pos = systemControlBarStartingPosition(settings, screenWidth, screenHeight, { width, height });
  return { x: pos.x, y: pos.y, width, height };
}

/**
 * Keep the toolbar fully on screen and out of the avoid rect. If the requested spot overlaps,
 * try the four sides of the avoid rect and pick the nearest legal one; else fall back to the
 * screen edge farthest from it.
 */
export function placeOverlayToolbar(
  want: { x: number; y: number },
  size: { width: number; height: number },
  screen: { width: number; height: number },
  avoid: Rect | null,
): { x: number; y: number } {
  const clamp = (p: { x: number; y: number }) => ({
    x: Math.max(MARGIN, Math.min(Math.max(MARGIN, screen.width - size.width - MARGIN), p.x)),
    y: Math.max(MARGIN, Math.min(Math.max(MARGIN, screen.height - size.height - MARGIN), p.y)),
  });
  const start = clamp(want);
  const box = (p: { x: number; y: number }): Rect => ({ ...p, ...size });
  if (!avoid || !rectsOverlap(box(start), avoid, MARGIN)) return start;
  const candidates = [
    clamp({ x: start.x, y: avoid.y - size.height - MARGIN }),
    clamp({ x: start.x, y: avoid.y + avoid.height + MARGIN }),
    clamp({ x: avoid.x - size.width - MARGIN, y: start.y }),
    clamp({ x: avoid.x + avoid.width + MARGIN, y: start.y }),
  ].filter((p) => !rectsOverlap(box(p), avoid, MARGIN / 2));
  if (candidates.length) {
    return candidates.sort((a, b) => Math.hypot(a.x - start.x, a.y - start.y) - Math.hypot(b.x - start.x, b.y - start.y))[0]!;
  }
  const centerX = avoid.x + avoid.width / 2;
  return clamp({ x: centerX < screen.width / 2 ? screen.width : 0, y: start.y });
}

export function defaultOverlayToolbarPosition(screen: { width: number; height: number }) {
  return {
    x: Math.round((screen.width - OVERLAY_TOOLBAR_SIZE.width) / 2),
    y: Math.round(screen.height - OVERLAY_TOOLBAR_SIZE.height - 48),
  };
}

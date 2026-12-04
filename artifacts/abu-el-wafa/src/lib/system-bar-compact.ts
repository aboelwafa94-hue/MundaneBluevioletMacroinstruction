export type SystemBarDockSide = 'left' | 'right';
export type SystemBarMode = 'bar' | 'logo' | 'tab';

const BUTTON = 40;
const GAP = 4;
const PADDING = 12;
const HANDLE = 20;
const COLLAPSE = 24;
const MENU_WIDTH = 180;
const STOP_EXTRA = 7 * 4 + 28;

/** The open bar is exactly as wide as its icon column, so the native window can sit flush against the screen edge. */
export const SYSTEM_BAR_BAR_WIDTH_PX = BUTTON + PADDING;

/** Native window size for the compact bar. Tooltips are native `title` popups, so no space is reserved for them. */
export function systemBarCompactSize(mode: SystemBarMode, buttonCount: number, showStop: boolean, showMenu = false) {
  if (mode === 'logo') return { width: 56, height: 56 };
  if (mode === 'tab') return { width: 18, height: 48 };
  const count = Math.max(1, buttonCount);
  const height = PADDING + HANDLE + GAP + count * (BUTTON + GAP) + (showStop ? STOP_EXTRA : 0) + COLLAPSE;
  const barWidth = SYSTEM_BAR_BAR_WIDTH_PX;
  return { width: showMenu ? barWidth + GAP + MENU_WIDTH : barWidth, height };
}

/** Pin the window flush to the left or right screen edge, keeping its vertical position on screen. */
export function snapSystemBarToEdge(
  side: SystemBarDockSide, y: number, size: { width: number; height: number }, bounds: { width: number; height: number },
  hidden = 0,
) {
  // `hidden` pixels of the window stay past the screen edge (tucked in); the rest remains visible and clickable.
  const hide = Math.max(0, Math.min(hidden, Math.floor(size.width / 2)));
  const x = side === 'left' ? (hide ? -hide : 0) : Math.max(0, bounds.width - size.width) + hide;
  return { x, y: Math.max(0, Math.min(Math.max(0, bounds.height - size.height), Math.round(y))) };
}

/** The round Windows button (48px icon) sits half inside the edge; the open bar stays fully visible. */
export const SYSTEM_BAR_LOGO_HIDDEN_PX = 24;
export function systemBarHiddenPixels(mode: SystemBarMode): number {
  return mode === 'logo' ? SYSTEM_BAR_LOGO_HIDDEN_PX : 0;
}

/** Use the full display width for edge docking; availWidth may stop before a taskbar or reserved work area. */
export function systemBarScreenWidth(screen: { width: number; availWidth: number }): number {
  return Number.isFinite(screen.width) && screen.width > 0 ? screen.width : Math.max(1, screen.availWidth);
}

export type SystemBarDockSide = 'left' | 'right';
export type SystemBarMode = 'bar' | 'logo' | 'tab';

const BUTTON = 40;
const GAP = 4;
const PADDING = 12;
const HANDLE = 20;
const COLLAPSE = 24;
const MENU_WIDTH = 180;
const STOP_EXTRA = 7 * 4 + 28;

/** Native window size for the compact bar. Tooltips are native `title` popups, so no space is reserved for them. */
export function systemBarCompactSize(mode: SystemBarMode, buttonCount: number, showStop: boolean, showMenu = false) {
  if (mode === 'logo') return { width: 56, height: 56 };
  if (mode === 'tab') return { width: 18, height: 48 };
  const count = Math.max(1, buttonCount);
  const height = PADDING + HANDLE + GAP + count * (BUTTON + GAP) + (showStop ? STOP_EXTRA : 0) + COLLAPSE;
  const barWidth = BUTTON + PADDING + 4;
  return { width: showMenu ? barWidth + GAP + MENU_WIDTH : barWidth, height };
}

/** Pin the window flush to the left or right screen edge, keeping its vertical position on screen. */
export function snapSystemBarToEdge(
  side: SystemBarDockSide, y: number, size: { width: number; height: number }, bounds: { width: number; height: number },
) {
  const x = side === 'left' ? 0 : Math.max(0, bounds.width - size.width);
  return { x, y: Math.max(0, Math.min(Math.max(0, bounds.height - size.height), Math.round(y))) };
}

export type SystemBarDockSide = 'left' | 'right';
export type SystemBarMode = 'bar' | 'logo' | 'tab';

export type SystemBarScreenBounds = {
  x: number;
  y: number;
  width: number;
  height: number;
  scaleFactor: number;
};

export type SystemBarMonitor = {
  position: { x: number; y: number };
  size: { width: number; height: number };
  scaleFactor: number;
};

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

/** Convert Tauri's physical monitor coordinates to the logical units used by WebView and native window placement. */
export function systemBarMonitorBounds(monitor: SystemBarMonitor): SystemBarScreenBounds {
  const scaleFactor = Number.isFinite(monitor.scaleFactor) && monitor.scaleFactor > 0 ? monitor.scaleFactor : 1;
  return {
    x: monitor.position.x / scaleFactor,
    y: monitor.position.y / scaleFactor,
    width: Math.max(1, monitor.size.width / scaleFactor),
    height: Math.max(1, monitor.size.height / scaleFactor),
    scaleFactor,
  };
}

function validBounds(bounds: SystemBarScreenBounds): SystemBarScreenBounds {
  return {
    x: Number.isFinite(bounds.x) ? bounds.x : 0,
    y: Number.isFinite(bounds.y) ? bounds.y : 0,
    width: Number.isFinite(bounds.width) && bounds.width > 0 ? bounds.width : 1,
    height: Number.isFinite(bounds.height) && bounds.height > 0 ? bounds.height : 1,
    scaleFactor: Number.isFinite(bounds.scaleFactor) && bounds.scaleFactor > 0 ? bounds.scaleFactor : 1,
  };
}

export function systemBarMonitorAtPoint(
  monitors: SystemBarScreenBounds[],
  point: { x: number; y: number },
): SystemBarScreenBounds | null {
  return monitors.find((bounds) => {
    const screen = validBounds(bounds);
    return point.x >= screen.x && point.x < screen.x + screen.width
      && point.y >= screen.y && point.y < screen.y + screen.height;
  }) ?? null;
}

/** Choose the monitor containing a valid saved position; otherwise use the native current monitor. */
export function resolveSystemBarScreenBounds(
  monitors: SystemBarMonitor[],
  current: SystemBarMonitor | null,
  preferredPosition?: { x: number; y: number } | null,
): SystemBarScreenBounds | null {
  const bounds = monitors.map(systemBarMonitorBounds);
  if (preferredPosition && Number.isFinite(preferredPosition.x) && Number.isFinite(preferredPosition.y)) {
    const preferred = systemBarMonitorAtPoint(bounds, preferredPosition);
    if (preferred) return preferred;
  }
  if (current) return systemBarMonitorBounds(current);
  return bounds[0] ?? null;
}

export function constrainSystemBarSize(
  size: { width: number; height: number },
  bounds: SystemBarScreenBounds,
) {
  const screen = validBounds(bounds);
  return {
    width: Math.max(1, Math.min(screen.width, Number.isFinite(size.width) ? Math.max(1, size.width) : 1)),
    height: Math.max(1, Math.min(screen.height, Number.isFinite(size.height) ? Math.max(1, size.height) : 1)),
  };
}

export function clampSystemBarPosition(
  position: { x: number; y: number },
  size: { width: number; height: number },
  bounds: SystemBarScreenBounds,
) {
  const screen = validBounds(bounds);
  const safeSize = constrainSystemBarSize(size, screen);
  return {
    x: Math.max(screen.x, Math.min(screen.x + screen.width - safeSize.width, Number.isFinite(position.x) ? position.x : screen.x)),
    y: Math.max(screen.y, Math.min(screen.y + screen.height - safeSize.height, Number.isFinite(position.y) ? Math.round(position.y) : screen.y)),
  };
}

/** Pin the whole window flush to either screen edge while preserving a valid vertical position. */
export function snapSystemBarToEdge(
  side: SystemBarDockSide,
  y: number,
  size: { width: number; height: number },
  bounds: SystemBarScreenBounds,
) {
  const screen = validBounds(bounds);
  const safeSize = constrainSystemBarSize(size, screen);
  const x = side === 'left' ? screen.x : screen.x + screen.width - safeSize.width;
  return clampSystemBarPosition({ x, y }, safeSize, screen);
}

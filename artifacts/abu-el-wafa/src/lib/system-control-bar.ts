export const SYSTEM_CONTROL_BAR_KEY = 'aew:system-control-bar';

export const SYSTEM_CONTROL_BAR_ACTIONS = [
  { id: 'desktop', labelAr: 'سطح المكتب', labelEn: 'Desktop' },
  { id: 'start-menu', labelAr: 'قائمة ابدأ', labelEn: 'Start Menu' },
  { id: 'recent-apps', labelAr: 'التطبيقات الأخيرة', labelEn: 'Recent Apps' },
  { id: 'switch-app', labelAr: 'تبديل التطبيق', labelEn: 'Switch App' },
  { id: 'minimize', labelAr: 'تصغير مساحة العمل', labelEn: 'Minimize workspace' },
  { id: 'restore', labelAr: 'استعادة مساحة العمل', labelEn: 'Restore workspace' },
  { id: 'desktop-overlay', labelAr: 'طبقة الرسم', labelEn: 'Desktop overlay', optional: true },
] as const;

export type SystemControlBarAction = typeof SYSTEM_CONTROL_BAR_ACTIONS[number]['id'];

export type SystemControlBarSettings = {
  enabled: boolean;
  edge: 'left' | 'right' | 'top' | 'bottom';
  size: number;
  opacity: number;
  draggable: boolean;
  autoHide: boolean;
  alwaysOnTop: boolean;
  actions: SystemControlBarAction[];
  x: number | null;
  y: number | null;
};

export const DEFAULT_SYSTEM_CONTROL_BAR_SETTINGS: SystemControlBarSettings = {
  enabled: true,
  edge: 'left',
  size: 54,
  opacity: 90,
  draggable: true,
  autoHide: true,
  alwaysOnTop: true,
  // Include the optional desktop overlay by default: annotating over other windows is a core promise of the bar.
  actions: SYSTEM_CONTROL_BAR_ACTIONS.map(({ id }) => id),
  x: null,
  y: null,
};

export function normalizeSystemControlBarSettings(value: unknown): SystemControlBarSettings {
  const saved = value && typeof value === 'object' ? value as Partial<SystemControlBarSettings> : {};
  const finitePosition = (coordinate: unknown) =>
    typeof coordinate === 'number' && Number.isFinite(coordinate) ? Math.max(0, Math.round(coordinate)) : null;
  const validActions = new Set<string>(SYSTEM_CONTROL_BAR_ACTIONS.map(({ id }) => id));
  const actions = Array.isArray(saved.actions)
    ? [...new Set(saved.actions.filter((action): action is SystemControlBarAction => typeof action === 'string' && validActions.has(action)))]
    : [...DEFAULT_SYSTEM_CONTROL_BAR_SETTINGS.actions];
  return {
    enabled: saved.enabled !== false,
    edge: saved.edge === 'right' || saved.edge === 'top' || saved.edge === 'bottom' ? saved.edge : 'left',
    size: Number.isFinite(saved.size) ? Math.round(Math.max(42, Math.min(72, saved.size!))) : DEFAULT_SYSTEM_CONTROL_BAR_SETTINGS.size,
    opacity: Number.isFinite(saved.opacity) ? Math.round(Math.max(25, Math.min(100, saved.opacity!))) : DEFAULT_SYSTEM_CONTROL_BAR_SETTINGS.opacity,
    draggable: saved.draggable !== false,
    autoHide: saved.autoHide !== false,
    alwaysOnTop: saved.alwaysOnTop !== false,
    actions,
    x: finitePosition(saved.x),
    y: finitePosition(saved.y),
  };
}

export function readSystemControlBarSettings(): SystemControlBarSettings {
  try {
    const saved = localStorage.getItem(SYSTEM_CONTROL_BAR_KEY);
    return normalizeSystemControlBarSettings(saved ? JSON.parse(saved) : undefined);
  } catch {
    return { ...DEFAULT_SYSTEM_CONTROL_BAR_SETTINGS };
  }
}

export function saveSystemControlBarSettings(settings: SystemControlBarSettings) {
  const normalized = normalizeSystemControlBarSettings(settings);
  try {
    localStorage.setItem(SYSTEM_CONTROL_BAR_KEY, JSON.stringify(normalized));
  } catch {
    // Native window movement still works for this session when browser storage is unavailable.
  }
  return normalized;
}

export function isWindowsDesktopRuntime() {
  return '__TAURI_INTERNALS__' in window && /windows/i.test(navigator.userAgent);
}

/** Width the docked bar occupies on screen; the reader reserves this so the page never sits under it. */
export const SYSTEM_BAR_DOCKED_WIDTH_PX = 52;

/** Which screen edge the running bar is docked to, or null when the bar is not part of this session. */
export function systemBarDockedSide(): 'left' | 'right' | null {
  if (typeof window === 'undefined' || !isWindowsDesktopRuntime()) return null;
  const settings = readSystemControlBarSettings();
  if (!settings.enabled) return null;
  const availWidth = window.screen?.availWidth ?? 0;
  if (typeof settings.x === 'number' && availWidth > 0) {
    return settings.x + SYSTEM_BAR_DOCKED_WIDTH_PX / 2 < availWidth / 2 ? 'left' : 'right';
  }
  return settings.edge === 'left' ? 'left' : 'right';
}

/** Reserve the docked bar's width on the reader side it sits on, so the strip never covers the page. */
export function withSystemBarInset<T extends { top: number; right: number; bottom: number; left: number }>(insets: T): T {
  const side = systemBarDockedSide();
  if (!side) return insets;
  return side === 'right'
    ? { ...insets, right: Math.max(insets.right, SYSTEM_BAR_DOCKED_WIDTH_PX) }
    : { ...insets, left: Math.max(insets.left, SYSTEM_BAR_DOCKED_WIDTH_PX) };
}

export function systemControlBarWindowSize(settings: SystemControlBarSettings, expanded: boolean, overlayControlsExpanded = false) {
  const horizontal = settings.edge === 'top' || settings.edge === 'bottom';
  const collapsed = settings.size + 20;
  const verticalExpandedHeight = Math.max(
    settings.size * 6 + 56,
    settings.actions.length * 50 + settings.size + 120,
  ) + (overlayControlsExpanded ? settings.size * 7 + 72 : 0);
  return expanded
    ? horizontal
      ? {
        width: Math.max(520, settings.size * 9 + 80),
        height: settings.size * 2 + 80 + (overlayControlsExpanded ? settings.size * 7 + 72 : 0),
      }
      : {
        width: Math.max(174, settings.size * 3.25),
        height: verticalExpandedHeight,
      }
    : horizontal
      ? { width: collapsed + 44, height: collapsed }
      : { width: collapsed, height: collapsed + 44 };
}

export function constrainSystemControlBarWindowSize(
  dimensions: { width: number; height: number },
  screenWidth: number,
  screenHeight: number,
) {
  return {
    width: Math.min(dimensions.width, Math.max(120, screenWidth - 16)),
    height: Math.min(dimensions.height, Math.max(120, screenHeight - 16)),
  };
}

export function systemControlBarStartingPosition(
  settings: SystemControlBarSettings,
  screenWidth: number,
  screenHeight: number,
  dimensions = systemControlBarWindowSize(settings, false),
) {
  const width = Math.max(1, screenWidth);
  const height = Math.max(1, screenHeight);
  const x = settings.x ?? (settings.edge === 'left'
    ? 8
    : settings.edge === 'right'
      ? Math.max(0, width - dimensions.width - 8)
      : Math.max(0, Math.round((width - dimensions.width) / 2)));
  const y = settings.y ?? (settings.edge === 'top'
    ? 8
    : settings.edge === 'bottom'
      ? Math.max(0, height - dimensions.height - 8)
      : Math.max(8, Math.round((height - dimensions.height) / 2)));
  return {
    x: Math.max(0, Math.min(Math.max(0, width - dimensions.width), x)),
    y: Math.max(0, Math.min(Math.max(0, height - dimensions.height), y)),
  };
}

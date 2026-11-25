export const SYSTEM_CONTROL_BAR_KEY = 'aew:system-control-bar';

export type SystemControlBarSettings = {
  enabled: boolean;
  edge: 'left' | 'right';
  size: number;
  opacity: number;
  draggable: boolean;
  autoHide: boolean;
  alwaysOnTop: boolean;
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
  x: null,
  y: null,
};

export function normalizeSystemControlBarSettings(value: unknown): SystemControlBarSettings {
  const saved = value && typeof value === 'object' ? value as Partial<SystemControlBarSettings> : {};
  const finitePosition = (coordinate: unknown) =>
    typeof coordinate === 'number' && Number.isFinite(coordinate) ? Math.max(0, Math.round(coordinate)) : null;
  return {
    enabled: saved.enabled !== false,
    edge: saved.edge === 'right' ? 'right' : 'left',
    size: Number.isFinite(saved.size) ? Math.round(Math.max(42, Math.min(72, saved.size!))) : DEFAULT_SYSTEM_CONTROL_BAR_SETTINGS.size,
    opacity: Number.isFinite(saved.opacity) ? Math.round(Math.max(25, Math.min(100, saved.opacity!))) : DEFAULT_SYSTEM_CONTROL_BAR_SETTINGS.opacity,
    draggable: saved.draggable !== false,
    autoHide: saved.autoHide !== false,
    alwaysOnTop: saved.alwaysOnTop !== false,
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

export function systemControlBarWindowSize(settings: SystemControlBarSettings, expanded: boolean) {
  const collapsed = settings.size + 20;
  return expanded
    ? { width: Math.max(156, settings.size * 3.1), height: settings.size * 6 + 56 }
    : { width: collapsed, height: collapsed };
}

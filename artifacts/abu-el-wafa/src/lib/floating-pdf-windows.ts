export interface FloatingPdfWindowState {
  id: string;
  docId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
  pinned: boolean;
  hidden: boolean;
  zIndex: number;
}

export interface FloatingPdfWindowDefaults {
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
  pinned: boolean;
}

export const DEFAULT_FLOATING_PDF_WINDOW: FloatingPdfWindowDefaults = {
  x: 90,
  y: 54,
  width: 470,
  height: 510,
  opacity: 96,
  pinned: false,
};

function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function normalizeFloatingPdfWindows(
  value: unknown,
  legacy?: {
    docId: string;
    id?: string;
    defaults?: Partial<FloatingPdfWindowDefaults> & { hidden?: boolean };
  },
): FloatingPdfWindowState[] {
  const entries = Array.isArray(value) ? value : [];
  const seen = new Set<string>();
  const windows: FloatingPdfWindowState[] = [];
  for (const candidate of entries) {
    if (!candidate || typeof candidate !== 'object') continue;
    const entry = candidate as Partial<FloatingPdfWindowState>;
    if (typeof entry.id !== 'string' || !entry.id || typeof entry.docId !== 'string' || !entry.docId) continue;
    if (seen.has(entry.id)) continue;
    seen.add(entry.id);
    windows.push({
      id: entry.id,
      docId: entry.docId,
      x: finite(entry.x, DEFAULT_FLOATING_PDF_WINDOW.x),
      y: finite(entry.y, DEFAULT_FLOATING_PDF_WINDOW.y),
      width: Math.max(220, Math.min(2400, finite(entry.width, DEFAULT_FLOATING_PDF_WINDOW.width))),
      height: Math.max(180, Math.min(2400, finite(entry.height, DEFAULT_FLOATING_PDF_WINDOW.height))),
      opacity: Math.max(10, Math.min(100, finite(entry.opacity, DEFAULT_FLOATING_PDF_WINDOW.opacity))),
      pinned: entry.pinned === true,
      hidden: entry.hidden === true,
      zIndex: Math.max(1, Math.floor(finite(entry.zIndex, windows.length + 1))),
    });
  }
  if (!windows.length && legacy?.docId) {
    const defaults = { ...DEFAULT_FLOATING_PDF_WINDOW, ...legacy.defaults };
    windows.push({
      id: legacy.id || `legacy-floating:${legacy.docId}`,
      docId: legacy.docId,
      ...defaults,
      hidden: legacy.defaults?.hidden === true,
      zIndex: 1,
    });
  }
  return windows;
}

export function createFloatingPdfWindow(
  windows: FloatingPdfWindowState[],
  docId: string,
  id: string,
): FloatingPdfWindowState {
  const offset = (windows.length % 8) * 28;
  const highestZ = windows.reduce((highest, item) => Math.max(highest, item.zIndex), 0);
  return {
    id,
    docId,
    ...DEFAULT_FLOATING_PDF_WINDOW,
    x: DEFAULT_FLOATING_PDF_WINDOW.x + offset,
    y: DEFAULT_FLOATING_PDF_WINDOW.y + offset,
    hidden: false,
    zIndex: highestZ + 1,
  };
}

export function focusFloatingPdfWindow(
  windows: FloatingPdfWindowState[],
  id: string,
): FloatingPdfWindowState[] {
  const highestZ = windows.reduce((highest, item) => Math.max(highest, item.zIndex), 0);
  if (windows.find((item) => item.id === id)?.zIndex === highestZ) return windows;
  return windows.map((item) => item.id === id
    ? { ...item, zIndex: highestZ + 1 }
    : item);
}

export function updateFloatingPdfWindow(
  windows: FloatingPdfWindowState[],
  id: string,
  patch: Partial<Omit<FloatingPdfWindowState, 'id'>>,
): FloatingPdfWindowState[] {
  return windows.map((item) => item.id === id ? { ...item, ...patch } : item);
}

export function removeFloatingPdfWindow(
  windows: FloatingPdfWindowState[],
  id: string,
): FloatingPdfWindowState[] {
  return windows.filter((item) => item.id !== id);
}

export function collapseUnpinnedFloatingPdfWindows(
  windows: FloatingPdfWindowState[],
): FloatingPdfWindowState[] {
  return windows.map((item) => item.pinned || item.hidden ? item : { ...item, hidden: true });
}

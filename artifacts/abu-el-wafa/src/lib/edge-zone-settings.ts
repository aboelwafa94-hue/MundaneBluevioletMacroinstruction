// Shared geometry settings for the file-drawer edge zones (edge-swipe strips
// and side handles). Stored separately so the existing drawer settings format
// stays untouched.

export type EdgeZonePosition = 'top' | 'center' | 'bottom';

export type EdgeZoneSettings = {
  /** Hit-zone thickness in px, measured along the screen edge. */
  widthPx: number;
  /** Vertical length of the zone as a percentage of the workspace height. */
  lengthPct: number;
  /** Vertical anchor of the zone. */
  position: EdgeZonePosition;
  /** Fine vertical shift away from the anchor, in percent of the height. */
  offsetPct: number;
};

export const EDGE_ZONE_SETTINGS_KEY = 'aew:workspace-edge-zone';

export const EDGE_ZONE_LIMITS = {
  widthMin: 8,
  widthMax: 64,
  lengthMin: 25,
  lengthMax: 100,
  offsetMin: -40,
  offsetMax: 40,
} as const;

// Keep the blocked area small while leaving a full-height edge gesture zone.
export const DEFAULT_EDGE_ZONE_SETTINGS: EdgeZoneSettings = {
  widthPx: 18,
  lengthPct: 100,
  position: 'center',
  offsetPct: 0,
};

// Fixed upward bias so the handle sits slightly above the zone center.
export const EDGE_ZONE_UP_BIAS_PCT = 8;

const edgeZonePositions = new Set<EdgeZonePosition>(['top', 'center', 'bottom']);

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

export function normalizeEdgeZoneSettings(value: unknown): EdgeZoneSettings {
  const saved = value && typeof value === 'object' ? value as Partial<EdgeZoneSettings> : {};
  return {
    widthPx: clampNumber(saved.widthPx, EDGE_ZONE_LIMITS.widthMin, EDGE_ZONE_LIMITS.widthMax, DEFAULT_EDGE_ZONE_SETTINGS.widthPx),
    lengthPct: clampNumber(saved.lengthPct, EDGE_ZONE_LIMITS.lengthMin, EDGE_ZONE_LIMITS.lengthMax, DEFAULT_EDGE_ZONE_SETTINGS.lengthPct),
    position: edgeZonePositions.has(saved.position as EdgeZonePosition)
      ? saved.position as EdgeZonePosition
      : DEFAULT_EDGE_ZONE_SETTINGS.position,
    offsetPct: clampNumber(saved.offsetPct, EDGE_ZONE_LIMITS.offsetMin, EDGE_ZONE_LIMITS.offsetMax, DEFAULT_EDGE_ZONE_SETTINGS.offsetPct),
  };
}

/**
 * Vertical center of the zone as a percentage of the container height.
 * `contentPct` is the zone's own length as a percentage of that height (pass 0
 * for fixed-height handles). The result keeps the whole zone on screen.
 */
export function resolveEdgeZoneCenterPct(
  lengthPct: number,
  position: EdgeZonePosition,
  offsetPct: number,
  contentPct: number = lengthPct,
): number {
  const half = Math.min(50, Math.max(0, contentPct) / 2);
  const base = position === 'top' ? half : position === 'bottom' ? 100 - half : 50;
  return Math.min(100 - half, Math.max(half, base + offsetPct));
}

/** Visible handle length as a percentage of the workspace viewport height. */
export function resolveEdgeHandleHeight(lengthPct: number): string {
  return `${lengthPct}vh`;
}

/**
 * Box of the edge-swipe strip: percentages of the container height, with the same
 * upward bias used by the workspace and settings previews.
 */
export function resolveEdgeZonePreviewBox(settings: EdgeZoneSettings): { widthPx: number; heightPct: number; topPct: number } {
  const { lengthPct, position, offsetPct, widthPx } = settings;
  return {
    widthPx,
    heightPct: lengthPct,
    topPct: Math.max(lengthPct / 2, resolveEdgeZoneCenterPct(lengthPct, position, offsetPct) - EDGE_ZONE_UP_BIAS_PCT),
  };
}

/** Height of the workspace header (h-10), present in normal mode and hidden in fullscreen. */
export const WORKSPACE_HEADER_HEIGHT_PX = 40;
/** Android swipe strip inset keeps app gestures outside the system back-edge area. */
export const EDGE_ZONE_SIDE_INSET_PX = 32;
/** Desktop and browser strips stay flush with the workspace edge. */
export const EDGE_ZONE_DESKTOP_SIDE_INSET_PX = 0;

export type EdgeZoneFrameRect = { x: number; y: number; w: number; h: number };

/**
 * Geometry for the settings mini-preview, as fractions (0..1) of the whole screen.
 * Normal mode has the header above the swipe area; fullscreen hides it, so the same
 * percentages map to a taller area. Returns the header height fraction and both strips.
 */
export function resolveEdgeZoneFrame(
  screenW: number,
  screenH: number,
  fullscreen: boolean,
  settings: EdgeZoneSettings,
  sideInsetPx: number = EDGE_ZONE_SIDE_INSET_PX,
): { header: number; left: EdgeZoneFrameRect; right: EdgeZoneFrameRect } {
  const w = Math.max(1, screenW);
  const h = Math.max(1, screenH);
  const headerPx = fullscreen ? 0 : Math.min(WORKSPACE_HEADER_HEIGHT_PX, h);
  const bodyPx = h - headerPx;
  const box = resolveEdgeZonePreviewBox(settings);
  const zoneH = (box.heightPct / 100) * bodyPx;
  const centerY = headerPx + (box.topPct / 100) * bodyPx;
  const y = (centerY - zoneH / 2) / h;
  const zw = box.widthPx / w;
  const sideInset = Math.max(0, Math.min(w, sideInsetPx));
  return {
    header: headerPx / h,
    left: { x: sideInset / w, y, w: zw, h: zoneH / h },
    right: { x: 1 - (sideInset + box.widthPx) / w, y, w: zw, h: zoneH / h },
  };
}

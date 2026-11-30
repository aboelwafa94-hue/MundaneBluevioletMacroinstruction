// Geometry settings for the Android file-drawer edge zones (edge-swipe strips
// and side handles). Stored under their own key so the existing
// aew:workspace-file-drawer format stays untouched. Applied on Android only;
// Windows keeps its fixed strips and handles.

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

// Android defaults keep the blocked area as small as possible while the
// gesture still works: a narrow full-height strip at the screen edge.
export const DEFAULT_EDGE_ZONE_SETTINGS: EdgeZoneSettings = {
  widthPx: 18,
  lengthPct: 100,
  position: 'center',
  offsetPct: 0,
};

// Fixed upward bias so the handle sits slightly above the zone center on both
// platforms, keeping it clear of the bottom navigation arrows.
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

/** Handle length: the classic 64px pill at the default, a percentage otherwise. */
export function resolveEdgeHandleHeight(lengthPct: number): string {
  return lengthPct >= EDGE_ZONE_LIMITS.lengthMax ? '4rem' : `${lengthPct}%`;
}

/**
 * Box of the edge-swipe strip as the workspace draws it on Android: percentages of the
 * container height, with the same upward bias. Used by the settings live preview.
 */
export function resolveEdgeZonePreviewBox(settings: EdgeZoneSettings): { widthPx: number; heightPct: number; topPct: number } {
  const { lengthPct, position, offsetPct, widthPx } = settings;
  return {
    widthPx,
    heightPct: lengthPct,
    topPct: Math.max(lengthPct / 2, resolveEdgeZoneCenterPct(lengthPct, position, offsetPct) - EDGE_ZONE_UP_BIAS_PCT),
  };
}

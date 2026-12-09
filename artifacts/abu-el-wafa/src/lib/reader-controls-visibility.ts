export type ReaderCollapseLevel = 0 | 1 | 2;
export type ReaderCollapseDirection = 'expand' | 'collapse';
export type FullscreenPageControlsLevel = 0 | 1 | 2;

export function normalizeFullscreenPageControlsLevel(value: unknown): FullscreenPageControlsLevel {
  return value === 1 || value === 2 ? value : 0;
}

/**
 * PDF page controls cycle through zoom, rotation, then fully collapsed.
 * Other surfaces keep a two-stage zoom/collapse cycle because they do not
 * support per-page rotation.
 */
export function nextFullscreenPageControlsLevel(
  level: FullscreenPageControlsLevel,
  twoStage = false,
): FullscreenPageControlsLevel {
  if (twoStage) return level === 0 ? 2 : 0;
  return ((level + 1) % 3) as FullscreenPageControlsLevel;
}

export interface ReaderControlsVisibility {
  collapseLevel: ReaderCollapseLevel;
  collapseDirection: ReaderCollapseDirection;
}

export function normalizeReaderControlsVisibility(
  saved: Partial<ReaderControlsVisibility>,
  legacyCollapsed: boolean,
): ReaderControlsVisibility {
  const collapseLevel = saved.collapseLevel === 0 || saved.collapseLevel === 1 || saved.collapseLevel === 2
    ? saved.collapseLevel
    : legacyCollapsed ? 1 : 2;
  return {
    collapseLevel,
    collapseDirection: collapseLevel === 2 ? 'collapse' : 'expand',
  };
}

export function nextReaderControlsVisibility(
  state: ReaderControlsVisibility,
): ReaderControlsVisibility {
  if (state.collapseLevel === 0) return { collapseLevel: 1, collapseDirection: 'expand' };
  if (state.collapseLevel === 1) return { collapseLevel: 2, collapseDirection: 'collapse' };
  return { collapseLevel: 0, collapseDirection: 'expand' };
}

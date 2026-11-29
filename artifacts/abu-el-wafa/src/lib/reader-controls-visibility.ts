export type ReaderCollapseLevel = 0 | 1 | 2;
export type ReaderCollapseDirection = 'expand' | 'collapse';
export type FullscreenPageControlsLevel = 0 | 1 | 2;

export function normalizeFullscreenPageControlsLevel(value: unknown): FullscreenPageControlsLevel {
  return value === 1 || value === 2 ? value : 0;
}

/**
 * Fullscreen uses a three-stage cycle: stage 1 shows zoom in / zoom out / fit,
 * stage 2 adds the rotate tools, the third tap collapses everything. The
 * windowed page counter keeps its two-stage collapse/expand behaviour.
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

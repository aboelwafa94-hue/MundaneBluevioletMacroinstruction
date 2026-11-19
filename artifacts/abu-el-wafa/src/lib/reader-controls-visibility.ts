export type ReaderCollapseLevel = 0 | 1 | 2;
export type ReaderCollapseDirection = 'expand' | 'collapse';
export type FullscreenPageControlsLevel = 0 | 1 | 2;

export function normalizeFullscreenPageControlsLevel(value: unknown): FullscreenPageControlsLevel {
  return value === 1 || value === 2 ? value : 0;
}

export function nextFullscreenPageControlsLevel(
  level: FullscreenPageControlsLevel,
): FullscreenPageControlsLevel {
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
  return {
    collapseLevel: saved.collapseLevel === 0 || saved.collapseLevel === 1 || saved.collapseLevel === 2
      ? saved.collapseLevel
      : legacyCollapsed ? 1 : 2,
    collapseDirection: saved.collapseDirection === 'collapse' ? 'collapse' : 'expand',
  };
}

export function nextReaderControlsVisibility(
  state: ReaderControlsVisibility,
): ReaderControlsVisibility {
  if (state.collapseLevel === 0) return { collapseLevel: 1, collapseDirection: 'expand' };
  if (state.collapseLevel === 2) return { collapseLevel: 1, collapseDirection: 'collapse' };
  return state.collapseDirection === 'expand'
    ? { collapseLevel: 2, collapseDirection: 'collapse' }
    : { collapseLevel: 0, collapseDirection: 'expand' };
}

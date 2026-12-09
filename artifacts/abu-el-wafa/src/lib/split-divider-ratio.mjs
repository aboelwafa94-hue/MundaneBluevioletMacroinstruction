export const SPLIT_PANE_MIN_RATIO = 0.08;
export const SPLIT_DIVIDER_COLLAPSE_EDGE = 0.03;

function finiteRatio(value) {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0.5;
}

export function splitRatioFromPointer(axisRatio, orientation, direction) {
  const pointerRatio = finiteRatio(axisRatio);
  const ratio = orientation === 'vertical' && direction === 'rtl'
    ? 1 - pointerRatio
    : pointerRatio;
  const bounded = Math.max(SPLIT_PANE_MIN_RATIO, Math.min(1 - SPLIT_PANE_MIN_RATIO, ratio));
  return Math.round(bounded * 10_000) / 10_000;
}

export function splitPaneToCollapseFromPointer(
  axisRatio,
  orientation,
  direction,
  edgeThreshold = SPLIT_DIVIDER_COLLAPSE_EDGE,
) {
  const pointerRatio = finiteRatio(axisRatio);
  const threshold = Math.max(0, Math.min(0.49, edgeThreshold));
  if (pointerRatio > threshold && pointerRatio < 1 - threshold) return null;

  if (orientation === 'horizontal') return pointerRatio <= threshold ? 'primary' : 'secondary';
  if (direction === 'rtl') return pointerRatio <= threshold ? 'secondary' : 'primary';
  return pointerRatio <= threshold ? 'primary' : 'secondary';
}

export function collapseWorkspacePane(layout, pane) {
  if (!layout.secondaryId) return layout;
  return {
    ...layout,
    mode: 'single',
    primaryId: pane === 'primary' ? layout.secondaryId : layout.primaryId,
    secondaryId: null,
    activePane: 'primary',
    maximizedPane: null,
    primaryViewSource: pane === 'primary' ? 'secondary' : layout.primaryViewSource ?? null,
  };
}

export const SPLIT_PANE_MIN_RATIO = 0;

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

export function splitDividerEndAxis(reason, eventAxis, latestAxis) {
  if (reason === 'pointerup' && Number.isFinite(eventAxis)) return eventAxis;
  return Number.isFinite(latestAxis) ? latestAxis : null;
}

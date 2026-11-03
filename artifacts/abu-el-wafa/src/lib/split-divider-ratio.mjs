export function splitRatioFromPointer(axisRatio, orientation, direction) {
  const ratio = orientation === 'vertical' && direction === 'rtl'
    ? 1 - axisRatio
    : axisRatio;
  return Math.max(0.2, Math.min(0.8, ratio));
}

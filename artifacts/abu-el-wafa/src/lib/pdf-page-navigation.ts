export function shouldPreserveNativeSmoothPageNavigation(options: {
  smooth: boolean;
  targetIndex: number | null;
  now: number;
  lockUntil: number;
}) {
  return options.smooth && options.targetIndex !== null && options.now < options.lockUntil;
}

export function hasReachedPageScrollTarget(position: number, target: number, tolerance = 2) {
  return Math.abs(position - target) <= tolerance;
}

export function shouldUseSmoothPageJump(smooth: boolean, distance: number, viewportExtent: number) {
  return smooth && distance <= Math.max(1, viewportExtent) * 3;
}

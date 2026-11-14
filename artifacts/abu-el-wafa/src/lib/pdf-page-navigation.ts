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

export function arrowScrollStepDistance(input: {
  viewportExtent: number;
  gain: number;
  presentationMode?: boolean;
  repeated?: boolean;
}) {
  const extent = Number.isFinite(input.viewportExtent) ? Math.max(0, input.viewportExtent) : 0;
  const gain = Number.isFinite(input.gain) ? Math.max(0, input.gain) : 1;
  const base = Math.max(48, Math.min(180, extent * 0.12));
  return base * gain * (input.presentationMode ? 1.2 : 1) * (input.repeated ? 0.7 : 1);
}

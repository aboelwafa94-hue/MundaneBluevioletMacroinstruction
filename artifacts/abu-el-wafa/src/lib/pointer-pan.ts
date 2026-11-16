export interface ScrollableSurface {
  scrollLeft: number;
  scrollTop: number;
}

/** Move the scroll surface in the same direction as the pointer drag on both axes. */
export function applyPointerPan(
  surface: ScrollableSurface,
  deltaX: number,
  deltaY: number,
  gain: number,
): void {
  if (![deltaX, deltaY, gain].every(Number.isFinite) || gain < 0) return;
  surface.scrollLeft += deltaX * gain;
  surface.scrollTop += deltaY * gain;
}

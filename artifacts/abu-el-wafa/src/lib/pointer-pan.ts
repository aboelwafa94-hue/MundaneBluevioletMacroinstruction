export interface ScrollableSurface {
  scrollLeft: number;
  scrollTop: number;
}

export interface PointerFlingStep {
  deltaX: number;
  deltaY: number;
  velocityX: number;
  velocityY: number;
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

/** Integrate one bounded frame of touch momentum, with exponential deceleration. */
export function pointerFlingStep(velocityX: number, velocityY: number, elapsedMs: number): PointerFlingStep {
  if (![velocityX, velocityY, elapsedMs].every(Number.isFinite)) {
    return { deltaX: 0, deltaY: 0, velocityX: 0, velocityY: 0 };
  }
  const elapsed = Math.max(0, Math.min(32, elapsedMs));
  const decay = Math.exp(-elapsed / 185);
  return {
    deltaX: velocityX * elapsed,
    deltaY: velocityY * elapsed,
    velocityX: velocityX * decay,
    velocityY: velocityY * decay,
  };
}

export function shouldStartPointerFling(velocityX: number, velocityY: number): boolean {
  return Number.isFinite(velocityX) && Number.isFinite(velocityY)
    && Math.hypot(velocityX, velocityY) >= 0.3;
}

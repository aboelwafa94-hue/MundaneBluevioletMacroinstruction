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

export interface PointerPanVelocity {
  velocityX: number;
  velocityY: number;
}

export interface PointerPanMovement {
  movedX: boolean;
  movedY: boolean;
}

/** Hard swipes should pass many pages, like native Android flings. */
export const MAX_POINTER_FLING_SPEED = 7;
/** Friction time constant (ms): a long tail, close to the Android scroller. */
export const POINTER_FLING_DECAY_MS = 325;
/** Safety ceiling only; the fling normally ends when its speed fades. */
export const POINTER_FLING_MAX_MS = 2600;
/** The fling keeps running until its speed (px/ms) drops below this. */
export const POINTER_FLING_STOP_SPEED = 0.08;
/** Release velocity is measured over this much recent movement. */
export const POINTER_VELOCITY_WINDOW_MS = 100;

export interface PointerPanSample { at: number; x: number; y: number }

/** Append a cumulative applied-movement sample and drop samples older than the window. */
export function pushPointerPanSample(
  samples: PointerPanSample[],
  at: number,
  appliedDeltaX: number,
  appliedDeltaY: number,
): PointerPanSample[] {
  if (![at, appliedDeltaX, appliedDeltaY].every(Number.isFinite)) return samples;
  const last = samples[samples.length - 1];
  const next = { at, x: (last?.x ?? 0) + appliedDeltaX, y: (last?.y ?? 0) + appliedDeltaY };
  const kept = samples.filter((sample) => at - sample.at <= POINTER_VELOCITY_WINDOW_MS);
  kept.push(next);
  return kept;
}

/** Release velocity (px/ms) from the recent sample window, like a native velocity tracker. */
export function pointerPanVelocityFromSamples(samples: PointerPanSample[], releaseAt: number): PointerPanVelocity | null {
  if (samples.length < 2 || !Number.isFinite(releaseAt)) return null;
  const recent = samples.filter((sample) => releaseAt - sample.at <= POINTER_VELOCITY_WINDOW_MS);
  if (recent.length < 2) return { velocityX: 0, velocityY: 0 };
  const first = recent[0];
  const last = recent[recent.length - 1];
  const span = last.at - first.at;
  if (span < 8) return null;
  return limitVelocity((last.x - first.x) / span, (last.y - first.y) / span);
}

/** Keep ordinary pointer checks, with the Windows Wacom pen-tip fallback. */
export function canStartPointerPan(input: {
  pointerType: string;
  button: number;
  buttons?: number;
  isPrimary: boolean;
  windowsDesktopInput: boolean;
}): boolean {
  if (input.pointerType === 'touch' && !input.isPrimary) return false;
  const windowsPenTipContact = input.windowsDesktopInput
    && input.pointerType === 'pen'
    && input.button === -1
    && ((input.buttons ?? 0) & 1) === 1;
  return input.button === 0 || windowsPenTipContact;
}

function limitVelocity(velocityX: number, velocityY: number): PointerPanVelocity {
  const speed = Math.hypot(velocityX, velocityY);
  if (speed <= MAX_POINTER_FLING_SPEED || speed === 0) return { velocityX, velocityY };
  const scale = MAX_POINTER_FLING_SPEED / speed;
  return { velocityX: velocityX * scale, velocityY: velocityY * scale };
}

/** Move the scroll surface in the same direction as the pointer drag on both axes. */
export function applyPointerPan(
  surface: ScrollableSurface,
  deltaX: number,
  deltaY: number,
  gain: number,
  lockHorizontal = false,
): PointerPanMovement {
  if (![deltaX, deltaY, gain].every(Number.isFinite) || gain < 0) {
    return { movedX: false, movedY: false };
  }
  const appliedDeltaX = lockHorizontal ? 0 : deltaX;
  const beforeX = surface.scrollLeft;
  const beforeY = surface.scrollTop;
  surface.scrollLeft += appliedDeltaX * gain;
  surface.scrollTop += deltaY * gain;
  return {
    movedX: Math.abs(surface.scrollLeft - beforeX) > 0.001,
    movedY: Math.abs(surface.scrollTop - beforeY) > 0.001,
  };
}

/** Estimate a bounded release velocity from recent pointer movement samples. */
export function updatePointerPanVelocity(
  previousX: number,
  previousY: number,
  deltaX: number,
  deltaY: number,
  elapsedMs: number,
  gain: number,
): PointerPanVelocity {
  if (![previousX, previousY, deltaX, deltaY, elapsedMs, gain].every(Number.isFinite)
    || elapsedMs < 0 || gain < 0) return { velocityX: 0, velocityY: 0 };
  const elapsed = Math.max(8, Math.min(32, elapsedMs));
  return limitVelocity(
    previousX * 0.35 + (deltaX * gain / elapsed) * 0.65,
    previousY * 0.35 + (deltaY * gain / elapsed) * 0.65,
  );
}

/** Reduce stale drag speed if the pointer pauses before it is released. */
export function dampPointerPanVelocity(
  velocityX: number,
  velocityY: number,
  idleMs: number,
): PointerPanVelocity {
  if (![velocityX, velocityY, idleMs].every(Number.isFinite)) {
    return { velocityX: 0, velocityY: 0 };
  }
  const decay = Math.exp(-Math.max(0, idleMs) / 90);
  return limitVelocity(velocityX * decay, velocityY * decay);
}

/** Integrate one bounded frame of pointer momentum, with exponential deceleration. */
export function pointerFlingStep(velocityX: number, velocityY: number, elapsedMs: number): PointerFlingStep {
  if (![velocityX, velocityY, elapsedMs].every(Number.isFinite)) {
    return { deltaX: 0, deltaY: 0, velocityX: 0, velocityY: 0 };
  }
  const elapsed = Math.max(0, Math.min(32, elapsedMs));
  const decay = Math.exp(-elapsed / POINTER_FLING_DECAY_MS);
  const velocity = limitVelocity(velocityX, velocityY);
  return {
    deltaX: velocity.velocityX * elapsed,
    deltaY: velocity.velocityY * elapsed,
    velocityX: velocity.velocityX * decay,
    velocityY: velocity.velocityY * decay,
  };
}

export function shouldStartPointerFling(velocityX: number, velocityY: number): boolean {
  return Number.isFinite(velocityX) && Number.isFinite(velocityY)
    && Math.hypot(velocityX, velocityY) >= 0.3;
}

export function isPointerFlingActive(velocityX: number, velocityY: number): boolean {
  return Number.isFinite(velocityX) && Number.isFinite(velocityY)
    && Math.hypot(velocityX, velocityY) >= POINTER_FLING_STOP_SPEED;
}

/** Touch can fling on tablets; Windows also supports pen and mouse drags. */
export function shouldUsePointerMomentum(pointerType: string, windowsDesktopInput: boolean): boolean {
  return pointerType === 'touch'
    || (windowsDesktopInput && (pointerType === 'pen' || pointerType === 'mouse'));
}

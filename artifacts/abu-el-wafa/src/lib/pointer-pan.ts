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

export interface PointerPanDeltaAccumulator {
  x: number;
  y: number;
}

/** Sum high-frequency touch movement until the next animation frame. */
export function accumulatePointerPanDelta(
  pending: PointerPanDeltaAccumulator,
  deltaX: number,
  deltaY: number,
): void {
  if (![deltaX, deltaY].every(Number.isFinite)) return;
  pending.x += deltaX;
  pending.y += deltaY;
}

/** Take the queued movement once per frame while retaining fractional pixels. */
export function drainPointerPanDelta(pending: PointerPanDeltaAccumulator): PointerPanDeltaAccumulator {
  const delta = { x: pending.x, y: pending.y };
  pending.x = 0;
  pending.y = 0;
  return delta;
}

/** Android finger scrolling follows the contact; desktop and other inputs keep their configured gain. */
export function pointerPanGain(
  pointerType: string,
  exactTouchScroll: boolean,
  gain: number,
  dragResistance: number,
  boost: number,
): number {
  if (exactTouchScroll && pointerType === 'touch') return 1;
  if (![gain, dragResistance, boost].every(Number.isFinite)) return 1;
  return gain * (1 - Math.max(0, Math.min(80, dragResistance)) / 100) * boost;
}

/** Hard swipes should pass many pages, like native Android flings. */
export const MAX_POINTER_FLING_SPEED = 7;
/** Friction time constant (ms): a long tail, close to the Android scroller. */
export const POINTER_FLING_DECAY_MS = 325;
/** Safety ceiling only; the fling normally ends when its speed fades. */
export const POINTER_FLING_MAX_MS = 2600;
/** Keep a finer low-speed tail so release does not end on a visible step. */
export const POINTER_FLING_STOP_SPEED = 0.025;
/** Android finger flings use a longer, gentler tail than desktop pointer pans. */
export const ANDROID_TOUCH_FLING_DECAY_MS = 420;
export const ANDROID_TOUCH_FLING_MAX_MS = 3300;
export const ANDROID_TOUCH_FLING_STOP_SPEED = 0.008;
/** A delayed Android frame must not turn into a large visible post-release jump. */
export const ANDROID_TOUCH_FLING_MAX_MOVEMENT_MS = 24;
/** Release velocity is measured over this much recent movement. */
export const POINTER_VELOCITY_WINDOW_MS = 100;
/** A frame that advances almost no time carries no movement; it must not consume the fling. */
export const POINTER_FLING_MIN_FRAME_MS = 4;
/** Preserve ordinary dropped-frame time without allowing a long background pause to jump the page. */
export const POINTER_FLING_MAX_FRAME_MS = 80;
/** Repeating a fast swipe within this window keeps part of the previous fling speed. */
export const POINTER_FLING_CARRY_MS = 320;
/** How much of the previous fling speed a repeated swipe keeps. */
export const POINTER_FLING_CARRY_FACTOR = 0.55;
/** Repeated fast swipes may run up to this speed, above a single swipe's ceiling. */
export const MAX_POINTER_FLING_CARRY_SPEED = MAX_POINTER_FLING_SPEED * 1.5;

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

/** Only Pen + Finger on Android turns a two-contact drag into a scroll fling. */
export function shouldUseAndroidTwoFingerPanMomentum(input: {
  androidAutoRouting: boolean;
  pointerMode: 'scroll' | 'write';
  fingerWritingEnabled: boolean;
  fingerOnlyEnabled: boolean;
  contactCount: number;
}): boolean {
  return input.androidAutoRouting
    && input.pointerMode === 'write'
    && input.fingerWritingEnabled
    && !input.fingerOnlyEnabled
    && input.contactCount === 2;
}

/** Ignore tiny finger-spacing noise, but treat deliberate spread/pinch as zoom. */
export function didTwoFingerGestureChangeZoom(startDistance: number, currentDistance: number): boolean {
  if (![startDistance, currentDistance].every(Number.isFinite) || startDistance <= 0 || currentDistance <= 0) return false;
  return Math.abs(currentDistance - startDistance) > Math.max(4, startDistance * 0.02);
}

/** Ignore contact-placement jitter before Android starts translating a two-finger pan. */
export const ANDROID_TWO_FINGER_PAN_START_SLOP_PX = 8;
export function didAndroidTwoFingerPanCrossSlop(
  startX: number,
  startY: number,
  currentX: number,
  currentY: number,
): boolean {
  if (![startX, startY, currentX, currentY].every(Number.isFinite)) return false;
  return Math.hypot(currentX - startX, currentY - startY) >= ANDROID_TWO_FINGER_PAN_START_SLOP_PX;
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

function limitVelocity(
  velocityX: number,
  velocityY: number,
  maxSpeed = MAX_POINTER_FLING_SPEED,
): PointerPanVelocity {
  const speed = Math.hypot(velocityX, velocityY);
  if (speed <= maxSpeed || speed === 0) return { velocityX, velocityY };
  const scale = maxSpeed / speed;
  return { velocityX: velocityX * scale, velocityY: velocityY * scale };
}

/** Move the scroll surface in the same direction as the pointer drag on both axes. */
export function applyPointerPan(
  surface: ScrollableSurface,
  deltaX: number,
  deltaY: number,
  gain: number,
  lockHorizontal = false,
  bounds?: { maxX: number; maxY: number } | null,
): PointerPanMovement {
  if (![deltaX, deltaY, gain].every(Number.isFinite) || gain < 0) {
    return { movedX: false, movedY: false };
  }
  const appliedDeltaX = lockHorizontal ? 0 : deltaX * gain;
  const appliedDeltaY = deltaY * gain;
  const beforeX = surface.scrollLeft;
  const beforeY = surface.scrollTop;
  surface.scrollLeft = beforeX + appliedDeltaX;
  surface.scrollTop = beforeY + appliedDeltaY;
  // With the scroll limits in hand the moved flags come from the clamped target,
  // so the surface is never read back after the write. Reading it back forced a
  // layout on every pointer move of a drag. The write itself is always clamped by
  // the browser, so a stale limit can only make the flags pessimistic.
  if (bounds) {
    const nextX = Math.max(0, Math.min(Math.max(0, bounds.maxX), beforeX + appliedDeltaX));
    const nextY = Math.max(0, Math.min(Math.max(0, bounds.maxY), beforeY + appliedDeltaY));
    return {
      movedX: Math.abs(nextX - beforeX) > 0.001,
      movedY: Math.abs(nextY - beforeY) > 0.001,
    };
  }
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
  decayMs = 90,
): PointerPanVelocity {
  if (![velocityX, velocityY, idleMs, decayMs].every(Number.isFinite) || decayMs <= 0) {
    return { velocityX: 0, velocityY: 0 };
  }
  const decay = Math.exp(-Math.max(0, idleMs) / decayMs);
  return limitVelocity(velocityX * decay, velocityY * decay);
}

/** Integrate one bounded frame of pointer momentum with exact exponential deceleration. */
export function pointerFlingStep(
  velocityX: number,
  velocityY: number,
  elapsedMs: number,
  maxSpeed = MAX_POINTER_FLING_SPEED,
  decayMs = POINTER_FLING_DECAY_MS,
  options: { decayFromFullElapsed?: boolean; maxMovementMs?: number } = {},
): PointerFlingStep {
  if (![velocityX, velocityY, elapsedMs, maxSpeed, decayMs].every(Number.isFinite) || decayMs <= 0) {
    return { deltaX: 0, deltaY: 0, velocityX: 0, velocityY: 0 };
  }
  const requestedMovementLimit = options.maxMovementMs ?? POINTER_FLING_MAX_FRAME_MS;
  const movementLimit = Number.isFinite(requestedMovementLimit)
    ? Math.max(0, requestedMovementLimit)
    : POINTER_FLING_MAX_FRAME_MS;
  const elapsedForMovement = Math.max(0, Math.min(movementLimit, elapsedMs));
  const elapsedForDecay = options.decayFromFullElapsed
    ? Math.max(0, elapsedMs)
    : elapsedForMovement;
  const movementDecay = Math.exp(-elapsedForMovement / decayMs);
  const velocityDecay = Math.exp(-elapsedForDecay / decayMs);
  const velocity = limitVelocity(velocityX, velocityY, maxSpeed);
  return {
    // Bound one visible movement after a delayed frame, but keep Android's
    // velocity curve tied to real elapsed time so it cannot resume too fast.
    deltaX: velocity.velocityX * decayMs * (1 - movementDecay),
    deltaY: velocity.velocityY * decayMs * (1 - movementDecay),
    velocityX: velocity.velocityX * velocityDecay,
    velocityY: velocity.velocityY * velocityDecay,
  };
}

/** Keep a fling inside the scrollable range while its position stays a float. */
export function clampFlingPosition(position: number, max: number): number {
  if (!Number.isFinite(position) || !Number.isFinite(max)) return 0;
  return Math.max(0, Math.min(Math.max(0, max), position));
}

/**
 * Keep a fling running through a frame that moved nothing.
 * A zero-time or rounded frame is not the end of the document, so only the scroll edge stops an axis.
 */
export function flingAxisVelocity(
  velocity: number,
  delta: number,
  moved: boolean,
  position: number,
  max: number,
): number {
  if (![velocity, delta, position, max].every(Number.isFinite)) return 0;
  if (moved) return velocity;
  const atEdge = delta > 0 ? position >= max - 0.5 : position <= 0.5;
  return atEdge ? 0 : velocity;
}

/** A fast swipe repeated soon after a fling keeps part of that fling's speed, so repeats accelerate. */
export function carryFlingSpeed(velocity: number, previousVelocity: number, sinceMs: number): number {
  if (![velocity, previousVelocity, sinceMs].every(Number.isFinite) || velocity === 0) return velocity;
  if (sinceMs < 0 || sinceMs > POINTER_FLING_CARRY_MS) return velocity;
  if (previousVelocity === 0 || Math.sign(previousVelocity) !== Math.sign(velocity)) return velocity;
  const carried = Math.abs(velocity) + Math.abs(previousVelocity) * POINTER_FLING_CARRY_FACTOR;
  return Math.sign(velocity) * Math.min(MAX_POINTER_FLING_CARRY_SPEED, carried);
}

/** Merge release velocity with a recent fling only for input paths that use burst carry. */
export function pointerFlingVelocityAfterRelease(
  velocityX: number,
  velocityY: number,
  previousVelocityX: number,
  previousVelocityY: number,
  sinceMs: number,
  carryPrevious: boolean,
): PointerPanVelocity {
  if (!carryPrevious) return limitVelocity(velocityX, velocityY);
  return {
    velocityX: carryFlingSpeed(velocityX, previousVelocityX, sinceMs),
    velocityY: carryFlingSpeed(velocityY, previousVelocityY, sinceMs),
  };
}

export function shouldStartPointerFling(velocityX: number, velocityY: number): boolean {
  return Number.isFinite(velocityX) && Number.isFinite(velocityY)
    && Math.hypot(velocityX, velocityY) >= 0.3;
}

/** A two-finger release can fling after real page translation, even if the same gesture also pinched. */
export function shouldStartAndroidTwoFingerReleaseFling(input: {
  eventType: string;
  contactCount: number;
  panStarted: boolean;
  velocityX: number;
  velocityY: number;
}): boolean {
  return input.eventType === 'pointerup'
    && input.contactCount === 2
    && input.panStarted
    && shouldStartPointerFling(input.velocityX, input.velocityY);
}

export function isPointerFlingActive(
  velocityX: number,
  velocityY: number,
  stopSpeed = POINTER_FLING_STOP_SPEED,
): boolean {
  return Number.isFinite(velocityX) && Number.isFinite(velocityY)
    && Number.isFinite(stopSpeed) && stopSpeed >= 0
    && Math.hypot(velocityX, velocityY) >= stopSpeed;
}

/** Touch can fling on tablets; Windows also supports pen and mouse drags. */
export function shouldUsePointerMomentum(pointerType: string, windowsDesktopInput: boolean): boolean {
  return pointerType === 'touch'
    || (windowsDesktopInput && (pointerType === 'pen' || pointerType === 'mouse'));
}

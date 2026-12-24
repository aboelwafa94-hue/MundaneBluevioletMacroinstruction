import test from 'node:test';
import assert from 'node:assert/strict';
import {
  accumulatePointerPanDelta, applyPointerPan, carryFlingSpeed, clampFlingPosition, dampPointerPanVelocity, drainPointerPanDelta,
  didAndroidTwoFingerPanCrossSlop, didTwoFingerGestureChangeZoom, flingAxisVelocity, isPointerFlingActive, pointerPanGain,
  pointerFlingStep, pointerFlingVelocityAfterRelease, shouldStartPointerFling, ANDROID_TOUCH_FLING_DECAY_MS, ANDROID_TOUCH_FLING_MAX_MS,
  ANDROID_TOUCH_FLING_MAX_MOVEMENT_MS, ANDROID_TOUCH_FLING_STOP_SPEED, MAX_POINTER_FLING_CARRY_SPEED, MAX_POINTER_FLING_SPEED,
  POINTER_FLING_CARRY_MS, POINTER_FLING_DECAY_MS, POINTER_FLING_MAX_FRAME_MS, POINTER_FLING_MIN_FRAME_MS, POINTER_FLING_STOP_SPEED,
  shouldStartAndroidTwoFingerReleaseFling, shouldUseAndroidTwoFingerPanMomentum,
} from './pointer-pan.ts';

/** The fling loop as the workspace runs it now: float position, one write per frame, no read-back. */
function simulateGlide(
  releaseVelocity: number,
  frameMs: number,
  pageHeight = 1779,
  decayMs = POINTER_FLING_DECAY_MS,
  stopSpeed = POINTER_FLING_STOP_SPEED,
  decayFromFullElapsed = false,
) {
  let velocity = releaseVelocity;
  let position = 0;
  let elapsedTotal = 0;
  const max = pageHeight * 40;
  const frames: { delta: number; position: number }[] = [];
  for (let i = 0; i < 2000; i += 1) {
    const step = pointerFlingStep(0, velocity, frameMs, MAX_POINTER_FLING_SPEED, decayMs, { decayFromFullElapsed });
    const next = clampFlingPosition(position + step.deltaY, max);
    const moved = Math.abs(next - position) > 0.0001;
    const delta = next - position;
    position = next;
    elapsedTotal += frameMs;
    if (moved) frames.push({ delta, position });
    velocity = flingAxisVelocity(step.velocityY, step.deltaY, moved, next, max);
    if (!isPointerFlingActive(0, velocity, stopSpeed)) break;
  }
  return { position, frames, elapsedTotal };
}

/** Run the same frame loop the workspace uses, starting with a frame that advanced no time. */
function simulateFling(releaseVelocity: number, frameMs = 16, pageHeight = 1779) {
  let velocity = releaseVelocity;
  let position = 0;
  const max = pageHeight * 40;
  let first = true;
  for (let i = 0; i < 400; i += 1) {
    const elapsed = first ? 0 : frameMs;
    first = false;
    if (elapsed < POINTER_FLING_MIN_FRAME_MS) continue;
    const step = pointerFlingStep(0, velocity, elapsed);
    const surface = { scrollTop: position, scrollLeft: 0 };
    const movement = applyPointerPan(surface, 0, step.deltaY, 1);
    position = surface.scrollTop;
    velocity = flingAxisVelocity(step.velocityY, step.deltaY, movement.movedY, position, max);
    if (!isPointerFlingActive(0, velocity)) break;
  }
  return position;
}

test('a fast swipe keeps its inertia after release instead of dying on the first frame', () => {
  const distance = simulateFling(4);
  assert.ok(distance > 1200, `fast swipe should carry more than one page, got ${distance}`);
  assert.ok(distance < 2600, `fast swipe should fade, got ${distance}`);
});

test('a slow drag releases almost no inertia, so it stays precise', () => {
  assert.equal(shouldStartPointerFling(0.2, 0), false);
  assert.ok(simulateFling(0.2) < simulateFling(4) / 10);
});

test('Android finger tracking stays 1:1 while other pointer settings remain unchanged', () => {
  assert.equal(pointerPanGain('touch', true, 1.5525, 65, 2.8), 1);
  assert.ok(Math.abs(pointerPanGain('touch', false, 1.5, 20, 2) - 2.4) < 1e-9);
  assert.ok(Math.abs(pointerPanGain('pen', true, 1.5, 20, 2) - 2.4) < 1e-9);
});

test('two-finger scroll momentum is limited to Android Pen + Finger mode', () => {
  const penAndFinger = {
    androidAutoRouting: true,
    pointerMode: 'write' as const,
    fingerWritingEnabled: true,
    fingerOnlyEnabled: false,
    contactCount: 2,
  };
  assert.equal(shouldUseAndroidTwoFingerPanMomentum(penAndFinger), true);
  assert.equal(shouldUseAndroidTwoFingerPanMomentum({ ...penAndFinger, fingerOnlyEnabled: true }), false);
  assert.equal(shouldUseAndroidTwoFingerPanMomentum({ ...penAndFinger, pointerMode: 'scroll' }), false);
  assert.equal(shouldUseAndroidTwoFingerPanMomentum({ ...penAndFinger, contactCount: 1 }), false);
  assert.equal(shouldUseAndroidTwoFingerPanMomentum({ ...penAndFinger, androidAutoRouting: false }), false);
});

test('a two-finger page pan can keep its release fling when zoom also changed', () => {
  assert.equal(shouldStartAndroidTwoFingerReleaseFling({
    eventType: 'pointerup', contactCount: 2, panStarted: true, velocityX: 0.8, velocityY: 1.4,
  }), true);
  assert.equal(shouldStartAndroidTwoFingerReleaseFling({
    eventType: 'pointerup', contactCount: 2, panStarted: false, velocityX: 0.8, velocityY: 1.4,
  }), false, 'a centered pinch without page translation must not fling');
  assert.equal(shouldStartAndroidTwoFingerReleaseFling({
    eventType: 'pointercancel', contactCount: 2, panStarted: true, velocityX: 0.8, velocityY: 1.4,
  }), false);
  assert.equal(shouldStartAndroidTwoFingerReleaseFling({
    eventType: 'pointerup', contactCount: 2, panStarted: true, velocityX: 0.1, velocityY: 0.1,
  }), false, 'slow releases remain precise');
});

test('two-finger movement distinguishes a real pinch from small spacing noise', () => {
  assert.equal(didTwoFingerGestureChangeZoom(180, 183), false);
  assert.equal(didTwoFingerGestureChangeZoom(180, 185), true);
  assert.equal(didTwoFingerGestureChangeZoom(180, 174), true);
});

test('Android two-finger pan ignores touch placement jitter until the center moves deliberately', () => {
  assert.equal(didAndroidTwoFingerPanCrossSlop(100, 100, 105, 104), false);
  assert.equal(didAndroidTwoFingerPanCrossSlop(100, 100, 108, 100), true);
  assert.equal(didAndroidTwoFingerPanCrossSlop(100, 100, 100, 92), true);
  assert.equal(didAndroidTwoFingerPanCrossSlop(100, 100, Number.NaN, 100), false);
});

test('frame-coalesced finger deltas preserve exact fractional distance at 1:1', () => {
  const surface = { scrollLeft: 0, scrollTop: 100 };
  const pending = { x: 0, y: 0 };
  accumulatePointerPanDelta(pending, 0.25, 8.5);
  accumulatePointerPanDelta(pending, -1.75, 12.25);
  accumulatePointerPanDelta(pending, 1.5, -0.25);
  const frameDelta = drainPointerPanDelta(pending);
  applyPointerPan(surface, frameDelta.x, frameDelta.y, 1);
  assert.equal(surface.scrollLeft, 0);
  assert.equal(surface.scrollTop, 120.5);
});

test('the finer stop threshold adds only a short, low-speed deceleration tail', () => {
  assert.equal(POINTER_FLING_STOP_SPEED, 0.025);
  assert.equal(isPointerFlingActive(POINTER_FLING_STOP_SPEED, 0), true);
  assert.equal(isPointerFlingActive(POINTER_FLING_STOP_SPEED - 0.001, 0), false);
  const addedTailMs = POINTER_FLING_DECAY_MS * Math.log(0.05 / POINTER_FLING_STOP_SPEED);
  const addedTravelPx = (0.05 - POINTER_FLING_STOP_SPEED) * POINTER_FLING_DECAY_MS;
  assert.ok(addedTailMs > 220 && addedTailMs < 230, `extra tail ${addedTailMs}ms`);
  assert.ok(addedTravelPx < 9, `extra drift ${addedTravelPx}px`);
});

test('Android release velocity uses the same decay as its glide for a smooth handoff', () => {
  const idleMs = 16;
  const velocity = 4;
  const android = dampPointerPanVelocity(velocity, 0, idleMs, ANDROID_TOUCH_FLING_DECAY_MS);
  const desktop = dampPointerPanVelocity(velocity, 0, idleMs);
  assert.ok(Math.abs(android.velocityX - velocity * Math.exp(-idleMs / ANDROID_TOUCH_FLING_DECAY_MS)) < 1e-9);
  assert.ok(android.velocityX > desktop.velocityX, 'Android should not brake abruptly at finger release');
  assert.equal(dampPointerPanVelocity(velocity, 0, idleMs, 0).velocityX, 0);
});

test('Android touch flings ease out longer and finish with sub-pixel movement', () => {
  assert.equal(ANDROID_TOUCH_FLING_DECAY_MS, 420);
  assert.equal(ANDROID_TOUCH_FLING_STOP_SPEED, 0.008);
  assert.equal(ANDROID_TOUCH_FLING_MAX_MS, 3300);
  const frame60 = 1000 / 60;
  const frame120 = 1000 / 120;
  const normal = simulateGlide(4, frame60);
  const release60 = dampPointerPanVelocity(4, 0, frame60, ANDROID_TOUCH_FLING_DECAY_MS).velocityX;
  const release120 = dampPointerPanVelocity(4, 0, frame120, ANDROID_TOUCH_FLING_DECAY_MS).velocityX;
  const android = simulateGlide(
    release60, frame60, 1779, ANDROID_TOUCH_FLING_DECAY_MS, ANDROID_TOUCH_FLING_STOP_SPEED, true,
  );
  const android120 = simulateGlide(
    release120, frame120, 1779, ANDROID_TOUCH_FLING_DECAY_MS, ANDROID_TOUCH_FLING_STOP_SPEED, true,
  );
  assert.ok(android.position > normal.position * 1.2, 'Android should not feel like the glide is braking early');
  assert.ok(
    Math.abs(android.position - android120.position) / android.position < 0.03,
    `Android 60Hz ${android.position} vs 120Hz ${android120.position}`,
  );
  assert.ok(android.elapsedTotal > normal.elapsedTotal, 'Android should keep easing for longer');
  assert.ok(android.elapsedTotal < ANDROID_TOUCH_FLING_MAX_MS, 'the extended glide must remain bounded');
  assert.ok(Math.abs(android.frames.at(-1)!.delta) < 0.2, 'the final movement should be nearly imperceptible');
});

test('a frame that moved nothing only ends the fling at the scroll edge', () => {
  assert.equal(flingAxisVelocity(3, 48, false, 400, 1000), 3);
  assert.equal(flingAxisVelocity(3, 48, true, 400, 1000), 3);
  assert.equal(flingAxisVelocity(3, 48, false, 1000, 1000), 0);
  assert.equal(flingAxisVelocity(3, -48, false, 0, 1000), 0);
  assert.equal(flingAxisVelocity(3, -48, false, 400, 1000), 3);
});

test('repeated fast swipes add speed, capped, and only in the same direction and window', () => {
  const repeated = carryFlingSpeed(4, 3, 120);
  assert.ok(repeated > 4);
  assert.ok(repeated <= MAX_POINTER_FLING_CARRY_SPEED);
  assert.equal(carryFlingSpeed(4, 3, POINTER_FLING_CARRY_MS + 1), 4);
  assert.equal(carryFlingSpeed(4, -3, 120), 4);
  assert.equal(carryFlingSpeed(4, 0, 120), 4);
  const third = carryFlingSpeed(repeated, repeated, 120);
  assert.ok(third > repeated);
  assert.ok(third <= MAX_POINTER_FLING_CARRY_SPEED);
  assert.ok(MAX_POINTER_FLING_CARRY_SPEED > MAX_POINTER_FLING_SPEED);
});

test('Android touch releases do not stack the cancelled fling velocity', () => {
  assert.deepEqual(
    pointerFlingVelocityAfterRelease(4, -1, 3, -2, 120, false),
    { velocityX: 4, velocityY: -1 },
  );
  const carried = pointerFlingVelocityAfterRelease(4, -1, 3, -2, 120, true);
  assert.ok(carried.velocityX > 4);
  assert.ok(Math.abs(carried.velocityY) > 1);
  assert.ok(Math.hypot(carried.velocityX, carried.velocityY) <= MAX_POINTER_FLING_CARRY_SPEED);
});

test('three repeated fast swipes travel further than one', () => {
  const first = simulateFling(4);
  const second = simulateFling(carryFlingSpeed(4, 4, 150));
  const third = simulateFling(carryFlingSpeed(carryFlingSpeed(4, 4, 150), 6, 150));
  assert.ok(second > first);
  assert.ok(third > second);
});

test('a glide travels the same distance at 60Hz and 120Hz', () => {
  const at60 = simulateGlide(4, 1000 / 60).position;
  const at120 = simulateGlide(4, 1000 / 120).position;
  assert.ok(Math.abs(at60 - at120) / at60 < 0.03, `60Hz ${at60} vs 120Hz ${at120}`);
  const at90 = simulateGlide(4, 1000 / 90).position;
  assert.ok(Math.abs(at60 - at90) / at60 < 0.03, `60Hz ${at60} vs 90Hz ${at90}`);
});

test('fling distance is independent of frame grouping and includes normal frame gaps', () => {
  const first = pointerFlingStep(4, 0, 16);
  const split = pointerFlingStep(first.velocityX, 0, 50);
  const combined = pointerFlingStep(4, 0, 66);
  assert.ok(Math.abs(first.deltaX + split.deltaX - combined.deltaX) < 1e-9);
  assert.equal(POINTER_FLING_MAX_FRAME_MS, 80);
  const delayed = pointerFlingStep(4, 0, 200);
  const bounded = pointerFlingStep(4, 0, POINTER_FLING_MAX_FRAME_MS);
  assert.deepEqual(delayed, bounded, 'long pauses should be bounded rather than causing a large jump');
});

test('Android deceleration uses full elapsed time while bounding a delayed-frame movement', () => {
  const delayed = pointerFlingStep(4, 0, 200, MAX_POINTER_FLING_SPEED, ANDROID_TOUCH_FLING_DECAY_MS, {
    decayFromFullElapsed: true,
  });
  const boundedMovement = pointerFlingStep(
    4, 0, POINTER_FLING_MAX_FRAME_MS, MAX_POINTER_FLING_SPEED, ANDROID_TOUCH_FLING_DECAY_MS,
  );
  assert.equal(delayed.deltaX, boundedMovement.deltaX, 'a delayed frame must not jump by more than the movement bound');
  assert.ok(
    delayed.velocityX < boundedMovement.velocityX,
    'the Android velocity must still decay through the full time gap',
  );
});

test('Android flings cap visible movement after a delayed frame without restarting speed', () => {
  const delayed = pointerFlingStep(
    0, 4, 133, MAX_POINTER_FLING_SPEED, ANDROID_TOUCH_FLING_DECAY_MS,
    { decayFromFullElapsed: true, maxMovementMs: ANDROID_TOUCH_FLING_MAX_MOVEMENT_MS },
  );
  const boundedMovement = pointerFlingStep(
    0, 4, ANDROID_TOUCH_FLING_MAX_MOVEMENT_MS, MAX_POINTER_FLING_SPEED, ANDROID_TOUCH_FLING_DECAY_MS,
  );
  assert.equal(ANDROID_TOUCH_FLING_MAX_MOVEMENT_MS, 24);
  assert.equal(delayed.deltaY, boundedMovement.deltaY, 'a late frame must move no farther than the Android cap');
  assert.ok(
    delayed.velocityY < boundedMovement.velocityY,
    'velocity must still decay through the full frame gap',
  );
});

test('no frame in the middle of a glide stands still, and the last one is a fraction of a pixel step', () => {
  const { frames } = simulateGlide(5, 1000 / 60);
  assert.ok(frames.length > 30);
  for (const frame of frames) assert.ok(Math.abs(frame.delta) > 0.05, `dead frame with delta ${frame.delta}`);
  const last = Math.abs(frames[frames.length - 1].delta);
  const first = Math.abs(frames[0].delta);
  assert.ok(POINTER_FLING_STOP_SPEED < 0.05, 'the glide should continue into a finer low-speed tail');
  assert.ok(last < 0.5, `final step ${last}px should be hard to perceive`);
  assert.ok(last < first / 10, `final step ${last} is not a gentle tail from ${first}`);
  // Deceleration is monotonic: no frame moves further than the one before it.
  for (let i = 1; i < frames.length; i += 1) {
    assert.ok(Math.abs(frames[i].delta) <= Math.abs(frames[i - 1].delta) + 1e-6);
  }
});

test('the glide keeps sub-pixel positions instead of rounding to whole pixels', () => {
  const { frames } = simulateGlide(1.5, 1000 / 60);
  const fractional = frames.filter((frame) => Math.abs(frame.position - Math.round(frame.position)) > 0.01);
  assert.ok(fractional.length > 10, 'slow glide should sit on fractional offsets');
  const smallest = Math.min(...frames.map((frame) => Math.abs(frame.delta)));
  assert.ok(smallest < 1, `smallest step ${smallest}px would be rounded away`);
});

test('the glide stops at the scroll edge instead of pushing past it', () => {
  const max = 300;
  let position = 0;
  let velocity = 6;
  for (let i = 0; i < 500; i += 1) {
    const step = pointerFlingStep(0, velocity, 1000 / 60);
    const next = clampFlingPosition(position + step.deltaY, max);
    const moved = Math.abs(next - position) > 0.0001;
    position = next;
    velocity = flingAxisVelocity(step.velocityY, step.deltaY, moved, next, max);
    if (!isPointerFlingActive(0, velocity)) break;
  }
  assert.equal(position, max);
  assert.equal(velocity, 0);
  assert.equal(clampFlingPosition(-40, max), 0);
  assert.equal(clampFlingPosition(900, max), max);
  assert.equal(clampFlingPosition(Number.NaN, max), 0);
});

test('a drag that knows its scroll limits reports movement without reading the surface back', () => {
  const atLeftEdge = { scrollLeft: 0, scrollTop: 0 };
  assert.deepEqual(
    applyPointerPan(atLeftEdge, -24, 36, 1.5, false, { maxX: 500, maxY: 500 }),
    { movedX: false, movedY: true },
  );
  // The write itself is left to the browser to clamp; only the flags use the limits.
  assert.equal(atLeftEdge.scrollLeft, -36);
  assert.deepEqual(
    applyPointerPan({ scrollLeft: 100, scrollTop: 100 }, 20, -20, 1, false, { maxX: 500, maxY: 500 }),
    { movedX: true, movedY: true },
  );
  assert.deepEqual(
    applyPointerPan({ scrollLeft: 0, scrollTop: 500 }, 0, 40, 1, false, { maxX: 500, maxY: 500 }),
    { movedX: false, movedY: false },
  );
  assert.deepEqual(
    applyPointerPan({ scrollLeft: 200, scrollTop: 200 }, 40, 40, 1, true, { maxX: 500, maxY: 500 }),
    { movedX: false, movedY: true },
  );
});

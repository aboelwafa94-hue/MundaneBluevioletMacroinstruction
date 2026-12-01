import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPointerPan, carryFlingSpeed, flingAxisVelocity, isPointerFlingActive, pointerFlingStep,
  shouldStartPointerFling, MAX_POINTER_FLING_CARRY_SPEED, MAX_POINTER_FLING_SPEED,
  POINTER_FLING_CARRY_MS, POINTER_FLING_MIN_FRAME_MS,
} from './pointer-pan.ts';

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

test('three repeated fast swipes travel further than one', () => {
  const first = simulateFling(4);
  const second = simulateFling(carryFlingSpeed(4, 4, 150));
  const third = simulateFling(carryFlingSpeed(carryFlingSpeed(4, 4, 150), 6, 150));
  assert.ok(second > first);
  assert.ok(third > second);
});

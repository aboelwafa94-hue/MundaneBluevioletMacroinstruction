import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldSnapPresenterPointer } from './presenter-pointer-snap.mjs';

test('continuous movement keeps gliding', () => {
  assert.equal(shouldSnapPresenterPointer(1000, 1016, 'pointermove'), false);
});
test('a gap after a pen lift snaps to the new position', () => {
  assert.equal(shouldSnapPresenterPointer(1000, 1500, 'pointermove'), true);
});
test('pointerdown and first event snap', () => {
  assert.equal(shouldSnapPresenterPointer(1000, 1010, 'pointerdown'), true);
  assert.equal(shouldSnapPresenterPointer(0, 50, 'pointermove'), true);
});

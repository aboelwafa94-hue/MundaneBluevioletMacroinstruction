import assert from 'node:assert/strict';
import test from 'node:test';
import { shouldStartNewPenSegment } from './pen-settings.ts';

const base = { maxGapPx: 24, androidAutoInputRouting: false, pointCount: 50 };

test('fast pen strokes with bursty coalesced timing stay one stroke', () => {
  for (const elapsedMs of [8, 16, 33, 120, 250, 600, 900]) {
    for (const gapPx of [30, 90, 150, 300]) {
      assert.equal(shouldStartNewPenSegment({ ...base, gapPx, elapsedMs, pointerType: 'pen' }), false);
    }
  }
});

test('a pen that stalls for over a second then jumps far still splits', () => {
  assert.equal(shouldStartNewPenSegment({ ...base, gapPx: 300, elapsedMs: 1500, pointerType: 'pen' }), true);
});

test('touch and mouse keep the 200 ms rule', () => {
  for (const pointerType of ['touch', 'mouse', undefined]) {
    assert.equal(shouldStartNewPenSegment({ ...base, gapPx: 300, elapsedMs: 250, pointerType }), true);
    assert.equal(shouldStartNewPenSegment({ ...base, gapPx: 300, elapsedMs: 100, pointerType }), false);
  }
});

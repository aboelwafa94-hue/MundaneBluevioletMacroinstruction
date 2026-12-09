import assert from 'node:assert/strict';
import { test } from 'node:test';
import { orderAndDedupePointerSamples, shouldStartNewPenSegment } from './pen-settings';

type Sample = {
  pointerId: number;
  timeStamp: number;
  clientX: number;
  clientY: number;
  pressure: number;
  buttons: number;
};

const sample = (timeStamp: number, clientX: number, pressure = 0.5): Sample => ({
  pointerId: 7,
  timeStamp,
  clientX,
  clientY: 10,
  pressure,
  buttons: 1,
});

test('coalesced samples are chronological and exact terminal duplicates are removed', () => {
  const early = sample(10, 12);
  const middle = sample(20, 24);
  const late = sample(30, 36);
  assert.deepEqual(
    orderAndDedupePointerSamples([late, middle, early, middle], late),
    [early, middle, late],
  );
});

test('same-position samples with different pressure remain available', () => {
  const first = sample(20, 24, 0.3);
  const changedPressure = sample(20, 24, 0.8);
  assert.deepEqual(orderAndDedupePointerSamples([first, changedPressure]), [first, changedPressure]);
});

test('the terminal sample is used when a browser provides no coalesced events', () => {
  const terminal = sample(30, 36);
  assert.deepEqual(orderAndDedupePointerSamples([], terminal), [terminal]);
});

test('fast pen movement stays connected; only a large jump after a long pause splits desktop strokes', () => {
  assert.equal(shouldStartNewPenSegment({
    gapPx: 40, maxGapPx: 24, elapsedMs: 16, androidAutoInputRouting: false, pointCount: 2,
  }), false);
  assert.equal(shouldStartNewPenSegment({
    gapPx: 25, maxGapPx: 24, elapsedMs: 80, androidAutoInputRouting: false, pointCount: 2,
  }), false);
  assert.equal(shouldStartNewPenSegment({
    gapPx: 80, maxGapPx: 24, elapsedMs: 16, androidAutoInputRouting: false, pointCount: 2,
  }), false);
  assert.equal(shouldStartNewPenSegment({
    gapPx: 24, maxGapPx: 24, elapsedMs: 16, androidAutoInputRouting: false, pointCount: 2,
  }), false);
  assert.equal(shouldStartNewPenSegment({
    gapPx: 80, maxGapPx: 24, elapsedMs: 240, androidAutoInputRouting: false, pointCount: 2,
  }), false);
  assert.equal(shouldStartNewPenSegment({
    gapPx: 120, maxGapPx: 24, elapsedMs: 240, androidAutoInputRouting: false, pointCount: 2,
  }), true);
  assert.equal(shouldStartNewPenSegment({
    gapPx: 300, maxGapPx: 24, elapsedMs: 16, androidAutoInputRouting: false, pointCount: 2,
  }), false);
  assert.equal(shouldStartNewPenSegment({
    gapPx: 80, maxGapPx: 24, elapsedMs: 80, androidAutoInputRouting: false, pointCount: 1,
  }), false);
  assert.equal(shouldStartNewPenSegment({
    gapPx: 80, maxGapPx: 24, elapsedMs: 80, androidAutoInputRouting: true, pointCount: 2,
  }), false);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { pageAtScrubberProgress, pageScrubberProgress } from './pdf-page-scrubber';

test('maps page numbers to a stable scrubber position', () => {
  assert.equal(pageScrubberProgress(1, 101), 0);
  assert.equal(pageScrubberProgress(51, 101), 0.5);
  assert.equal(pageScrubberProgress(101, 101), 1);
  assert.equal(pageScrubberProgress(30, 1), 0);
});

test('maps a dragged scrubber position to a bounded page number', () => {
  assert.equal(pageAtScrubberProgress(0, 101), 1);
  assert.equal(pageAtScrubberProgress(0.5, 101), 51);
  assert.equal(pageAtScrubberProgress(1, 101), 101);
  assert.equal(pageAtScrubberProgress(-2, 6), 1);
  assert.equal(pageAtScrubberProgress(3, 6), 6);
  assert.equal(pageAtScrubberProgress(Number.NaN, 6), 1);
  assert.equal(pageAtScrubberProgress(0.7, 1), 1);
});

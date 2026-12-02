import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isUsablePageSize, lookaheadPages, mergeLookaheadTargets, mergeMeasuredSizes, retryDelayAfterFailure, roundPageSize, samePageSize, shouldApplyMeasurement, shouldPauseLookahead,
} from './page-size-cache.ts';

test('a fallback layout size is never persisted as a measured size', () => {
  const measured = new Map([[0, { w: 672, h: 950.4 }]]);
  const merged = mergeMeasuredSizes(null, measured, 3);
  assert.deepEqual(merged[0], [672, 950.4]);
  assert.equal(merged[1], null);
  assert.equal(merged[2], null);
});

test('stored sizes survive a merge until a real measurement replaces them', () => {
  const stored = [[672, 950.4], [842, 595], null];
  const merged = mergeMeasuredSizes(stored, new Map([[1, { w: 595, h: 842 }]]), 3);
  assert.deepEqual(merged[0], [672, 950.4]);
  assert.deepEqual(merged[1], [595, 842]);
  assert.equal(merged[2], null);
});

test('a stored size never blocks the first real measurement', () => {
  assert.equal(shouldApplyMeasurement(undefined, { w: 672, h: 950.4 }, false), true);
  assert.equal(shouldApplyMeasurement({ w: 595, h: 842 }, { w: 672, h: 950.4 }, false), true);
});

test('a repeated identical measurement is ignored, a changed one is applied', () => {
  assert.equal(shouldApplyMeasurement({ w: 672, h: 950.4 }, { w: 672.2, h: 950.5 }, false), false);
  assert.equal(shouldApplyMeasurement({ w: 672, h: 950.4 }, { w: 950.4, h: 672 }, false), true);
  assert.equal(shouldApplyMeasurement({ w: 672, h: 950.4 }, { w: 672, h: 950.4 }, true), true);
});

test('mixed page geometry is preserved per page', () => {
  const measured = new Map([
    [0, { w: 842, h: 595 }],
    [1, { w: 672, h: 950.4 }],
    [2, { w: 672, h: 950.4 }],
  ]);
  const merged = mergeMeasuredSizes(null, measured, 3);
  assert.deepEqual(merged, [[842, 595], [672, 950.4], [672, 950.4]]);
});

test('lookahead covers the window ahead of the reader and skips measured pages', () => {
  assert.deepEqual(lookaheadPages(3, 10, 4, () => false), [3, 4, 5, 6]);
  assert.deepEqual(lookaheadPages(3, 10, 4, (index) => index === 3), [3, 5, 6]);
  assert.deepEqual(lookaheadPages(9, 10, 4, () => false), [9, 10]);
  assert.deepEqual(lookaheadPages(1, 1, 24, () => false), [1]);
  assert.deepEqual(lookaheadPages(1, 0, 24, () => false), []);
  assert.deepEqual(lookaheadPages(1, 10, 0, () => false), []);
});

test('page sizes are validated and rounded before use', () => {
  assert.equal(isUsablePageSize(672, 950.4), true);
  assert.equal(isUsablePageSize(0, 950), false);
  assert.equal(isUsablePageSize(Number.NaN, 950), false);
  assert.equal(isUsablePageSize(-1, 950), false);
  assert.deepEqual(roundPageSize(671.666, 950.4444), { w: 671.67, h: 950.44 });
  assert.equal(samePageSize({ w: 672, h: 950.4 }, { w: 672.3, h: 950.2 }), true);
  assert.equal(samePageSize({ w: 672, h: 950.4 }, { w: 950.4, h: 672 }), false);
});

test('a moving reader pauses the lookahead and it resumes when still', () => {
  assert.equal(shouldPauseLookahead(50, 140), true);
  assert.equal(shouldPauseLookahead(139, 140), true);
  assert.equal(shouldPauseLookahead(140, 140), false);
  assert.equal(shouldPauseLookahead(Number.POSITIVE_INFINITY, 140), false);
});

test('retry is bounded and stops on a document that keeps failing', () => {
  assert.equal(retryDelayAfterFailure(1, 600, 3), 600);
  assert.equal(retryDelayAfterFailure(2, 600, 3), 600);
  assert.equal(retryDelayAfterFailure(3, 600, 3), null);
  assert.equal(retryDelayAfterFailure(1, 0, 3), null);
});

test('lookahead also covers pages just behind the reader so a paused pass can finish them', () => {
  assert.deepEqual(lookaheadPages(27, 40, 3, () => false, 4), [23, 24, 25, 26, 27, 28, 29]);
  assert.deepEqual(lookaheadPages(2, 40, 3, () => false, 4), [1, 2, 3, 4]);
  assert.deepEqual(lookaheadPages(27, 40, 3, () => false), [27, 28, 29]);
});

test('lookahead bridges unmeasured gaps left behind after a fast page change', () => {
  const measured = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23]);
  assert.deepEqual(lookaheadPages(30, 40, 3, (index) => measured.has(index), 4), [25, 26, 27, 28, 29, 30, 31, 32]);
});

test('pending lookahead targets survive a cancelled pass and drop completed pages', () => {
  assert.deepEqual(
    mergeLookaheadTargets([2, 3, 4, 5], [5, 6, 7], 10, (index) => index === 2),
    [5, 6, 7, 2, 4],
  );
});

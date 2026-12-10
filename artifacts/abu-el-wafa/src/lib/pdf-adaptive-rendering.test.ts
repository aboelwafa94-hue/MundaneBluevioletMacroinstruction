import assert from 'node:assert/strict';
import test from 'node:test';
import {
  adaptivePagePadding, adaptivePrefetchTarget, fitModeRenderPadding, nextAdaptivePrefetchAhead,
  type PdfRenderPressure,
} from './pdf-adaptive-rendering';

const healthy: PdfRenderPressure = {
  frames: 3600,
  comparable: true,
  observedRefreshHz: 90,
  p95FrameMs: 10,
  p99FrameMs: 12,
  longestFrameMs: 30,
  missedFrames: 1,
  renderP95Ms: 70,
  availableBytes: 6 * 1024 * 1024 * 1024,
  totalBytes: 12 * 1024 * 1024 * 1024,
  sampleAgeMs: 1000,
};

test('adaptive prefetch starts at one and grows only one page after stable measurements', () => {
  assert.equal(adaptivePrefetchTarget(healthy), 2);
  assert.equal(nextAdaptivePrefetchAhead(0, healthy), 1);
  assert.equal(nextAdaptivePrefetchAhead(1, healthy), 2);
  assert.equal(nextAdaptivePrefetchAhead(2, healthy), 2);
  assert.equal(nextAdaptivePrefetchAhead(4, healthy), 2);
});

test('short and incomplete device samples never authorize extra rendering', () => {
  assert.equal(adaptivePrefetchTarget({ ...healthy, frames: 8, comparable: false }), 1);
  assert.equal(adaptivePrefetchTarget({ ...healthy, comparable: false }), 1);
  assert.equal(nextAdaptivePrefetchAhead(3, { ...healthy, comparable: false }), 1);
});

test('frame-time, render-time, or memory pressure immediately shrinks to one page', () => {
  assert.equal(adaptivePrefetchTarget({ ...healthy, p95FrameMs: 20 }), 1);
  assert.equal(adaptivePrefetchTarget({ ...healthy, p99FrameMs: 50 }), 1);
  assert.equal(adaptivePrefetchTarget({ ...healthy, longestFrameMs: 120 }), 1);
  assert.equal(adaptivePrefetchTarget({ ...healthy, missedFrames: 100 }), 1);
  assert.equal(adaptivePrefetchTarget({ ...healthy, renderP95Ms: 300 }), 1);
  assert.equal(adaptivePrefetchTarget({ ...healthy, availableBytes: 700 * 1024 * 1024 }), 1);
  assert.equal(adaptivePrefetchTarget({ ...healthy, availableBytes: 1024 * 1024 * 1024, totalBytes: 12 * 1024 * 1024 * 1024 }), 1);
});

test('missing signals stay conservative instead of guessing spare capacity', () => {
  assert.equal(adaptivePrefetchTarget({ ...healthy, renderP95Ms: null }), 1);
  assert.equal(adaptivePrefetchTarget({ ...healthy, availableBytes: null }), 1);
  assert.equal(adaptivePrefetchTarget({ ...healthy, sampleAgeMs: 11 * 60 * 1000 }), 1);
});

test('Android render windows stay empty during motion and grow in one direction after settling', () => {
  assert.deepEqual(adaptivePagePadding(true, true, 1, 4), { back: 0, fwd: 0 });
  assert.deepEqual(adaptivePagePadding(false, false, 1, 4), { back: 0, fwd: 0 });
  assert.deepEqual(adaptivePagePadding(true, false, 1, 1), { back: 0, fwd: 1 });
  assert.deepEqual(adaptivePagePadding(true, false, -1, 2), { back: 2, fwd: 0 });
  assert.deepEqual(adaptivePagePadding(true, false, 1, 99), { back: 0, fwd: 2 });
});

test('fit mode keeps the previous and next pages in its idle render window', () => {
  assert.deepEqual(fitModeRenderPadding(true, true), { back: 1, fwd: 1 });
  assert.deepEqual(fitModeRenderPadding(true, false), { back: 0, fwd: 0 });
  assert.deepEqual(fitModeRenderPadding(false, true), { back: 0, fwd: 0 });
});

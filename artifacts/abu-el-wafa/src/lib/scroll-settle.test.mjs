import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SCROLL_SETTLE_IDLE_MS, SCROLL_SETTLE_MAX_WAIT_MS, deferredRenderDelay, noteScrollActivity, scrollIdleFor,
} from './scroll-settle.ts';

test('a still reader rasterises a waiting page at its base delay', () => {
  noteScrollActivity(1000);
  assert.equal(deferredRenderDelay(1000 + SCROLL_SETTLE_IDLE_MS, 120), 120);
  assert.equal(deferredRenderDelay(5000, 30), 30);
});

test('a moving reader holds the raster until the surface settles, capped', () => {
  noteScrollActivity(1000);
  assert.equal(scrollIdleFor(1050), 50);
  assert.equal(deferredRenderDelay(1050, 120), 210);
  noteScrollActivity(2000);
  assert.equal(deferredRenderDelay(2000, 120), Math.min(SCROLL_SETTLE_MAX_WAIT_MS, 120 + SCROLL_SETTLE_IDLE_MS));
});

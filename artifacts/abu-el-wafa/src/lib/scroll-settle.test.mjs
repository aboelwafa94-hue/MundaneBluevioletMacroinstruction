import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  ANDROID_FULL_RENDER_RESUME_IDLE_MS, nextAndroidDragRenderActive, nextFlingRenderActive,
  SCROLL_SETTLE_IDLE_MS, SCROLL_SETTLE_MAX_WAIT_MS, deferredRenderDelay, noteScrollActivity, scrollIdleFor,
  shouldDeferVisiblePageRaster, shouldUseRenderedPageCache, shouldWaitForPageLayoutAfterMotion,
} from './scroll-settle.ts';

const workspaceSource = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');

test('a still reader rasterises a waiting page at its base delay', () => {
  noteScrollActivity(1000);
  assert.equal(deferredRenderDelay(1000 + SCROLL_SETTLE_IDLE_MS, 120), 120);
  assert.equal(deferredRenderDelay(5000, 30), 30);
});

test('Android resumes settled full-quality rendering sooner without changing the shared settle window', () => {
  assert.equal(ANDROID_FULL_RENDER_RESUME_IDLE_MS, 100);
  assert.equal(SCROLL_SETTLE_IDLE_MS, 140, 'shared preview and background-render timing stays unchanged');
});

test('a moving reader holds the raster until the surface settles, capped', () => {
  noteScrollActivity(1000);
  assert.equal(scrollIdleFor(1050), 50);
  assert.equal(deferredRenderDelay(1050, 120), 210);
  noteScrollActivity(2000);
  assert.equal(deferredRenderDelay(2000, 120), Math.min(SCROLL_SETTLE_MAX_WAIT_MS, 120 + SCROLL_SETTLE_IDLE_MS));
});

test('page layout checks pause during motion and wait out the shared settle window', () => {
  assert.equal(shouldWaitForPageLayoutAfterMotion(true, 1000), true);
  assert.equal(shouldWaitForPageLayoutAfterMotion(false, 50), true);
  assert.equal(shouldWaitForPageLayoutAfterMotion(false, SCROLL_SETTLE_IDLE_MS), false);
});

test('scroll events cannot release Android raster hold before the fling ends', () => {
  assert.equal(nextFlingRenderActive(false, 'fling'), true);
  assert.equal(nextFlingRenderActive(true, 'scroll'), true);
  assert.equal(nextFlingRenderActive(true, null), false);
  assert.equal(nextFlingRenderActive(true, 'drag'), false);
  assert.equal(nextFlingRenderActive(false, 'scroll'), false);
});

test('scroll silence cannot resume Android raster work while a finger drag is still active', () => {
  assert.equal(nextAndroidDragRenderActive(false, 'drag'), true);
  assert.equal(nextAndroidDragRenderActive(true, 'scroll'), true);
  assert.equal(nextAndroidDragRenderActive(true, 'fling'), false);
  assert.equal(nextAndroidDragRenderActive(true, null), false);
  assert.equal(nextAndroidDragRenderActive(false, 'scroll'), false);
});

test('new visible-page rasters wait for scroll idle while direct page views stay immediate', () => {
  assert.equal(shouldDeferVisiblePageRaster(0, true, 50), true);
  assert.equal(shouldDeferVisiblePageRaster(0, true, SCROLL_SETTLE_IDLE_MS), false);
  assert.equal(shouldDeferVisiblePageRaster(0, false, 50), false);
  assert.equal(shouldDeferVisiblePageRaster(1, true, 50), false);
});

test('a cached full-page raster stays reusable at every Android scroll speed', () => {
  assert.equal(shouldUseRenderedPageCache(), true);
});

test('scroll events update the visible page window before frame-coalesced bookkeeping', () => {
  const start = workspaceSource.indexOf('const onScroll = useCallback(() => {');
  const end = workspaceSource.indexOf('useEffect(() => () => cancelAnimationFrame(rafId.current)', start);
  assert.ok(start >= 0 && end > start, 'workspace scroll handler must exist');
  const body = workspaceSource.slice(start, end);
  const sync = body.indexOf('syncVisibleRangeOnScroll();');
  const frame = body.indexOf('requestAnimationFrame(');
  assert.ok(sync >= 0, 'scroll handler must synchronize visible page slots immediately');
  assert.ok(frame > sync, 'visible page slots must update before deferred measurement');
});

test('Android PDF motion diagnostics observe inputs passively and never take over gestures', () => {
  const start = workspaceSource.indexOf('// Sampling does not update UI during motion.');
  const end = workspaceSource.indexOf('// Keep the reading position stable', start);
  assert.ok(start >= 0 && end > start, 'frame sampling effect must exist');
  const body = workspaceSource.slice(start, end);
  assert.match(body, /window\.addEventListener\('touchmove', onTouchEvent, \{ capture: true, passive: true \}\)/);
  assert.match(body, /window\.addEventListener\('pointermove', onPointerEvent, \{ capture: true, passive: true \}\)/);
  assert.doesNotMatch(body, /preventDefault\(/);
  assert.match(body, /getPdfRenderQueueSnapshot\(\)/);
  assert.match(body, /phase: 'main-thread-longtask'/);
  assert.match(workspaceSource, /phase: 'virtualization-check'/);
});

test('page-size layout wait subscribes to motion release before reading DOM geometry', () => {
  const start = workspaceSource.indexOf('const reportSize = useCallback(async');
  const end = workspaceSource.indexOf('const onPageRendered = useCallback', start);
  assert.ok(start >= 0 && end > start, 'page-size report callback must exist');
  const body = workspaceSource.slice(start, end);
  const waitGate = body.indexOf('shouldWaitForPageLayoutAfterMotion(');
  const domRead = body.indexOf('getBoundingClientRect()');
  assert.ok(waitGate >= 0 && domRead > waitGate, 'motion must be checked before reading slot geometry');
  assert.match(body, /subscribeAppRenderHolds/);
});

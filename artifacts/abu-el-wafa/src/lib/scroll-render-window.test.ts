import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  ANDROID_FLING_PREVIEW_LOOKAHEAD_MS, BASE_RENDER_PADDING, MAX_FLING_PREVIEW_AHEAD, MAX_RENDER_AHEAD, NO_RENDER_PADDING,
  previewRenderPriority, renderWindowForNeighbors, renderWindowPadding, smoothScrollSpeed,
} from './scroll-render-window';

const canvas = readFileSync(new URL('../components/pdf-canvas.tsx', import.meta.url), 'utf8');
const workspace = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');

test('slow scrolling keeps one page of padding each way', () => {
  assert.deepEqual(renderWindowPadding(0.2, 800), { back: BASE_RENDER_PADDING, fwd: BASE_RENDER_PADDING });
  assert.deepEqual(renderWindowPadding(Number.NaN, 800), { back: 1, fwd: 1 });
});

test('fast scrolling renders further ahead in the scroll direction, capped', () => {
  const down = renderWindowPadding(3, 800);
  assert.ok(down.fwd > 1 && down.back === 1);
  const up = renderWindowPadding(-3, 800);
  assert.ok(up.back > 1 && up.fwd === 1);
  assert.equal(renderWindowPadding(40, 400).fwd, MAX_RENDER_AHEAD);
  assert.ok(renderWindowPadding(6, 800).fwd >= renderWindowPadding(2, 800).fwd);
});

test('fast-motion preview lookahead grows with speed but stays within seven nearby pages', () => {
  assert.deepEqual(renderWindowPadding(0.2, 800, MAX_FLING_PREVIEW_AHEAD), { back: 1, fwd: 1 });
  assert.deepEqual(renderWindowPadding(3, 800, MAX_FLING_PREVIEW_AHEAD), { back: 1, fwd: 3 });
  assert.deepEqual(renderWindowPadding(-3, 800, MAX_FLING_PREVIEW_AHEAD), { back: 3, fwd: 1 });
  assert.equal(renderWindowPadding(40, 400, MAX_FLING_PREVIEW_AHEAD).fwd, MAX_FLING_PREVIEW_AHEAD);
  assert.equal(MAX_FLING_PREVIEW_AHEAD, 7);
});

test('Android finger flings prepare previews earlier within the expanded page cap', () => {
  assert.equal(ANDROID_FLING_PREVIEW_LOOKAHEAD_MS, 900);
  assert.deepEqual(renderWindowPadding(3, 800, MAX_FLING_PREVIEW_AHEAD, ANDROID_FLING_PREVIEW_LOOKAHEAD_MS), { back: 1, fwd: 5 });
  assert.equal(renderWindowPadding(40, 400, MAX_FLING_PREVIEW_AHEAD, ANDROID_FLING_PREVIEW_LOOKAHEAD_MS).fwd, MAX_FLING_PREVIEW_AHEAD);
});

test('measured speed is smoothed and ignores long gaps', () => {
  assert.ok(Math.abs(smoothScrollSpeed(0, 16, 16) - 0.6) < 1e-9);
  assert.equal(smoothScrollSpeed(2, 100, 500), 0);
});

test('lightweight previews stay ahead of full rasters and neighbors retain their order', () => {
  assert.equal(previewRenderPriority(0), -3, 'the active page preview is first');
  assert.equal(previewRenderPriority(1), -2, 'visible neighbor previews stay next');
  assert.equal(previewRenderPriority(2), -1, 'offscreen previews remain lower priority');
  assert.equal(previewRenderPriority(Number.NaN), -1, 'invalid priorities stay inside the preview queue');
  assert.ok(previewRenderPriority(0) < previewRenderPriority(1));
  assert.ok(previewRenderPriority(1) < previewRenderPriority(2));
});

test('workspace sizes the live window from scroll speed and ranks visible pages first', () => {
  assert.match(workspace, /const rf = Math\.max\(0, range\.vf - scrollPad\.back\)/);
  assert.match(workspace, /const rl = Math\.min\(pageCount - 1, range\.vl \+ scrollPad\.fwd\)/);
  assert.match(workspace, /const androidFingerMotion = scrollMotionRenderHoldRef\.current;/);
  assert.match(workspace, /renderWindowPadding\(\s*speed,\s*extent \|\| 1,\s*androidFingerMotion \? MAX_FLING_PREVIEW_AHEAD : MAX_RENDER_AHEAD,\s*androidFingerMotion \? ANDROID_FLING_PREVIEW_LOOKAHEAD_MS : undefined/);
  assert.match(workspace, /renderPriority=\{n === page \? 0 : i >= range\.vf && i <= range\.vl \? 1 : 2\}/);
});

test('pdf canvas uses a shared bounded LRU for rasters and quick previews', () => {
  assert.match(canvas, /MAX_CONCURRENT = typeof window !== 'undefined' && isAndroidTauriRuntime\(\) \? 3 : 2/);
  assert.match(canvas, /ANDROID_MAX_BITMAP_CACHE_BYTES = 256 \* 1024 \* 1024/);
  assert.match(canvas, /shouldUseRenderedPageCache\(\s*androidDiagnosticsEnabled,\s*scrollIdleFor\(performance\.now\(\)\),?\s*\)\s*&&\s*drawCached\(\)/);
  assert.match(canvas, /cachePdfRaster\(key, \{/);
  assert.match(canvas, /cachePdfPreview\(key, \{/);
  assert.match(canvas, /setPdfImageCacheMaximumBytes\(/);
  assert.match(canvas, /getPdfImageCacheBudgetBytes\(\)/);
  assert.match(canvas, /const quickPreview = async/);
  assert.match(canvas, /const previewPriority = \(\) => previewRenderPriority\(priorityRef\.current\);/);
  assert.match(canvas, /acquire\(previewPriority, controller\.signal\)/);
  assert.match(canvas, /storePreview\(previewKey, renderCanvas/);
  assert.match(canvas, /getCachedPdfPreview\(previewKey\)/);
});

test('the neighbor pre-render toggle trims the window to the visible range when off', () => {
  const fast = renderWindowPadding(40, 400);
  assert.deepEqual(renderWindowForNeighbors(true, fast), fast);
  assert.deepEqual(renderWindowForNeighbors(false, fast), NO_RENDER_PADDING);
  assert.deepEqual(renderWindowForNeighbors(false, { back: BASE_RENDER_PADDING, fwd: BASE_RENDER_PADDING }), { back: 0, fwd: 0 });
});

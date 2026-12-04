import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  BASE_RENDER_PADDING, MAX_RENDER_AHEAD, NO_RENDER_PADDING, renderWindowForNeighbors, renderWindowPadding, smoothScrollSpeed,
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

test('measured speed is smoothed and ignores long gaps', () => {
  assert.ok(Math.abs(smoothScrollSpeed(0, 16, 16) - 0.6) < 1e-9);
  assert.equal(smoothScrollSpeed(2, 100, 500), 0);
});

test('workspace sizes the live window from scroll speed and ranks visible pages first', () => {
  assert.match(workspace, /const rf = Math\.max\(0, range\.vf - scrollPad\.back\)/);
  assert.match(workspace, /const rl = Math\.min\(pageCount - 1, range\.vl \+ scrollPad\.fwd\)/);
  assert.match(workspace, /renderWindowPadding\(speed, extent \|\| 1\)/);
  assert.match(workspace, /renderPriority=\{n === page \? 0 : i >= range\.vf && i <= range\.vl \? 1 : 2\}/);
});

test('pdf canvas: more Android concurrency, bigger cache, quick blurred preview that sharpens', () => {
  assert.match(canvas, /MAX_CONCURRENT = typeof window !== 'undefined' && isAndroidTauriRuntime\(\) \? 3 : 2/);
  assert.match(canvas, /MAX_BITMAP_CACHE_BYTES = 64 \* 1024 \* 1024/);
  assert.match(canvas, /const quickPreview = async/);
  assert.match(canvas, /acquire\(-1, controller\.signal\)/);
  assert.match(canvas, /storeThumbnail\(thumbKey\(docId, generation, pageNumber\), renderCanvas\)/);
  assert.match(canvas, /thumbnails\.get\(thumbKey\(docId, generation, pageNumber\)\)/);
});

test('the neighbor pre-render toggle trims the window to the visible range when off', () => {
  const fast = renderWindowPadding(40, 400);
  assert.deepEqual(renderWindowForNeighbors(true, fast), fast);
  assert.deepEqual(renderWindowForNeighbors(false, fast), NO_RENDER_PADDING);
  assert.deepEqual(renderWindowForNeighbors(false, { back: BASE_RENDER_PADDING, fwd: BASE_RENDER_PADDING }), { back: 0, fwd: 0 });
});

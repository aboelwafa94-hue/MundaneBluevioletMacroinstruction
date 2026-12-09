import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeMagnifier, lensCenter, canvasSourceRect, DEFAULT_MAGNIFIER } from './magnifier.ts';

test('magnifier is off by default and clamps settings', () => {
  assert.deepEqual(normalizeMagnifier(undefined), DEFAULT_MAGNIFIER);
  assert.equal(DEFAULT_MAGNIFIER.enabled, false);
  assert.deepEqual(normalizeMagnifier({ enabled: true, zoom: 99, size: 10 }), { enabled: true, zoom: 4, size: 120 });
});
test('lens sits above the pointer, flips below near the top, stays on screen', () => {
  const vp = { width: 1000, height: 700 };
  const above = lensCenter({ x: 500, y: 500 }, 180, vp);
  assert.ok(above.y < 500);
  const flipped = lensCenter({ x: 500, y: 40 }, 180, vp);
  assert.ok(flipped.y > 40);
  const edge = lensCenter({ x: -50, y: 900 }, 180, vp);
  assert.ok(edge.x >= 94 && edge.y <= 700 - 94);
});
test('canvas source rect maps css px to bitmap px and ignores non-overlap', () => {
  const part = canvasSourceRect({ left: 100, top: 100, width: 200, height: 300 }, { width: 400, height: 600 }, { left: 150, top: 150, size: 50 });
  assert.deepEqual(part, { sx: 100, sy: 100, sw: 100, sh: 100, dx: 0, dy: 0, dw: 50, dh: 50 });
  assert.equal(canvasSourceRect({ left: 0, top: 0, width: 10, height: 10 }, { width: 10, height: 10 }, { left: 50, top: 50, size: 20 }), null);
});
test('lens is display-only and wired in quick control center and reader bar', () => {
  const lens = readFileSync(new URL('../components/magnifier-lens.tsx', import.meta.url), 'utf8');
  assert.match(lens, /pointer-events-none/);
  assert.doesNotMatch(lens, /localStorage|indexedDB|commit\(/);
  assert.match(readFileSync(new URL('../components/quick-control-center.tsx', import.meta.url), 'utf8'), /quick-toggle-magnifier/);
  assert.match(readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8'), /button-reader-controls-magnifier/);
});

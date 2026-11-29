import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import {
  normalizeOverlayFloatingToolbarSettings, placeOverlayToolbar, rectsOverlap, defaultOverlayToolbarPosition,
} from './desktop-overlay-floating-toolbar';

const screen = { width: 1920, height: 1080 };
const size = { width: 360, height: 52 };

test('floating overlay toolbar is OFF by default and tolerates junk', () => {
  assert.deepEqual(normalizeOverlayFloatingToolbarSettings(undefined), { enabled: false, x: null, y: null });
  assert.deepEqual(normalizeOverlayFloatingToolbarSettings({ enabled: 'yes', x: NaN, y: -5 }), { enabled: false, x: null, y: 0 });
  assert.equal(normalizeOverlayFloatingToolbarSettings({ enabled: true }).enabled, true);
});

test('toolbar stays on screen', () => {
  const p = placeOverlayToolbar({ x: 5000, y: 5000 }, size, screen, null);
  assert.ok(p.x + size.width <= screen.width && p.y + size.height <= screen.height);
  const q = placeOverlayToolbar({ x: -50, y: -50 }, size, screen, null);
  assert.ok(q.x >= 0 && q.y >= 0);
});

test('toolbar never overlaps the System Bar rect', () => {
  const avoids = [
    { x: 8, y: 300, width: 174, height: 700 },
    { x: 1738, y: 300, width: 174, height: 700 },
    { x: 700, y: 8, width: 520, height: 300 },
    { x: 700, y: 760, width: 520, height: 300 },
  ];
  for (const avoid of avoids) {
    for (const want of [defaultOverlayToolbarPosition(screen), { x: avoid.x, y: avoid.y }, { x: avoid.x + 40, y: avoid.y + 40 }]) {
      const p = placeOverlayToolbar(want, size, screen, avoid);
      assert.equal(rectsOverlap({ ...p, ...size }, avoid), false, JSON.stringify({ avoid, want, p }));
    }
  }
});

test('flag gates the toolbar and it fades on pen-down; existing overlay stays click-through logic untouched', async () => {
  const src = await readFile(new URL('../components/desktop-drawing-overlay-window.tsx', import.meta.url), 'utf8');
  assert.match(src, /toolbarSettings\.enabled && status\.open/);
  const bar = await readFile(new URL('../components/desktop-overlay-floating-toolbar.tsx', import.meta.url), 'utf8');
  assert.match(bar, /OVERLAY_TOOLBAR_FADE_OPACITY/);
  assert.match(src, /status\.mode === 'drawing'[^;]*label\.endsWith\('-0'\)/);
  assert.match(src, /pointerEvents: status\.mode === 'drawing' && status\.visible \? 'auto' : 'none'/);
});

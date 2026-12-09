import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  DEFAULT_EDGE_ZONE_SETTINGS, EDGE_ZONE_DESKTOP_SIDE_INSET_PX, EDGE_ZONE_SIDE_INSET_PX,
  resolveEdgeZonePreviewBox,
} from './edge-zone-settings.ts';

test('preview box matches the strip the workspace draws', () => {
  const full = resolveEdgeZonePreviewBox(DEFAULT_EDGE_ZONE_SETTINGS);
  assert.equal(full.widthPx, 18);
  assert.equal(full.heightPct, 100);
  assert.equal(full.topPct, 50);
  const top = resolveEdgeZonePreviewBox({ widthPx: 30, lengthPct: 40, position: 'top', offsetPct: 0 });
  assert.deepEqual(top, { widthPx: 30, heightPct: 40, topPct: 20 });
  const bottom = resolveEdgeZonePreviewBox({ widthPx: 20, lengthPct: 40, position: 'bottom', offsetPct: 0 });
  assert.equal(bottom.topPct, 72);
});

test('preview overlay is non-interactive, appears only after changes and is wired into the settings card', () => {
  const comp = readFileSync(new URL('../components/edge-zone-preview.tsx', import.meta.url), 'utf8');
  const settings = readFileSync(new URL('../pages/settings-center.tsx', import.meta.url), 'utf8');
  assert.match(comp, /pointer-events-none fixed inset-0/);
  assert.match(comp, /first\.current/);
  assert.match(settings, /<EdgeZonePreview settings=\{edgeZone\}/);
});

import { resolveEdgeZoneFrame } from './edge-zone-settings.ts';

test('mini preview geometry: fullscreen has no header and a taller swipe area than normal mode', () => {
  const s = { widthPx: 20, lengthPct: 50, position: 'center' as const, offsetPct: 0 };
  const normal = resolveEdgeZoneFrame(1000, 800, false, s);
  const full = resolveEdgeZoneFrame(1000, 800, true, s);
  assert.equal(full.header, 0);
  assert.ok(normal.header > 0);
  assert.ok(full.left.h > normal.left.h);
  assert.equal(normal.left.x, 28 / 1000);
  assert.equal(normal.right.x, 1 - 48 / 1000);
  assert.equal(normal.left.w, 20 / 1000);
  const desktop = resolveEdgeZoneFrame(1000, 800, false, s, EDGE_ZONE_DESKTOP_SIDE_INSET_PX);
  assert.equal(desktop.left.x, 20 / 1000);
  assert.equal(desktop.right.x, 1 - 40 / 1000);
  assert.equal(EDGE_ZONE_SIDE_INSET_PX, 28);
});

test('mini preview is always shown in the card and dims disabled edges', () => {
  const comp = readFileSync(new URL('../components/edge-zone-preview.tsx', import.meta.url), 'utf8');
  const settings = readFileSync(new URL('../pages/settings-center.tsx', import.meta.url), 'utf8');
  assert.match(comp, /data-testid="edge-zone-mini-preview"/);
  assert.match(comp, /edge-zone-mini-mode-/);
  assert.match(comp, /border-dashed/);
  assert.match(settings, /<EdgeZoneMiniPreview settings=\{edgeZone\}/);
  assert.match(settings, /leftAction !== 'none'/);
});

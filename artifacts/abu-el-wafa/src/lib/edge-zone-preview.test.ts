import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULT_EDGE_ZONE_SETTINGS, resolveEdgeZonePreviewBox } from './edge-zone-settings.ts';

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
  assert.match(settings, /<EdgeZonePreview settings=\{edgeZone\} \/>/);
});

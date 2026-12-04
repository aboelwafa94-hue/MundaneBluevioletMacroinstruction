import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import {
  DEFAULT_EDGE_ZONE_SETTINGS,
  EDGE_ZONE_LIMITS,
  normalizeEdgeZoneSettings,
  resolveEdgeHandleHeight,
  resolveEdgeZoneCenterPct,
} from './edge-zone-settings';

test('edge zone settings fall back to the small Android defaults for missing or invalid values', () => {
  assert.deepEqual(normalizeEdgeZoneSettings(null), DEFAULT_EDGE_ZONE_SETTINGS);
  assert.deepEqual(normalizeEdgeZoneSettings('garbage'), DEFAULT_EDGE_ZONE_SETTINGS);
  assert.deepEqual(
    normalizeEdgeZoneSettings({ widthPx: 'wide', lengthPct: Number.NaN, position: 'middle', offsetPct: null }),
    DEFAULT_EDGE_ZONE_SETTINGS,
  );
});

test('edge zone settings clamp to their safe ranges', () => {
  assert.deepEqual(
    normalizeEdgeZoneSettings({ widthPx: 500, lengthPct: 3, position: 'top', offsetPct: -400 }),
    { widthPx: EDGE_ZONE_LIMITS.widthMax, lengthPct: EDGE_ZONE_LIMITS.lengthMin, position: 'top', offsetPct: EDGE_ZONE_LIMITS.offsetMin },
  );
  assert.deepEqual(
    normalizeEdgeZoneSettings({ widthPx: 24, lengthPct: 60, position: 'bottom', offsetPct: 12 }),
    { widthPx: 24, lengthPct: 60, position: 'bottom', offsetPct: 12 },
  );
});

test('zone center resolves top, center, and bottom anchors and keeps the zone on screen', () => {
  assert.equal(resolveEdgeZoneCenterPct(100, 'center', 0), 50);
  assert.equal(resolveEdgeZoneCenterPct(60, 'top', 0), 30);
  assert.equal(resolveEdgeZoneCenterPct(60, 'bottom', 0), 70);
  assert.equal(resolveEdgeZoneCenterPct(60, 'center', 10), 60);
  // Offset never pushes the zone off screen.
  assert.equal(resolveEdgeZoneCenterPct(60, 'top', -40), 30);
  assert.equal(resolveEdgeZoneCenterPct(60, 'bottom', 40), 70);
});

test('fixed-height handles resolve around their anchor without a length of their own', () => {
  assert.equal(resolveEdgeZoneCenterPct(100, 'center', 0, 0), 50);
  assert.equal(resolveEdgeZoneCenterPct(100, 'top', 0, 0), 0);
  assert.equal(resolveEdgeZoneCenterPct(100, 'bottom', 5, 0), 100);
});

test('handle keeps the classic 64px pill at the default length and shrinks below it', () => {
  assert.equal(resolveEdgeHandleHeight(100), '4rem');
  assert.equal(resolveEdgeHandleHeight(40), '40%');
});

test('workspace applies the geometry to the Android strips and handles only', async () => {
  const source = await readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  // Android strips and handles take their size and position from the settings.
  assert.match(source, /width: edgeZoneSettings\.widthPx/);
  assert.match(source, /height: `\$\{edgeZoneSettings\.lengthPct\}%`/);
  assert.match(source, /resolveEdgeHandleHeight\(edgeZoneSettings\.lengthPct\)/);
  assert.match(source, /resolveEdgeZoneCenterPct\(edgeZoneSettings\.lengthPct, edgeZoneSettings\.position, edgeZoneSettings\.offsetPct\)/);
  // Windows keeps its fixed full-height gradient strips and centered handle.
  assert.match(source, /!androidEdgeGestures && 'inset-y-0 w-4'/);
  assert.match(source, /!androidEdgeGestures && 'top-1\/2 h-16 w-4 -translate-y-1\/2'/);
  assert.match(source, /bg-gradient-to-r from-\[hsl\(var\(--petrol\)\/\.12\)\] to-transparent/);
});

test('settings center exposes the Android edge-zone controls and persists under a new key', async () => {
  const source = await readFile(new URL('../pages/settings-center.tsx', import.meta.url), 'utf8');
  assert.match(source, /EDGE_ZONE_SETTINGS_KEY/);
  for (const testId of ['slider-edge-zone-width', 'slider-edge-zone-length', 'edge-zone-position', 'slider-edge-zone-offset', 'button-edge-zone-reset']) {
    assert.ok(source.includes(testId), `settings center renders ${testId}`);
  }
  assert.match(source, /\{isAndroidTauri && \(/, 'edge-zone card is Android-only');
});

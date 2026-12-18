import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import {
  DEFAULT_EDGE_ZONE_SETTINGS,
  EDGE_ZONE_DESKTOP_SIDE_INSET_PX,
  EDGE_ZONE_LIMITS,
  EDGE_ZONE_SIDE_INSET_PX,
  normalizeEdgeZoneSettings,
  resolveEdgeHandleHeight,
  resolveEdgeZoneCenterPct,
} from './edge-zone-settings';

test('edge zone settings fall back to the small shared defaults for missing or invalid values', () => {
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

test('visible handle length scales continuously with the workspace viewport', () => {
  assert.equal(resolveEdgeHandleHeight(100), '100vh');
  assert.equal(resolveEdgeHandleHeight(40), '40vh');
});

test('edge-zone dimensions apply to all platforms in a memoized layer', async () => {
  const [workspace, edgeLayer] = await Promise.all([
    readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../components/workspace-edge-zones.tsx', import.meta.url), 'utf8'),
  ]);
  assert.match(workspace, /<WorkspaceEdgeZones/);
  assert.match(workspace, /android=\{androidEdgeGestures\}/);
  assert.match(workspace, /const beginEdgeGesture = useCallback/);
  assert.match(workspace, /const moveEdgeGesture = useCallback/);
  assert.match(edgeLayer, /WorkspaceEdgeZones = memo/);
  assert.match(edgeLayer, /width: settings\.widthPx/);
  assert.match(edgeLayer, /height: `\$\{settings\.lengthPct\}%`/);
  assert.match(edgeLayer, /height: resolveEdgeHandleHeight\(handleLengthPercent\)/);
  assert.match(edgeLayer, /const sideInsetPx = android \? EDGE_ZONE_SIDE_INSET_PX : EDGE_ZONE_DESKTOP_SIDE_INSET_PX/);
  assert.match(edgeLayer, /\.\.\.edgeInsetStyle/);
  assert.match(edgeLayer, /pointer-events-auto absolute z-\[50\] touch-pan-y bg-transparent/);
  assert.doesNotMatch(edgeLayer, /backdrop-blur|bg-gradient/);
  assert.equal(EDGE_ZONE_SIDE_INSET_PX, 32);
  assert.equal(EDGE_ZONE_DESKTOP_SIDE_INSET_PX, 0);
});

test('settings center exposes edge-zone controls across platforms and persists them', async () => {
  const source = await readFile(new URL('../pages/settings-center.tsx', import.meta.url), 'utf8');
  assert.match(source, /EDGE_ZONE_SETTINGS_KEY/);
  for (const testId of ['slider-edge-zone-width', 'slider-edge-zone-length', 'edge-zone-position', 'slider-edge-zone-offset', 'button-edge-zone-reset']) {
    assert.ok(source.includes(testId), `settings center renders ${testId}`);
  }
  assert.match(source, /SettingCard id="workspace-edge-zone" title="حجم وموضع السحب والمقبض الجانبي"/);
  assert.doesNotMatch(source, /\{isAndroidTauri && \(\s*<SettingCard id="workspace-edge-zone"/);
  assert.match(source, /isAndroidTauri && workspaceFileDrawer\.mode === 'edge'/, 'Android keeps its touch-specific thresholds');
});

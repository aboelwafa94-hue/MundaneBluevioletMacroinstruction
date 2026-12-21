import assert from 'node:assert/strict';
import test from 'node:test';
import {
  closestQuickWidth, defaultDrawingToolSettings, normalizeDrawingToolSettings, pressureWidthFactor, replaceQuickWidthSlot,
} from './drawing-tool-settings';
import { HIGHLIGHT_COLORS, orderAnnotationsByInkLayer, type AnnObj } from './annotations';
import { DEFAULT_QUICK_COLORS, normalizeQuickColors } from './quick-colors';

test('legacy tool settings migrate into independent brush and highlighter profiles', () => {
  const defaults = defaultDrawingToolSettings({
    brushColors: { pen: '#142233', marker: '#b22222' },
    brushWidths: { pen: 3, marker: 8 },
    brushLevels: { pen: 2, marker: 3 },
    highlightColor: '#ffdd33',
    highlightWidth: 18,
    highlightOpacity: 65,
    smoothing: 12,
    stabilizer: 'medium',
  });
  assert.equal(defaults.profiles.pen.color, '#142233');
  assert.equal(defaults.profiles.marker.color, '#b22222');
  assert.equal(defaults.profiles.marker.width, 8);
  assert.equal(defaults.profiles.highlight.color, '#ffdd33');
  assert.equal(defaults.profiles.highlight.width, 18);
  assert.equal(defaults.profiles.highlight.opacity, 65);
  assert.equal(defaults.profiles.pen.smoothing, 12);
  assert.equal(defaults.profiles.pen.stabilization, 35);
  assert.notDeepEqual(defaults.profiles.pen.quickWidths, defaults.profiles.marker.quickWidths);
});

test('adjusting one quick width slot leaves the other slots and tool profiles independent', () => {
  const settings = defaultDrawingToolSettings();
  const originalPen = settings.profiles.pen.quickWidths;
  const originalPencil = [...settings.profiles.pencil.quickWidths];
  const updatedWidths = [...originalPen] as [number, number, number];
  updatedWidths[1] = 5.5;
  const updated = normalizeDrawingToolSettings({
    profiles: {
      pen: { ...settings.profiles.pen, quickWidths: updatedWidths, activeQuickWidth: 1, width: 5.5 },
    },
  }, settings);
  assert.deepEqual(updated.profiles.pen.quickWidths, [originalPen[0], 5.5, originalPen[2]]);
  assert.deepEqual(updated.profiles.pencil.quickWidths, originalPencil);
  assert.equal(updated.profiles.pen.width, 5.5);
  assert.notDeepEqual(settings.profiles.pencil.quickWidths, settings.profiles['pencil-2b'].quickWidths);
  assert.ok(settings.profiles['felt-tip']);
  assert.ok(settings.profiles.brush);
});

test('editing the active quick width returns a new profile and preserves the other two widths', () => {
  const current = [1.2, 3.4, 7.8] as [number, number, number];
  const updated = replaceQuickWidthSlot(current, 1, 5.6);
  assert.deepEqual(updated, [1.2, 5.6, 7.8]);
  assert.deepEqual(current, [1.2, 3.4, 7.8]);
  assert.notEqual(updated, current);
  assert.deepEqual(replaceQuickWidthSlot(current, 99, 9), [1.2, 3.4, 9]);
});

test('quick color slots restore their three independent colors after serialization', () => {
  const selected = ['#aa2233', '#104050', '#c08020'];
  const restored = normalizeQuickColors(JSON.parse(JSON.stringify(selected)));
  assert.deepEqual(restored, selected);
  assert.deepEqual(normalizeQuickColors(null), [...DEFAULT_QUICK_COLORS]);
  assert.equal(normalizeQuickColors(['#123456'])[1], DEFAULT_QUICK_COLORS[1]);
});

test('profile settings clamp malformed dimensions and preserve real colors only', () => {
  const normalized = normalizeDrawingToolSettings({
    profiles: {
      marker: { color: { toHex: 'unsafe' }, opacity: 500, roundness: -20, pressureSensitivity: 900, quickWidths: [0, 100, 6] },
    },
  });
  assert.equal(normalized.profiles.marker.color, '#0f6e73');
  assert.equal(normalized.profiles.marker.opacity, 100);
  assert.equal(normalized.profiles.marker.roundness, 0);
  assert.equal(normalized.profiles.marker.pressureSensitivity, 200);
  assert.deepEqual(normalized.profiles.marker.quickWidths, [1, 48, 6]);
  assert.equal(normalizeDrawingToolSettings({ palettes: { ink: ['#abcdef', 'not-a-color'] } }).palettes.ink[0], '#abcdef');
  assert.equal(normalizeDrawingToolSettings({ palettes: { ink: ['#abcdef', 'not-a-color'] } }).palettes.ink[1], defaultDrawingToolSettings().palettes.ink[1]);
});

test('pressure sensitivity uses actual input, supports zero-width variation, and stays bounded', () => {
  assert.equal(pressureWidthFactor(0.5, 0), 1);
  assert.equal(pressureWidthFactor(0.5, 100), 0.9);
  assert.equal(pressureWidthFactor(1, 100), 1.45);
  assert.equal(pressureWidthFactor(0.1, 200), 0.1);
  assert.equal(pressureWidthFactor(Number.NaN, 100), 1);
});

test('current precise thickness maps to only its nearest quick slot', () => {
  assert.equal(closestQuickWidth(5.2, [1, 5.5, 9]), 1);
});

test('serialized profiles restore the independent settings and all quick sizes', () => {
  const settings = defaultDrawingToolSettings();
  settings.profiles.highlight.highlightVariant = 'marker';
  settings.profiles['pencil-2b'].color = '#3a2a20';
  settings.profiles['pencil-2b'].width = 4.6;
  settings.profiles.marker.color = '#cc5533';
  settings.profiles.marker.width = 9.5;
  settings.profiles.marker.opacity = 82;
  settings.profiles.fountain.opacity = 73;
  settings.profiles.fountain.quickWidths = [1.1, 4.2, 8.3];
  settings.profiles.fountain.activeQuickWidth = 1;
  settings.palettes.ink[0] = '#abcdef';
  const restored = normalizeDrawingToolSettings(JSON.parse(JSON.stringify(settings)));
  assert.deepEqual(restored.profiles.fountain.quickWidths, [1.1, 4.2, 8.3]);
  assert.equal(restored.profiles.fountain.activeQuickWidth, 1);
  assert.equal(restored.profiles.fountain.opacity, 73);
  assert.equal(restored.profiles.highlight.highlightVariant, 'marker');
  assert.equal(restored.profiles['pencil-2b'].color, '#3a2a20');
  assert.equal(restored.profiles['pencil-2b'].width, 4.6);
  assert.equal(restored.profiles.marker.color, '#cc5533');
  assert.equal(restored.profiles.marker.width, 9.5);
  assert.equal(restored.profiles.marker.opacity, 82);
  assert.equal(restored.profiles.pen.highlightVariant, 'highlighter');
  assert.equal(restored.palettes.ink[0], '#abcdef');
  assert.equal(restored.palettes.highlight.length, HIGHLIGHT_COLORS.length);
});

test('highlighter ordering is stable and only changes when requested', () => {
  const items: AnnObj[] = [
    { id: 'ink-before', type: 'pen', brush: 'pen', color: '#111111', width: 2, points: [0, 0, 1, 1] },
    { id: 'highlight-a', type: 'highlight', color: '#ffee00', width: 6, points: [0, 0, 1, 1] },
    { id: 'highlight-shape', type: 'rect', color: '#ffee00', width: 6, opacity: 0.4, highlightInk: true, x1: 0, y1: 0, x2: 4, y2: 4 },
    { id: 'ink-after', type: 'text', color: '#222222', size: 12, x: 0, y: 0, text: 'x', width: 8 },
    { id: 'highlight-b', type: 'highlight', color: '#ffee00', width: 6, points: [1, 1, 2, 2] },
  ];
  assert.deepEqual(orderAnnotationsByInkLayer(items).map((item) => item.id), ['ink-before', 'highlight-a', 'highlight-shape', 'ink-after', 'highlight-b']);
  assert.deepEqual(orderAnnotationsByInkLayer(items, true).map((item) => item.id), ['highlight-a', 'highlight-shape', 'highlight-b', 'ink-before', 'ink-after']);
});

test('newly inserted images remain below both existing and later user ink', () => {
  const items: AnnObj[] = [
    { id: 'old-ink', type: 'pen', brush: 'pen', color: '#111111', width: 2, points: [0, 0, 1, 1] },
    { id: 'inserted-image', type: 'image', color: '#13213a', x: 0, y: 0, width: 20, height: 20, src: '', placement: 'behind' },
    { id: 'new-ink', type: 'pen', brush: 'pen', color: '#222222', width: 2, points: [2, 2, 3, 3] },
  ];
  assert.deepEqual(orderAnnotationsByInkLayer(items).map((item) => item.id), ['inserted-image', 'old-ink', 'new-ink']);
});

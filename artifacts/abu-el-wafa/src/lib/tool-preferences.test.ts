import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeToolPreferences, resolveBrushForToolSelection, type ToolPreferences } from './tool-preferences';
import {
  DEFAULT_QUICK_COLOR_OPACITIES, DEFAULT_QUICK_COLORS, normalizeQuickColorOpacities, normalizeQuickColors,
} from './quick-colors';
import { DEFAULT_TOOLBAR_ICON_SIZES, normalizeToolbarIconSizes } from './toolbar-icon-sizes';

const defaults: ToolPreferences = {
  tool: 'pen',
  ink: '#111827',
  hl: '#facc15',
  level: 1,
  brush: 'pen',
  lastPenBrush: 'pen',
  brushPresetId: null,
  shape: 'line',
  eraserMode: 'stroke',
  eraserOnlyHighlighter: false,
  eraserPressureEnabled: false,
  eraserSensitivity: 100,
  highlightOpacity: 40,
  shapeOpacity: 100,
  textOpacity: 100,
  toolSizes: { highlight: 12, eraser: 12, shape: 2.2, text: 16 },
  toolColors: { highlight: '#facc15', shape: '#111827', text: '#111827' },
};

test('tool preference migration preserves legacy colors while adding independent sizes and colors', () => {
  const normalized = normalizeToolPreferences({ ink: '#123456', hl: '#ffcc00', level: 2 }, defaults);
  assert.equal(normalized.ink, '#123456');
  assert.equal(normalized.hl, '#ffcc00');
  assert.deepEqual(normalized.toolSizes, defaults.toolSizes);
  assert.equal(normalized.toolColors.highlight, '#ffcc00');
});

test('precise sizes are finite and clamped to safe per-tool ranges', () => {
  const normalized = normalizeToolPreferences({
    toolSizes: { highlight: 120, eraser: -1, shape: 1.37, text: Number.NaN },
  }, defaults);
  assert.deepEqual(normalized.toolSizes, { highlight: 80, eraser: 2, shape: 1.4, text: 16 });
});

test('legacy marker brush preferences move back to the regular pen', () => {
  assert.equal(normalizeToolPreferences({ brush: 'marker' }, defaults).brush, 'pen');
});

test('legacy pencil brushes migrate to the separate pencil tool and retain their profile choice', () => {
  const pencil = normalizeToolPreferences({ tool: 'pen', brush: 'pencil' }, defaults);
  const pencil2b = normalizeToolPreferences({ tool: 'pen', brush: 'pencil-2b' }, defaults);
  const ink = normalizeToolPreferences({ tool: 'pencil', brush: 'fountain' }, defaults);
  assert.deepEqual([pencil.tool, pencil.brush], ['pencil', 'pencil']);
  assert.deepEqual([pencil2b.tool, pencil2b.brush], ['pencil', 'pencil-2b']);
  assert.deepEqual([ink.tool, ink.brush], ['pencil', 'pencil']);
});

test('the selected ink nib returns after switching to pencil and back', () => {
  const pencil = resolveBrushForToolSelection('pencil', 'fountain', 'fountain');
  assert.deepEqual(pencil, { brush: 'pencil', lastPenBrush: 'fountain' });
  assert.deepEqual(resolveBrushForToolSelection('pen', pencil.brush, pencil.lastPenBrush), {
    brush: 'fountain',
    lastPenBrush: 'fountain',
  });
});

test('other tools preserve the selected ink nib without changing their own brush', () => {
  const eraser = resolveBrushForToolSelection('eraser', 'felt-tip', 'felt-tip');
  assert.deepEqual(eraser, { brush: 'felt-tip', lastPenBrush: 'felt-tip' });
  assert.deepEqual(resolveBrushForToolSelection('pen', eraser.brush, eraser.lastPenBrush), {
    brush: 'felt-tip',
    lastPenBrush: 'felt-tip',
  });
});

test('tool preferences retain a remembered ink nib after the active tool becomes pencil', () => {
  const normalized = normalizeToolPreferences({
    tool: 'pencil',
    brush: 'pencil',
    lastPenBrush: 'fountain',
  }, defaults);
  assert.deepEqual([normalized.tool, normalized.brush, normalized.lastPenBrush], ['pencil', 'pencil', 'fountain']);
});

test('shape opacity defaults to opaque for legacy preferences and clamps new values', () => {
  assert.equal(normalizeToolPreferences({}, defaults).shapeOpacity, 100);
  assert.equal(normalizeToolPreferences({ shapeOpacity: 42 }, defaults).shapeOpacity, 42);
  assert.equal(normalizeToolPreferences({ shapeOpacity: 180 }, defaults).shapeOpacity, 100);
  assert.equal(normalizeToolPreferences({ shapeOpacity: Number.NaN }, defaults).shapeOpacity, 100);
});

test('text opacity defaults to opaque for legacy preferences and clamps saved values', () => {
  assert.equal(normalizeToolPreferences({}, defaults).textOpacity, 100);
  assert.equal(normalizeToolPreferences({ textOpacity: 42 }, defaults).textOpacity, 42);
  assert.equal(normalizeToolPreferences({ textOpacity: 180 }, defaults).textOpacity, 100);
  assert.equal(normalizeToolPreferences({ textOpacity: Number.NaN }, defaults).textOpacity, 100);
});

test('shape tools survive preference normalization', () => {
  assert.equal(normalizeToolPreferences({ tool: 'circle', shape: 'circle' }, defaults).tool, 'circle');
  assert.equal(normalizeToolPreferences({ tool: 'angle', shape: 'angle' }, defaults).tool, 'angle');
  assert.equal(normalizeToolPreferences({ tool: 'cube', shape: 'cube' }, defaults).tool, 'cube');
  assert.equal(normalizeToolPreferences({ tool: 'sphere', shape: 'sphere' }, defaults).tool, 'sphere');
});

test('eraser preferences migrate safely and preserve explicit local choices', () => {
  assert.equal(normalizeToolPreferences({}, defaults).eraserSensitivity, 100);
  assert.deepEqual(
    {
      mode: normalizeToolPreferences({ eraserMode: 'area', eraserOnlyHighlighter: true, eraserPressureEnabled: true, eraserSensitivity: 175 }, defaults).eraserMode,
      onlyHighlighter: normalizeToolPreferences({ eraserMode: 'area', eraserOnlyHighlighter: true, eraserPressureEnabled: true, eraserSensitivity: 175 }, defaults).eraserOnlyHighlighter,
      pressure: normalizeToolPreferences({ eraserMode: 'area', eraserOnlyHighlighter: true, eraserPressureEnabled: true, eraserSensitivity: 175 }, defaults).eraserPressureEnabled,
      sensitivity: normalizeToolPreferences({ eraserMode: 'area', eraserOnlyHighlighter: true, eraserPressureEnabled: true, eraserSensitivity: 175 }, defaults).eraserSensitivity,
    },
    { mode: 'area', onlyHighlighter: true, pressure: true, sensitivity: 175 },
  );
  assert.equal(normalizeToolPreferences({ eraserSensitivity: Number.NaN }, defaults).eraserSensitivity, 100);
  assert.equal(normalizeToolPreferences({ eraserSensitivity: 900 }, defaults).eraserSensitivity, 200);
});

test('per-tool colors are independently normalized without changing other tools', () => {
  const normalized = normalizeToolPreferences({
    toolColors: { highlight: '#00aa88', shape: '#cc3311', text: 'not-a-color' },
  }, defaults);
  assert.deepEqual(normalized.toolColors, {
    highlight: '#00aa88',
    shape: '#cc3311',
    text: '#111827',
  });
});

test('brush studio selection persists as a validated local tool preference and can be cleared', () => {
  assert.equal(normalizeToolPreferences({ brushPresetId: '6b-pencil' }, defaults).brushPresetId, '6b-pencil');
  assert.equal(normalizeToolPreferences({ brushPresetId: 'unknown-brush' }, defaults).brushPresetId, null);
  assert.equal(normalizeToolPreferences({ brushPresetId: null }, { ...defaults, brushPresetId: '6b-pencil' }).brushPresetId, null);
});

test('quick-color slots always normalize to three local hex colors', () => {
  assert.deepEqual(normalizeQuickColors(null), [...DEFAULT_QUICK_COLORS]);
  assert.deepEqual(normalizeQuickColors(['#00ff00', '#fff', '#0000ff']), ['#00ff00', '#ffffff', '#0000ff']);
});

test('quick-color opacity is optional per slot and clamps saved values safely', () => {
  assert.deepEqual(normalizeQuickColorOpacities(null), [...DEFAULT_QUICK_COLOR_OPACITIES]);
  assert.deepEqual(normalizeQuickColorOpacities([42.4, 150, -9]), [42, 100, 0]);
  assert.deepEqual(normalizeQuickColorOpacities(['50', Number.NaN, null]), [...DEFAULT_QUICK_COLOR_OPACITIES]);
});

test('toolbar icon sizes stay independent and clamp invalid saved values', () => {
  assert.deepEqual(normalizeToolbarIconSizes({ matepad: 22, radial: 14, dock: 29 }), { matepad: 22, radial: 14, dock: 29 });
  assert.deepEqual(normalizeToolbarIconSizes({ matepad: 100, radial: Number.NaN }), {
    matepad: 32,
    radial: DEFAULT_TOOLBAR_ICON_SIZES.radial,
    dock: DEFAULT_TOOLBAR_ICON_SIZES.dock,
  });
});

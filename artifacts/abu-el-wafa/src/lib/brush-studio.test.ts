import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  addBrushStudioPreset, BRUSH_STUDIO_PRESETS, BRUSH_STUDIO_SECTIONS, getBrushStudioPreset,
  hideBrushStudioPreset, moveBrushStudioPreset, normalizeBrushStudioState, readBrushStudioState,
  removeBrushStudioPreset, writeBrushStudioState, type BrushStudioState,
} from './brush-studio';
import { BrushStudioStrokeBody } from '../components/brush-studio-stroke';

test('catalog contains the 54 reference entries without duplicate ids and maps every item to a family and section', () => {
  assert.equal(BRUSH_STUDIO_PRESETS.length, 54);
  assert.equal(new Set(BRUSH_STUDIO_PRESETS.map((item) => item.id)).size, BRUSH_STUDIO_PRESETS.length);
  assert.deepEqual(new Set(BRUSH_STUDIO_PRESETS.map((item) => item.section)), new Set(BRUSH_STUDIO_SECTIONS.map((item) => item.id)));
  assert.deepEqual(new Set(BRUSH_STUDIO_PRESETS.map((item) => item.family)), new Set(['pen', 'pencil', 'marker', 'brush', 'arabic']));
});

test('new pen and material families have distinct procedural stroke previews', () => {
  const points = [12, 42, 30, 25, 50, 18, 72, 22, 94, 38, 118, 45, 142, 40, 166, 25, 190, 18];
  const render = (brushPresetId: string) => renderToStaticMarkup(createElement(BrushStudioStrokeBody, {
    o: { id: brushPresetId, type: 'pen', brush: 'pen', brushPresetId, color: '#124b50', width: 5, points, opacity: 0.8 },
  }));
  const newPresets = ['ballpoint-pen', 'rollerball-pen', 'gel-pen', 'brush-pen', 'crayon-stick', 'textured-brush', 'grain-brush'];
  const outputs = newPresets.map(render);
  assert.equal(new Set(outputs).size, newPresets.length);
  for (const output of outputs) assert.match(output, /#124b50/);
});

test('catalog keeps built-in equivalents available but prevents duplicate installation', () => {
  const state = { installedIds: [], hiddenIds: [] };
  assert.equal(getBrushStudioPreset('classic-fountain')?.existingEquivalent, 'fountain');
  assert.equal(addBrushStudioPreset(state, 'classic-fountain'), state);
  assert.deepEqual(addBrushStudioPreset(state, '6b-pencil').installedIds, ['6b-pencil']);
});

test('personal brush state supports ordered add, hide, restore, remove, and safe normalization', () => {
  let state: BrushStudioState = { installedIds: [], hiddenIds: [] };
  state = addBrushStudioPreset(state, '6b-pencil');
  state = addBrushStudioPreset(state, 'charcoal-stick');
  state = addBrushStudioPreset(state, 'arabic-thuluth');
  state = moveBrushStudioPreset(state, 'arabic-thuluth', -1);
  assert.deepEqual(state.installedIds, ['6b-pencil', 'arabic-thuluth', 'charcoal-stick']);
  state = hideBrushStudioPreset(state, 'arabic-thuluth', true);
  assert.deepEqual(state.hiddenIds, ['arabic-thuluth']);
  state = hideBrushStudioPreset(state, 'arabic-thuluth', false);
  assert.deepEqual(state.hiddenIds, []);
  state = removeBrushStudioPreset(state, 'arabic-thuluth');
  assert.deepEqual(state.installedIds, ['6b-pencil', 'charcoal-stick']);
  assert.deepEqual(normalizeBrushStudioState({
    installedIds: ['6b-pencil', '6b-pencil', 'unknown', 'ink-pen'],
    hiddenIds: ['ink-pen', 'charcoal-stick', 'unknown'],
  }), { installedIds: ['6b-pencil'], hiddenIds: [] });
});

test('brush settings persist only locally and malformed saved state is ignored', () => {
  let stored: string | null = null;
  const storage = {
    getItem: () => stored,
    setItem: (_key: string, value: string) => { stored = value; },
  };
  const state = { installedIds: ['dry-streak'], hiddenIds: ['dry-streak'] };
  writeBrushStudioState(state, storage);
  assert.deepEqual(readBrushStudioState(storage), state);
  stored = '{broken';
  assert.deepEqual(readBrushStudioState(storage), { installedIds: [], hiddenIds: [] });
});

test('procedural previews render distinct body geometry through the same stroke renderer', () => {
  const points = [12, 42, 30, 25, 50, 18, 72, 22, 94, 38, 118, 45, 142, 40, 166, 25, 190, 18];
  const render = (brushPresetId: string) => renderToStaticMarkup(createElement(BrushStudioStrokeBody, {
    o: { id: brushPresetId, type: 'pen', brush: 'pen', brushPresetId, color: '#124b50', width: 5, points, opacity: 0.8 },
  }));
  const ink = render('solid-line');
  const hatching = render('hatching');
  const calligraphy = render('arabic-thuluth');
  assert.notEqual(ink, hatching);
  assert.notEqual(ink, calligraphy);
  assert.match(hatching, /M/);
  assert.match(calligraphy, /fill="#124b50"/);
});

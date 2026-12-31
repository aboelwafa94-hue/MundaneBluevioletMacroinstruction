import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  addBrushStudioPreset, BRUSH_STUDIO_PRESETS, BRUSH_STUDIO_SECTIONS, DEFAULT_BRUSH_STUDIO_STATE, getBrushStudioPreset,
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

test('Android native rendering declares a profile for every catalog preset', () => {
  const nativeProfiles = readFileSync(
    new URL('../../src-tauri/gen/android/app/src/main/java/com/abuelwafa/studio/NativePdfBrushSettings.kt', import.meta.url),
    'utf8',
  );
  for (const preset of BRUSH_STUDIO_PRESETS) {
    assert.ok(nativeProfiles.includes(`"${preset.id}"`), `${preset.id} needs an Android native profile`);
  }
});

test('all brush names visible in the supplied reference images exist as usable catalog entries', () => {
  const referenceIds = [
    'hb-pencil', '2b-pencil', '6b-pencil', 'art-pencil', 'charcoal-stick', 'hatching',
    'ink-pen', 'round-brush', 'pressure-hard-edge', 'pressure-soft-edge', 'round-paint-brush',
    'square-gradient', 'flat-paint-brush', 'chalk', 'shallow-mark', 'dry-streak', 'worn-out-brush',
    'water-mark-outline', 'watercolor-paint', 'saturated', 'blend-1', 'blend-2', 'blend-3',
    'fluffy', 'synthetic-brush', 'hair-1', 'hair-2', 'hair-strands',
    'arabic-ruqah', 'arabic-diwani', 'arabic-thuluth', 'arabic-naskh', 'arabic-nastaliq',
    'arabic-free', 'arabic-retouch', 'arabic-ends',
  ];
  for (const id of referenceIds) {
    const preset = getBrushStudioPreset(id);
    assert.ok(preset, `${id} should be present`);
    assert.equal(preset.existingEquivalent, undefined, `${id} should be installable as its own brush`);
  }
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

test('first load installs every non-duplicate preset once and preserves later user removal', () => {
  const values = new Map<string, string>([['aew:brush-studio:v1', JSON.stringify({ installedIds: [], hiddenIds: [] })]]);
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  };
  const migrated = readBrushStudioState(storage);
  const installableIds = BRUSH_STUDIO_PRESETS.filter((preset) => !preset.existingEquivalent).map((preset) => preset.id);
  assert.deepEqual(migrated.installedIds, installableIds);
  assert.equal(migrated.installedIds.length, new Set(migrated.installedIds).size);
  assert.equal(values.get('aew:brush-studio:installable-presets-v1'), 'done');
  assert.equal(values.get('aew:brush-studio:reference-presets-v2'), 'done');

  writeBrushStudioState({ installedIds: [], hiddenIds: [] }, storage);
  assert.deepEqual(readBrushStudioState(storage), { installedIds: [], hiddenIds: [] });
});

test('reference update adds newly available image brushes once without restoring removed presets', () => {
  const values = new Map<string, string>([
    ['aew:brush-studio:v1', JSON.stringify({ installedIds: ['6b-pencil'], hiddenIds: ['6b-pencil'] })],
    ['aew:brush-studio:installable-presets-v1', 'done'],
  ]);
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  };
  const migrated = readBrushStudioState(storage);
  assert.deepEqual(migrated.installedIds, ['6b-pencil', 'hb-pencil', '2b-pencil', 'ink-pen', 'round-brush']);
  assert.deepEqual(migrated.hiddenIds, ['6b-pencil']);
  writeBrushStudioState({ installedIds: [], hiddenIds: [] }, storage);
  assert.deepEqual(readBrushStudioState(storage), { installedIds: [], hiddenIds: [] });
});

test('one-time defaults preserve existing brush order and hidden choices', () => {
  const values = new Map<string, string>([[
    'aew:brush-studio:v1',
    JSON.stringify({ installedIds: ['dry-streak'], hiddenIds: ['dry-streak'] }),
  ]]);
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  };
  const migrated = readBrushStudioState(storage);
  assert.equal(migrated.installedIds[0], 'dry-streak');
  assert.ok(migrated.installedIds.length > 1);
  assert.deepEqual(migrated.hiddenIds, ['dry-streak']);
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
    installedIds: ['6b-pencil', '6b-pencil', 'unknown', 'classic-fountain'],
    hiddenIds: ['classic-fountain', 'charcoal-stick', 'unknown'],
  }), { installedIds: ['6b-pencil'], hiddenIds: [] });
});

test('brush settings persist only locally and malformed saved state is ignored', () => {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  };
  const state = { installedIds: ['dry-streak'], hiddenIds: ['dry-streak'] };
  writeBrushStudioState(state, storage);
  assert.deepEqual(readBrushStudioState(storage), state);
  values.set('aew:brush-studio:v1', '{broken');
  assert.deepEqual(readBrushStudioState(storage), DEFAULT_BRUSH_STUDIO_STATE);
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

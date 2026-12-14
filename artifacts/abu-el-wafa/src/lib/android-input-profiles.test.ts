import assert from 'node:assert/strict';
import test from 'node:test';
import {
  androidInputSourceForPointer,
  androidInputProfilesStorageKey,
  readAndroidInputProfiles,
  replaceAndroidInputProfile,
  writeAndroidInputProfiles,
  type StorageLike,
} from './android-input-profiles';

test('stylus has priority while finger source changes only for an enabled primary touch', () => {
  assert.equal(androidInputSourceForPointer('pen', false, true), 'stylus');
  assert.equal(androidInputSourceForPointer('touch', true, true), 'finger');
  assert.equal(androidInputSourceForPointer('touch', false, true), null);
  assert.equal(androidInputSourceForPointer('touch', true, false), null);
  assert.equal(androidInputSourceForPointer('mouse', true, true), null);
});

class MemoryStorage implements StorageLike {
  private readonly values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
}

const stylusDefaults = () => ({
  selectedTool: 'pen',
  tools: { pen: { color: '#123456', width: 2.5, opacity: 82 } },
  presets: [{ brush: 'fountain', widths: [1, 2, 3] }],
});

test('missing profiles migrate the current surface state to Stylus and clone it for Finger', () => {
  const storage = new MemoryStorage();
  const legacy = stylusDefaults();
  const profiles = readAndroidInputProfiles(storage, 'document-a', legacy);

  assert.deepEqual(profiles.profiles.stylus, legacy);
  assert.deepEqual(profiles.profiles.finger, legacy);
  assert.notEqual(profiles.profiles.finger, profiles.profiles.stylus);
  assert.notEqual(profiles.profiles.finger.tools, profiles.profiles.stylus.tools);
  assert.notEqual(profiles.profiles.finger.tools.pen, profiles.profiles.stylus.tools.pen);
  assert.notEqual(profiles.profiles.finger.presets, profiles.profiles.stylus.presets);
  assert.notEqual(profiles.profiles.finger.presets[0], profiles.profiles.stylus.presets[0]);
});

test('saved source profiles restore independently without changing the Stylus values', () => {
  const storage = new MemoryStorage();
  const initial = readAndroidInputProfiles(storage, 'document-a', stylusDefaults());
  const finger = {
    ...initial.profiles.finger,
    tools: { pen: { color: '#cc2200', width: 4, opacity: 55 } },
  };
  const updated = replaceAndroidInputProfile(initial, 'finger', finger);

  assert.equal(writeAndroidInputProfiles(storage, 'document-a', updated), true);
  const restored = readAndroidInputProfiles(storage, 'document-a', stylusDefaults());

  assert.deepEqual(restored.profiles.stylus, stylusDefaults());
  assert.deepEqual(restored.profiles.finger, finger);
  assert.notEqual(restored.profiles.stylus, restored.profiles.finger);
});

test('per-source profiles preserve all selected-tool, brush, shape, quick-color, and opacity settings', () => {
  const storage = new MemoryStorage();
  const legacy = {
    prefs: {
      tool: 'pen', brush: 'fountain', brushPresetId: 'custom-fountain', ink: '#123456', hl: '#ffe600',
      level: 2, shape: 'rect', eraserMode: 'area', shapeOpacity: 64,
    },
    drawingToolSettings: {
      profiles: {
        fountain: { color: '#123456', width: 2.4, opacity: 82, pressureSensitivity: 150 },
        highlight: { color: '#ffe600', width: 12, opacity: 40, straightHighlight: true },
      },
      palettes: { ink: ['#123456', '#222222'], highlight: ['#ffe600'] },
    },
    shapeToolSettings: {
      defaultStyle: { color: '#123456', width: 2.2, strokeOpacity: 0.8, fillOpacity: 0.2 },
      tools: { rect: { color: '#00aa77', width: 4.5, filled: true, fillOpacity: 0.7 } },
    },
    penPresets: [{ brush: 'fountain', color: '#123456', level: 2, width: 2.4 }],
    activePenPreset: 0,
    quickColors: ['#dc2626', '#111827', '#2563eb'],
    quickColorOpacities: [null, 45, 90],
  };
  const initial = readAndroidInputProfiles(storage, 'document-a', legacy);
  const finger = structuredClone(initial.profiles.finger);
  finger.prefs = { ...finger.prefs, tool: 'pencil', brush: 'pencil', ink: '#cc2200', shapeOpacity: 100 };
  finger.drawingToolSettings.profiles.fountain.color = '#cc2200';
  finger.drawingToolSettings.profiles.fountain.width = 5;
  finger.shapeToolSettings.tools.rect = { ...finger.shapeToolSettings.tools.rect, color: '#0066cc' };
  finger.penPresets[0]!.color = '#0066cc';
  finger.activePenPreset = 0;
  finger.quickColors[0] = '#008866';
  finger.quickColorOpacities[1] = 70;

  const updated = replaceAndroidInputProfile(initial, 'finger', finger);
  assert.equal(writeAndroidInputProfiles(storage, 'document-a', updated), true);
  const restored = readAndroidInputProfiles(storage, 'document-a', legacy);

  assert.deepEqual(restored.profiles.stylus, legacy);
  assert.deepEqual(restored.profiles.finger, finger);
});

test('profile keys are scoped to each document or surface', () => {
  const storage = new MemoryStorage();
  const documentProfiles = readAndroidInputProfiles(storage, 'document-a', stylusDefaults());
  const boardProfiles = readAndroidInputProfiles(storage, 'board-document-a', {
    selectedTool: 'pencil',
    tools: { pencil: { color: '#00aa77', width: 1, opacity: 100 } },
    presets: [],
  });
  writeAndroidInputProfiles(storage, 'document-a', documentProfiles);
  writeAndroidInputProfiles(storage, 'board-document-a', boardProfiles);

  assert.notEqual(
    androidInputProfilesStorageKey('document-a'),
    androidInputProfilesStorageKey('board-document-a'),
  );
  assert.equal(
    readAndroidInputProfiles(storage, 'document-a', stylusDefaults()).profiles.stylus.selectedTool,
    'pen',
  );
  assert.equal(
    readAndroidInputProfiles(storage, 'board-document-a', stylusDefaults()).profiles.stylus.selectedTool,
    'pencil',
  );
});

test('switching documents and reopening restores both independent source profiles', () => {
  const storage = new MemoryStorage();
  const docAStylus = stylusDefaults();
  let docA = readAndroidInputProfiles(storage, 'pdf-a', docAStylus);
  const docAFinger = structuredClone(docA.profiles.finger);
  docAFinger.selectedTool = 'pencil';
  docAFinger.tools.pencil = { color: '#cc2200', width: 4, opacity: 55 };
  docA = replaceAndroidInputProfile(docA, 'finger', docAFinger);
  assert.equal(writeAndroidInputProfiles(storage, 'pdf-a', docA), true);

  const docBStylus = {
    selectedTool: 'highlight',
    tools: { highlight: { color: '#ffe600', width: 10, opacity: 40 } },
    presets: [{ brush: 'marker', widths: [8, 12, 16] }],
  };
  let docB = readAndroidInputProfiles(storage, 'pdf-b', docBStylus);
  const docBStylusEdited = {
    ...docB.profiles.stylus,
    tools: { highlight: { color: '#00aa77', width: 14, opacity: 65 } },
  };
  docB = replaceAndroidInputProfile(docB, 'stylus', docBStylusEdited);
  const docBFinger = structuredClone(docB.profiles.finger);
  docBFinger.selectedTool = 'pen';
  docBFinger.tools.pen = { color: '#663399', width: 3, opacity: 90 };
  docB = replaceAndroidInputProfile(docB, 'finger', docBFinger);
  assert.equal(writeAndroidInputProfiles(storage, 'pdf-b', docB), true);

  const reopenedB = readAndroidInputProfiles(storage, 'pdf-b', docBStylus);
  const reopenedA = readAndroidInputProfiles(storage, 'pdf-a', docAStylus);

  assert.deepEqual(reopenedA.profiles.stylus, docAStylus);
  assert.deepEqual(reopenedA.profiles.finger, docAFinger);
  assert.deepEqual(reopenedB.profiles.stylus, docBStylusEdited);
  assert.deepEqual(reopenedB.profiles.finger, docBFinger);
});

test('unreadable profile data falls back safely without mutating the legacy settings', () => {
  const storage = new MemoryStorage();
  storage.setItem(androidInputProfilesStorageKey('document-a'), '{broken');
  const legacy = stylusDefaults();
  const profiles = readAndroidInputProfiles(storage, 'document-a', legacy);

  assert.deepEqual(profiles.profiles.stylus, legacy);
  assert.deepEqual(profiles.profiles.finger, legacy);
  assert.deepEqual(legacy, stylusDefaults());
});

test('profile writes report storage failures instead of throwing', () => {
  const storage: StorageLike = {
    getItem: () => null,
    setItem: () => { throw new Error('storage unavailable'); },
  };
  const profiles = readAndroidInputProfiles(storage, 'document-a', stylusDefaults());

  assert.equal(writeAndroidInputProfiles(storage, 'document-a', profiles), false);
});

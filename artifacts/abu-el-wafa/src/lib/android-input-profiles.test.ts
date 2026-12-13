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

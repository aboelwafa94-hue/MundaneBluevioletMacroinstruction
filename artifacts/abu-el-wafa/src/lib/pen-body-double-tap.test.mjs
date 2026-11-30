import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeAndroidInputPreferences, DEFAULT_ANDROID_INPUT_PREFERENCES } from './android-input-preferences.ts';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('pen body double-tap defaults on with togglePenEraser and normalizes', () => {
  assert.deepEqual(DEFAULT_ANDROID_INPUT_PREFERENCES.penBodyDoubleTap, { enabled: true, action: 'togglePenEraser' });
  assert.equal(normalizeAndroidInputPreferences({}).penBodyDoubleTap.enabled, true);
  assert.equal(normalizeAndroidInputPreferences({ penBodyDoubleTap: { enabled: false } }).penBodyDoubleTap.enabled, false);
  assert.equal(normalizeAndroidInputPreferences({ penBodyDoubleTap: { action: 'nonsense' } }).penBodyDoubleTap.action, 'togglePenEraser');
  assert.equal(normalizeAndroidInputPreferences({ penBodyDoubleTap: { action: 'undo' } }).penBodyDoubleTap.action, 'undo');
});
test('hook listens for the native event and runs the configured action', () => {
  const hook = read('../hooks/use-input-mode.ts');
  assert.match(hook, /aew:pen-body-double-tap/);
  assert.match(hook, /penBodyDoubleTap/);
});
test('Kotlin handles key 718 and the Huawei broadcast with one debounce, debug page kept', () => {
  const kt = read('../../src-tauri/gen/android/app/src/main/java/com/abuelwafa/studio/MainActivity.kt');
  assert.match(kt, /event\.keyCode == 718/);
  assert.match(kt, /BUTTON_DOUBLE_PRESSED"\) notifyPenBodyDoubleTap/);
  assert.match(kt, /< 400\) return/);
  assert.match(kt, /aew:pen-body-double-tap/);
  const settings = read('../pages/settings-center.tsx');
  assert.match(settings, /android-pen-body-double-tap/);
  assert.match(settings, /android-pen-debug/);
});

import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const settingsPath = fileURLToPath(new URL('../pages/settings-center.tsx', import.meta.url));
const preferencesPath = fileURLToPath(new URL('./android-input-preferences.ts', import.meta.url));
const [settings, preferences] = await Promise.all([
  readFile(settingsPath, 'utf8'),
  readFile(preferencesPath, 'utf8'),
]);

test('Android and Windows settings expose configurable screen touch shortcuts', () => {
  const section = settings.indexOf('<SettingCard\n                id="screen-touch-gestures"');
  assert.notEqual(section, -1);
  const platformGate = settings.lastIndexOf('(isAndroidTauri || isWindowsTauri) && (', section);
  assert.notEqual(platformGate, -1);
  assert.ok(platformGate < section);
  assert.match(settings, /isWindowsTauri\s*\?\s*windowsTouchGestures/);
  assert.match(settings, /updateWindowsScreenTouchGestures/);

  for (const id of [
    'oneFingerDoubleTap',
    'oneFingerTripleTap',
    'twoFingerDoubleTap',
    'twoFingerTripleTap',
    'threeFingerTap',
    'threeFingerDoubleTap',
    'threeFingerTripleTap',
  ]) {
    assert.ok(settings.includes(`id: '${id}'`), `missing settings row for ${id}`);
  }

  assert.match(settings, /testId=\{`toggle-screen-touch-\$\{gesture\.id\}`\}/);
  assert.match(settings, /data-testid=\{`select-screen-touch-\$\{gesture\.id\}-action`\}/);
  assert.match(settings, /TACT_GESTURE_ACTIONS\.map/);
});

test('new Android screen shortcuts remain off by default', () => {
  for (const id of [
    'oneFingerDoubleTap',
    'oneFingerTripleTap',
    'threeFingerDoubleTap',
    'threeFingerTripleTap',
  ]) {
    assert.match(preferences, new RegExp(`${id}: \\{ enabled: false,`));
  }
});

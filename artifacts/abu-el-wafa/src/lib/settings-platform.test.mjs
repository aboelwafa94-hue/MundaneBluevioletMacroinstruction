import assert from 'node:assert/strict';
import test from 'node:test';
import { SETTINGS_SECTION_PLATFORMS, settingsPenSectionTitle, settingsPlatform, settingsSectionVisible } from './settings-platform.ts';

test('the installed Android app is android, the installed Windows app is windows, a browser is other', () => {
  assert.equal(settingsPlatform({ platform: 'android', runtime: 'tauri' }), 'android');
  assert.equal(settingsPlatform({ platform: 'windows', runtime: 'tauri' }), 'windows');
  assert.equal(settingsPlatform({ platform: 'windows', runtime: 'browser' }), 'other');
  assert.equal(settingsPlatform({ platform: 'android', runtime: 'browser' }), 'other');
  assert.equal(settingsPlatform({}), 'other');
});

test('the System Bar and keyboard shortcuts exist only in the Windows installed app', () => {
  assert.deepEqual(SETTINGS_SECTION_PLATFORMS['system-control-bar'], ['windows']);
  assert.equal(settingsSectionVisible('system-control-bar', 'windows'), true);
  assert.equal(settingsSectionVisible('system-control-bar', 'android'), false);
  assert.equal(settingsSectionVisible('system-control-bar', 'other'), false);
  assert.equal(settingsSectionVisible('shortcuts', 'windows'), true);
  assert.equal(settingsSectionVisible('shortcuts', 'android'), false);
});

test('every other section is shown on every platform', () => {
  for (const id of ['general', 'appearance', 'library', 'advice', 'pdf', 'annotation', 'tact', 'clock', 'whiteboard', 'calculator', 'workspace', 'performance', 'data', 'about']) {
    for (const platform of ['android', 'windows', 'other']) {
      assert.equal(settingsSectionVisible(id, platform), true, `${id} on ${platform}`);
    }
  }
});

test('the pen page is worded for the platform it runs on', () => {
  assert.equal(settingsPenSectionTitle('android').ar, 'إعدادات القلم');
  assert.equal(settingsPenSectionTitle('windows').ar, 'قلم TACT');
});

test('the settings page takes its section list and its guard from the one table', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('../pages/settings-center.tsx', import.meta.url), 'utf8');
  assert.match(source, /import \{ settingsPenSectionTitle, settingsPlatform, settingsSectionVisible \} from '@\/lib\/settings-platform'/);
  assert.match(source, /const settingsPlatformKind = settingsPlatform\(detectedInputRuntime\)/);
  assert.match(source, /items: group\.items\.filter\(\(item\) => settingsSectionVisible\(item\.id, settingsPlatformKind\)\)/);
  assert.match(source, /case 'system-control-bar': return settingsSectionVisible\('system-control-bar', settingsPlatformKind\) \?/);
  assert.match(source, /searchIndex\.filter\(\(item\) => settingsSectionVisible\(item\.categoryId, settingsPlatformKind\)/);
  // The WRITE/SCROLL button exists on Android too, so its position card is its own card there.
  assert.match(source, /isAndroidTauri && <ModeButtonPositionSettings onSettingsChange=\{markSaved\} \/>/);
});

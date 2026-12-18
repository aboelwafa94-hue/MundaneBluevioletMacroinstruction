import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const tauriRoot = new URL('../../src-tauri/', import.meta.url);
const [library, manifest, lightTheme, darkTheme] = await Promise.all([
  readFile(new URL('../pages/library.tsx', import.meta.url), 'utf8'),
  readFile(new URL('gen/android/app/src/main/AndroidManifest.xml', tauriRoot), 'utf8'),
  readFile(new URL('gen/android/app/src/main/res/values/themes.xml', tauriRoot), 'utf8'),
  readFile(new URL('gen/android/app/src/main/res/values-night/themes.xml', tauriRoot), 'utf8'),
]);

test('external PDF opening shows progress before reading the shared URI and clears it afterward', () => {
  const progressStart = library.indexOf('setOpeningExternalPdfs((current) => [...current, fileName])');
  const readStart = library.indexOf('const bytes = await readFile(uri)');
  const progressEnd = library.indexOf('setOpeningExternalPdfs((current) => {', readStart);

  assert.ok(progressStart >= 0 && readStart > progressStart, 'show progress before reading a potentially large file');
  assert.ok(progressEnd > readStart, 'clear the progress state in the read/import cleanup path');
  assert.match(library, /Receiving and opening PDF…/);
  assert.match(library, /Large files take longer; keep the app open\./);
});

test('Android cold launch for a shared PDF uses the app background instead of a white window', () => {
  assert.match(manifest, /android:name="\.MainActivity"[\s\S]*?android:theme="@style\/Theme\.abu_el_wafa_launch"/);
  assert.match(lightTheme, /Theme\.abu_el_wafa_launch[\s\S]*?android:windowBackground[\s\S]*?app_launch_background/);
  assert.match(darkTheme, /Theme\.abu_el_wafa_launch[\s\S]*?android:windowBackground[\s\S]*?app_launch_background/);
  assert.match(manifest, /android:name="\.AssistantBrowserActivity"[\s\S]*?android:theme="@style\/Theme\.abu_el_wafa_studio"/);
});

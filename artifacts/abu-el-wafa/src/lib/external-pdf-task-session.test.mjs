import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const appRoot = new URL('../', import.meta.url);
const tauriRoot = new URL('../../src-tauri/', import.meta.url);
const [app, rust, manifest, mainActivity, defaultCapability, pdfImportCapability] = await Promise.all([
  readFile(new URL('App.tsx', appRoot), 'utf8'),
  readFile(new URL('src/lib.rs', tauriRoot), 'utf8'),
  readFile(new URL('gen/android/app/src/main/AndroidManifest.xml', tauriRoot), 'utf8'),
  readFile(new URL('gen/android/app/src/main/java/com/abuelwafa/studio/MainActivity.kt', tauriRoot), 'utf8'),
  readFile(new URL('capabilities/default.json', tauriRoot), 'utf8'),
  readFile(new URL('capabilities/android-pdf-import.json', tauriRoot), 'utf8'),
]);

test('Android opens shared PDFs through the existing main activity', () => {
  assert.match(app, /const consumeIncomingPdfs = async \(\) =>/);
  assert.match(app, /queueIncomingPdfUris\(uris\)/);
  assert.match(app, /if \(await invoke<boolean>\('has_opened_pdf_uris'\)\) await consumeIncomingPdfs\(\)/);
  assert.match(app, /const handleIncomingEvent = \(\) => \{\s*void consumeIncomingPdfs\(\)/);
  assert.doesNotMatch(app, /ExternalPdfActivity|showExternalPdfTask|new WebviewWindow/);
});

test('Android manifest keeps PDF import on the backward-compatible task', () => {
  assert.doesNotMatch(manifest, /ExternalPdfActivity|\.external-pdf/);
  assert.match(manifest, /android:name="\.MainActivity"[\s\S]*?android:exported="true"/);
  assert.match(manifest, /android:name="android\.intent\.action\.VIEW"/);
  assert.match(mainActivity, /open class MainActivity/);
  assert.match(mainActivity, /intent\.action == Intent\.ACTION_VIEW\) bringTaskToFront\(\)/);
  assert.match(mainActivity, /manager\?\.appTasks\?\.firstOrNull\(\)\?\.moveToFront\(\)/);
});

test('main Android task can read shared PDFs without extra Android permissions', () => {
  assert.match(rust, /fn has_opened_pdf_uris/);
  assert.match(rust, /take_opened_pdf_uris,\s*has_opened_pdf_uris/);
  assert.match(defaultCapability, /"main"/);
  assert.doesNotMatch(defaultCapability, /external-pdf/);
  assert.match(pdfImportCapability, /"windows":\s*\["main"\]/);
});

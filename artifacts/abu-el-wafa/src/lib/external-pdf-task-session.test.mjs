import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const appRoot = new URL('../', import.meta.url);
const tauriRoot = new URL('../../src-tauri/', import.meta.url);
const [
  app, library, workspace, sessionProvider, sessionHelper, rust, manifest, mainActivity, externalActivity,
  defaultCapability, pdfImportCapability, externalWindowCapability,
] = await Promise.all([
  readFile(new URL('App.tsx', appRoot), 'utf8'),
  readFile(new URL('pages/library.tsx', appRoot), 'utf8'),
  readFile(new URL('pages/workspace.tsx', appRoot), 'utf8'),
  readFile(new URL('lib/workspace-snapshot-session.tsx', appRoot), 'utf8'),
  readFile(new URL('lib/external-pdf-session.ts', appRoot), 'utf8'),
  readFile(new URL('src/lib.rs', tauriRoot), 'utf8'),
  readFile(new URL('gen/android/app/src/main/AndroidManifest.xml', tauriRoot), 'utf8'),
  readFile(new URL('gen/android/app/src/main/java/com/abuelwafa/studio/MainActivity.kt', tauriRoot), 'utf8'),
  readFile(new URL('gen/android/app/src/main/java/com/abuelwafa/studio/ExternalPdfActivity.kt', tauriRoot), 'utf8'),
  readFile(new URL('capabilities/default.json', tauriRoot), 'utf8'),
  readFile(new URL('capabilities/android-pdf-import.json', tauriRoot), 'utf8'),
  readFile(new URL('capabilities/android-external-pdf-window.json', tauriRoot), 'utf8'),
]);

test('Telegram PDFs open in a dedicated Android task without navigating the regular workspace', () => {
  assert.match(app, /new WebviewWindow\(EXTERNAL_PDF_WINDOW_LABEL/);
  assert.match(app, /activityName: 'ExternalPdfActivity'/);
  assert.match(app, /createdByActivityName: 'MainActivity'/);
  assert.match(app, /if \(externalPdfWindow\) void consumeIncomingPdfs/);
  assert.match(app, /else void showExternalPdfTask/);
  assert.match(app, /if \(currentLocation\.current !== ['"]\/['"]\) navigateRef\.current\(['"]\/['"]\)/);
});

test('external and regular Android tasks keep separate workspace restoration state', () => {
  assert.match(manifest, /android:name="\.ExternalPdfActivity"[\s\S]*?android:launchMode="singleTask"[\s\S]*?android:taskAffinity="\$\{applicationId\}\.external-pdf"[\s\S]*?android:exported="false"/);
  assert.match(externalActivity, /class ExternalPdfActivity : MainActivity\(\)/);
  assert.match(mainActivity, /open class MainActivity/);
  assert.doesNotMatch(mainActivity, /moveTaskToFront/);
  assert.match(sessionHelper, /EXTERNAL_PDF_WINDOW_LABEL = 'external-pdf'/);
  assert.match(workspace, /WORKSPACE_LAYOUT_STORAGE_KEY\}:external-pdf/);
  assert.match(workspace, /aew:last-document:external-pdf/);
  assert.match(library, /externalPdfTask \? 'aew:last-document:external-pdf' : 'aew:last-document'/);
  assert.match(sessionProvider, /isolatedSession \|\| state\.startupSnapshot/);
  assert.match(app, /WorkspaceSnapshotSessionProvider isolatedSession=\{isolatedPdfSession\}/);
});

test('external task can read Android shared PDFs without granting extra Android permissions', () => {
  assert.match(rust, /fn has_opened_pdf_uris/);
  assert.match(rust, /take_opened_pdf_uris,\s*has_opened_pdf_uris/);
  assert.match(defaultCapability, /"external-pdf"/);
  assert.match(pdfImportCapability, /"main", "external-pdf"/);
  assert.match(externalWindowCapability, /"platforms":\s*\["android"\]/);
  assert.match(externalWindowCapability, /"core:webview:allow-create-webview-window"/);
});

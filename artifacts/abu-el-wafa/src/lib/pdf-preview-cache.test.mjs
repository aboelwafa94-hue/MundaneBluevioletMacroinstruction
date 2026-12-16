import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const storage = readFileSync(new URL('./pdf-preview-storage.ts', import.meta.url), 'utf8');
const canvas = readFileSync(new URL('../components/pdf-canvas.tsx', import.meta.url), 'utf8');
const indexer = readFileSync(new URL('./pdf-preview-indexer.ts', import.meta.url), 'utf8');
const workspace = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
const androidCapability = readFileSync(new URL('../../src-tauri/capabilities/android-pdf-import.json', import.meta.url), 'utf8');

test('Android page previews use a small, byte-capped cache in app-local storage', () => {
  assert.match(storage, /PDF_DISK_PREVIEW_MAX_WIDTH = 160/);
  assert.match(storage, /PDF_PREVIEW_DISK_BUDGET_BYTES = 10 \* 1024 \* 1024 \* 1024/);
  assert.match(storage, /BaseDirectory\.AppLocalData/);
  assert.match(androidCapability, /"fs:allow-exists"/);
  assert.match(storage, /if \(!isAndroidTauriRuntime\(\)\) return null/);
  assert.match(storage, /registerPdfCacheInvalidator/);
  assert.match(androidCapability, /"\$APPLOCALDATA\/pdf-page-previews\/\*\*"/);
});

test('rendered previews persist and reload without changing the PDF source', () => {
  assert.match(canvas, /persistPdfPreviewCanvas\(\{/);
  assert.match(canvas, /readPdfPreviewDiskEntry\(docId, pageNumber, rotation\)/);
  assert.match(canvas, /createImageBitmap\(stored\.blob\)/);
  assert.match(canvas, /isAndroidTauriRuntime\(\) \? PDF_DISK_PREVIEW_MAX_WIDTH : THUMB_MAX_WIDTH/);
  assert.match(canvas, /androidDiagnosticsEnabled \? PDF_DISK_PREVIEW_MAX_WIDTH : THUMB_MAX_WIDTH/);
  assert.match(storage, /canvas\.toBlob\(\(value\) => resolve\(value\), 'image\/webp', 0\.72\)/);
  assert.doesNotMatch(storage, /putBlob\(|saveAnnotationBatch\(|deleteBlob\(/);
});

test('background indexing prioritizes nearby pages and pauses on interaction', () => {
  assert.match(indexer, /priorityPages\.find\(\(pageNumber\) => !ready\.has\(pageNumber\)\)/);
  assert.match(indexer, /isAppScrollRenderHeld\(\)/);
  assert.match(indexer, /isAppPinchZoomActive\(\)/);
  assert.match(indexer, /isAppInteractionRenderHeld\(\)/);
  assert.match(workspace, /startAndroidPdfPreviewIndexing\(\{/);
});

test('Android waits for every low-resolution preview before exposing the PDF reader', () => {
  assert.match(indexer, /export async function prepareAndroidPdfPreviews/);
  assert.match(indexer, /PREVIEW_WRITE_ATTEMPTS = 3/);
  assert.match(indexer, /throw new PdfPreviewPreparationError\(pageNumber, total\)/);
  assert.match(storage, /fs\.exists\(/);
  assert.match(canvas, /const persisted = await persistPdfPreviewCanvas/);
  assert.match(workspace, /await prepareAndroidPdfPreviews\(\{/);
  assert.match(workspace, /Saving low-resolution page previews/);
  assert.ok(workspace.indexOf('await prepareAndroidPdfPreviews({') < workspace.indexOf('setPdf(doc)'));
});

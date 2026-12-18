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
  assert.match(canvas, /memoryMaxWidth\s*\?\?\s*\(isAndroidTauriRuntime\(\) \? PDF_DISK_PREVIEW_MAX_WIDTH : THUMB_MAX_WIDTH\)/,
    'ordinary previews retain the existing memory-size limit');
  assert.match(canvas, /visibleMotionPreview \? ANDROID_MOTION_PREVIEW_MAX_WIDTH : undefined/,
    'only visible motion previews may use a larger in-memory thumbnail');
  assert.match(storage, /PDF_DISK_PREVIEW_MAX_WIDTH = 160/,
    'the persisted offline preview format stays unchanged');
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

test('Android opens the PDF without waiting for complete low-resolution preview coverage', () => {
  assert.doesNotMatch(indexer, /prepareAndroidPdfPreviews|PdfPreviewPreparationError/);
  assert.match(indexer, /export function startAndroidPdfPreviewIndexing/);
  assert.match(storage, /fs\.exists\(/);
  assert.match(canvas, /const persisted = await persistPdfPreviewCanvas/);
  assert.doesNotMatch(workspace, /prepareAndroidPdfPreviews|pdfPreviewPreparation|Saving low-resolution page previews/);
  assert.match(workspace, /setPdf\(doc\);[\s\S]*?finishPdfTiming\('open', docId\);/);
  assert.match(workspace, /if \(!pdf \|\| meta\?\.kind !== 'pdf'\) return;[\s\S]*?startAndroidPdfPreviewIndexing\(\{/);
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const storage = readFileSync(new URL('./pdf-preview-storage.ts', import.meta.url), 'utf8');
const qualityStorage = readFileSync(new URL('./pdf-quality-preview-storage.ts', import.meta.url), 'utf8');
const canvas = readFileSync(new URL('../components/pdf-canvas.tsx', import.meta.url), 'utf8');
const indexer = readFileSync(new URL('./pdf-preview-indexer.ts', import.meta.url), 'utf8');
const workspace = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
const androidCapability = readFileSync(new URL('../../src-tauri/capabilities/android-pdf-import.json', import.meta.url), 'utf8');

test('Android page previews use a small, byte-capped cache in app-local storage', () => {
  assert.match(storage, /PDF_DISK_PREVIEW_MAX_WIDTH = 160/);
  assert.match(storage, /LEGACY_PDF_DISK_PREVIEW_MAX_WIDTH = 240/,
    'the current 160px reader must still load previews persisted by the earlier 240px build');
  assert.match(storage, /const fallbackEntry = entry \?\? current\.entries\.find/);
  assert.match(storage, /candidate\.previewSize \?\? PDF_DISK_PREVIEW_MAX_WIDTH\) === LEGACY_PDF_DISK_PREVIEW_MAX_WIDTH/);
  assert.match(storage, /normalizedRotation\(candidate\.rotation\) === normalizedRotation\(input\.rotation\)\)\)/,
    'writing a 160px replacement must remove old-size metadata for the same file path');
  assert.match(storage, /PDF_PREVIEW_DISK_BUDGET_BYTES = 9 \* 1024 \* 1024 \* 1024/);
  assert.match(storage, /BaseDirectory\.AppLocalData/);
  assert.match(androidCapability, /"fs:allow-exists"/);
  assert.match(storage, /if \(!isAndroidTauriRuntime\(\)\) return null/);
  assert.match(storage, /registerPdfCacheInvalidator/);
  assert.match(androidCapability, /"\$APPLOCALDATA\/pdf-page-previews\/\*\*"/);
});

test('Android keeps higher-detail previews for three nearby pages under a separate disk cap', () => {
  assert.match(qualityStorage, /PDF_QUALITY_PREVIEW_MAX_WIDTH = 960/);
  assert.match(qualityStorage, /PDF_QUALITY_PREVIEW_MAX_PIXELS = 2_000_000/);
  assert.match(qualityStorage, /PDF_QUALITY_PREVIEW_DISK_BUDGET_BYTES = 1024 \* 1024 \* 1024/);
  assert.match(qualityStorage, /enforcePdfPreviewDiskBudget/);
  assert.match(qualityStorage, /BaseDirectory\.AppLocalData/);
  assert.match(qualityStorage, /setPersistentPdfQualityPreviewWindow/);
  assert.match(qualityStorage, /activeWindow\.pages\.has\(entry\.pageNumber\)/);
  assert.match(qualityStorage, /trimDiskCache/);
  assert.match(qualityStorage, /registerPdfCacheInvalidator/);
  assert.doesNotMatch(qualityStorage, /const removed = current\.entries\.filter\(\(entry\) => entry\.docId === docId && !latestPages\.has/);
  assert.match(androidCapability, /"\$APPLOCALDATA\/pdf-page-quality-previews\/\*\*"/);
});

test('rendered previews persist and reload without changing the PDF source', () => {
  assert.match(canvas, /persistPdfPreviewCanvas\(\{/);
  assert.match(canvas, /readPdfPreviewDiskEntry\(docId, contentVersion, pageNumber, rotation/);
  assert.match(canvas, /createImageBitmap\(stored\.blob\)/);
  assert.match(canvas, /memoryMaxWidth\s*\?\?\s*\(isAndroidTauriRuntime\(\) \? PDF_DISK_PREVIEW_MAX_WIDTH : THUMB_MAX_WIDTH\)/,
    'ordinary previews retain the existing memory-size limit');
  assert.match(canvas, /visibleMotionPreview \? ANDROID_MOTION_PREVIEW_MAX_WIDTH : undefined/,
    'only visible motion previews may use a larger in-memory thumbnail');
  assert.match(storage, /PDF_DISK_PREVIEW_MAX_WIDTH = 160/,
    'the persisted offline preview format stays unchanged');
  assert.match(storage, /canvas\.toBlob\(\(value\) => resolve\(value\), 'image\/webp', 0\.72\)/);
  assert.doesNotMatch(storage, /putBlob\(|saveAnnotationBatch\(|deleteBlob\(/);
  assert.match(canvas, /persistPdfQualityPreviewCanvas\(\{/);
  assert.match(canvas, /readPdfQualityPreviewDiskEntry\(docId, contentVersion, pageNumber, rotation/);
  assert.match(storage, /contentVersion\?: string/);
  assert.match(storage, /previewSize\?: number/);
  assert.match(storage, /entry\.contentVersion === contentVersion/);
  assert.match(storage, /fallbackEntry\.baseWidth, expectedBaseSize\.width/);
  assert.match(qualityStorage, /dimensionsMatch\(entry\.baseWidth, expectedBaseSize\.width/);
  assert.match(workspace, /contentVersion=\{p\.contentVersion\}/);
});

test('background indexing prioritizes nearby pages and pauses on interaction', () => {
  assert.match(indexer, /priorityPages\.find\(\(pageNumber\) => !ready\.has\(pageNumber\)\)/);
  assert.match(indexer, /isAppScrollRenderHeld\(\)/);
  assert.match(indexer, /isAppPinchZoomActive\(\)/);
  assert.match(indexer, /isAppInteractionRenderHeld\(\)/);
  assert.match(workspace, /startAndroidPdfPreviewIndexing\(\{/);
  assert.match(workspace, /contentVersion: meta\.contentVersion \?\? docId/);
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

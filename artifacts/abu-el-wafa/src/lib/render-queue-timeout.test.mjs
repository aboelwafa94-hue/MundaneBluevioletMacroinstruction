import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('page render steps are bounded so a stuck page frees its render slot', () => {
  const canvas = read('../components/pdf-canvas.tsx');
  assert.match(canvas, /withTimeout\(pdf\.getPage\(pageNumber\), PAGE_STEP_TIMEOUT_MS/);
  assert.match(canvas, /withTimeout\(mainTask\.promise, PAGE_STEP_TIMEOUT_MS, PAGE_TIMEOUT_MESSAGE, \(\) => mainTask\.cancel\(\)\)/);
  assert.match(canvas, /withTimeout\(previewTask\.promise, PREVIEW_STEP_TIMEOUT_MS/);
  assert.match(canvas, /release\?\.\(\);/);
  assert.match(canvas, /visibleFullRasterWaiting[\s\S]*?render\.cancelForPriority\(\)/,
    'a waiting current page must free the Android slot from lower-priority full renders');
});

test('library inspectPdf cannot hang on open, thumbnail or destroy', () => {
  const pdf = read('./pdf.ts');
  assert.match(pdf, /withTimeout\(task\.promise, PDF_OPEN_TIMEOUT_MS/);
  assert.match(pdf, /withTimeout\(renderPdfFirstPageThumbnail\(pdf\), PDF_THUMBNAIL_TIMEOUT_MS/);
  assert.match(pdf, /Promise\.race\(\[task\.destroy\(\)/);
});

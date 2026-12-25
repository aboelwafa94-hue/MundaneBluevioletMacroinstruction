import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { pdfPreviewPriorityOrder, pdfQualityPreviewPriorityOrder } from './pdf-preview-priority';

test('preview indexing prioritizes the current page and two pages in scroll direction', () => {
  assert.deepEqual(pdfPreviewPriorityOrder(7, 1, 20), [7, 8, 9, 6, 5]);
  assert.deepEqual(pdfPreviewPriorityOrder(7, -1, 20), [7, 6, 5, 8, 9]);
});

test('preview priority order clamps to document bounds without duplicate pages', () => {
  assert.deepEqual(pdfPreviewPriorityOrder(1, -1, 4), [1, 2, 3]);
  assert.deepEqual(pdfPreviewPriorityOrder(4, 1, 4), [4, 3, 2]);
  assert.deepEqual(pdfPreviewPriorityOrder(1, 1, 1), [1]);
  assert.deepEqual(pdfPreviewPriorityOrder(1, 1, 0), []);
});

test('quality previews retain exactly the current page and two pages in reading direction', () => {
  assert.deepEqual(pdfQualityPreviewPriorityOrder(7, 1, 20), [7, 8, 9]);
  assert.deepEqual(pdfQualityPreviewPriorityOrder(7, -1, 20), [7, 6, 5]);
  assert.deepEqual(pdfQualityPreviewPriorityOrder(1, -1, 4), [1, 2, 3]);
  assert.deepEqual(pdfQualityPreviewPriorityOrder(4, 1, 4), [4, 3, 2]);
  assert.deepEqual(pdfQualityPreviewPriorityOrder(1, 1, 1), [1]);
  assert.deepEqual(pdfQualityPreviewPriorityOrder(1, 1, 0), []);
});

test('background preview indexing waits for real browser idle time and rechecks active motion', async () => {
  const indexer = await readFile(new URL('./pdf-preview-indexer.ts', import.meta.url), 'utf8');
  assert.match(indexer, /requestIdleCallback/);
  assert.match(indexer, /deadline\.timeRemaining\(\) >= MIN_PREVIEW_IDLE_MS/);
  assert.match(indexer, /await waitForPreviewIdleSlot\(controller\.signal\);/);
  assert.match(indexer, /if \(controller\.signal\.aborted \|\| renderIsHeld\(\)\) continue;/);
  assert.match(indexer, /qualityReady/);
  assert.match(indexer, /qualityPreview:\s*true/);
});

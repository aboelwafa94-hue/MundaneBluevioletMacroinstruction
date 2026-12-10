import assert from 'node:assert/strict';
import test from 'node:test';
import { pdfPreviewPriorityOrder } from './pdf-preview-priority';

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

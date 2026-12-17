import assert from 'node:assert/strict';
import test from 'node:test';
import { pdfBookPageWindow } from './pdf-book-mode.ts';

test('book mode mounts only the current page and its immediate neighbors', () => {
  assert.deepEqual(pdfBookPageWindow(9, 500), {
    pageNumbers: [8, 9, 10],
    initialIndex: 1,
  });
});

test('book mode keeps the current page centered at either document edge', () => {
  assert.deepEqual(pdfBookPageWindow(1, 4), {
    pageNumbers: [1, 2],
    initialIndex: 0,
  });
  assert.deepEqual(pdfBookPageWindow(4, 4), {
    pageNumbers: [3, 4],
    initialIndex: 1,
  });
});

test('book mode clamps invalid page values and handles an empty document', () => {
  assert.deepEqual(pdfBookPageWindow(-7, 2), {
    pageNumbers: [1, 2],
    initialIndex: 0,
  });
  assert.deepEqual(pdfBookPageWindow(8, 2), {
    pageNumbers: [1, 2],
    initialIndex: 1,
  });
  assert.deepEqual(pdfBookPageWindow(1, 0), {
    pageNumbers: [],
    initialIndex: 0,
  });
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isPdfBookEdgeGestureAllowed,
  pdfBookLocalPageIndex,
  pdfBookPageWindow,
  resolvePdfBookSwipeDirection,
} from './pdf-book-mode.ts';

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

test('book mode maps the active document page to its local flipbook index', () => {
  assert.equal(pdfBookLocalPageIndex([8, 9, 10], 9), 1);
  assert.equal(pdfBookLocalPageIndex([1, 2], 1), 0);
  assert.equal(pdfBookLocalPageIndex([499, 500], 500), 1);
  assert.equal(pdfBookLocalPageIndex([1, 2], 8), 0);
});

test('book-mode edge swipes extend inward for touch without widening the pen writing zone', () => {
  assert.equal(isPdfBookEdgeGestureAllowed('touch', 80, 48), true);
  assert.equal(isPdfBookEdgeGestureAllowed('pen', 48, 48), true);
  assert.equal(isPdfBookEdgeGestureAllowed('pen', 49, 48), false);
  assert.equal(isPdfBookEdgeGestureAllowed('pen', 80, 48, true), true);
  assert.equal(isPdfBookEdgeGestureAllowed('mouse', 20, 48), false);
});

test('book-mode fast swipes use RTL direction and reject slow or diagonal gestures', () => {
  const swipe = (overrides = {}) => resolvePdfBookSwipeDirection({
    deltaX: -80,
    deltaY: 10,
    elapsedMs: 180,
    swipeDistancePx: 30,
    readingDirection: 'rtl',
    ...overrides,
  });

  assert.equal(swipe(), 'prev');
  assert.equal(swipe({ deltaX: 80 }), 'next');
  assert.equal(swipe({ readingDirection: 'ltr' }), 'next');
  assert.equal(swipe({ elapsedMs: 250 }), null);
  assert.equal(swipe({ deltaY: 61 }), null);
  assert.equal(swipe({ deltaX: 30 }), null);
});

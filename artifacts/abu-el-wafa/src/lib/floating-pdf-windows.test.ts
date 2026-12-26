import assert from 'node:assert/strict';
import test from 'node:test';
import {
  collapseUnpinnedFloatingPdfWindows,
  createFloatingPdfWindow,
  focusFloatingPdfWindow,
  normalizeFloatingPdfWindows,
  removeFloatingPdfWindow,
  updateFloatingPdfWindow,
} from './floating-pdf-windows';

test('old single-window layouts migrate without losing their visible state', () => {
  assert.deepEqual(normalizeFloatingPdfWindows([], {
    docId: 'pdf-a',
    defaults: { x: 120, y: 80, width: 500, height: 520, opacity: 82, pinned: true, hidden: false },
  }), [{
    id: 'legacy-floating:pdf-a',
    docId: 'pdf-a',
    x: 120,
    y: 80,
    width: 500,
    height: 520,
    opacity: 82,
    pinned: true,
    hidden: false,
    zIndex: 1,
  }]);
});

test('the same PDF can have multiple independent floating instances', () => {
  const first = createFloatingPdfWindow([], 'pdf-a', 'window-a');
  const second = createFloatingPdfWindow([first], 'pdf-a', 'window-b');
  assert.equal(first.docId, second.docId);
  assert.notEqual(first.id, second.id);
  assert.notDeepEqual(
    updateFloatingPdfWindow([first, second], first.id, { x: 240 }),
    updateFloatingPdfWindow([first, second], second.id, { x: 240 }),
  );
});

test('tapping a window raises it, and primary interaction hides only unpinned windows', () => {
  const windows = [
    { ...createFloatingPdfWindow([], 'pdf-a', 'a'), zIndex: 1 },
    { ...createFloatingPdfWindow([], 'pdf-b', 'b'), zIndex: 2, pinned: true },
    { ...createFloatingPdfWindow([], 'pdf-c', 'c'), zIndex: 3, hidden: true },
  ];
  const raised = focusFloatingPdfWindow(windows, 'a');
  assert.equal(raised[0]?.zIndex, 4);
  const collapsed = collapseUnpinnedFloatingPdfWindows(raised);
  assert.equal(collapsed[0]?.hidden, true);
  assert.equal(collapsed[1]?.hidden, false);
  assert.equal(collapsed[2]?.hidden, true);
});

test('closing one instance leaves another instance of the same PDF open', () => {
  const first = createFloatingPdfWindow([], 'pdf-a', 'first');
  const second = createFloatingPdfWindow([first], 'pdf-a', 'second');
  assert.deepEqual(removeFloatingPdfWindow([first, second], first.id), [second]);
});

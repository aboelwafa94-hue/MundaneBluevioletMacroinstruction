import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_LAYER_VIEW,
  DEFAULT_WHITEBOARD_DISPLAY,
  layerViewFor,
  normalizeBoardPageReferences,
  normalizeLayerView,
  normalizeWhiteboardDisplaySettings,
  normalizeWhiteboardDisplayOverrides,
  normalizeWhiteboardFileSettingsOverrides,
  parsePageSelection,
  setBoardPageReference,
  sourcePageForBoardPage,
  WHITEBOARD_PAPER_SIZE_OPTIONS,
  WHITEBOARD_TEMPLATE_OPTIONS,
  whiteboardPageSize,
  whiteboardTemplateDividerPositions,
  withLayerView,
} from './whiteboard-state.ts';

test('PDF and whiteboard keep independent page, zoom, fit, and scroll anchors', () => {
  let stored = withLayerView({}, 'page', {
    page: 3, zoom: 1.35, fit: null, scrollTop: 1900, scrollLeft: 0, anchorPage: 3, anchorOffset: 0.24,
  });
  stored = withLayerView(stored, 'board', {
    page: 2, zoom: 0.82, fit: 'page', scrollTop: 640, scrollLeft: 0, anchorPage: 2, anchorOffset: 0.6,
  });
  assert.equal(layerViewFor(stored, 'page').page, 3);
  assert.equal(layerViewFor(stored, 'page').scrollTop, 1900);
  assert.equal(layerViewFor(stored, 'board').page, 2);
  assert.equal(layerViewFor(stored, 'board').zoom, 0.82);
  assert.equal(layerViewFor(stored, 'board').anchorOffset, 0.6);
});

test('legacy view state still opens on its saved layer and initializes the other layer safely', () => {
  const legacy = { layer: 'page', page: 4, zoom: 1.2, fit: 'width', scrollTop: 900, scrollLeft: 0 };
  assert.equal(layerViewFor(legacy, 'page').page, 4);
  assert.deepEqual(layerViewFor(legacy, 'board', DEFAULT_LAYER_VIEW), DEFAULT_LAYER_VIEW);
  assert.equal(normalizeLayerView({ page: 0, zoom: 99, scrollTop: -2 }).page, 1);
  assert.equal(normalizeLayerView({ page: 0, zoom: 99, scrollTop: -2 }).zoom, 4);
});

test('board source-page references are independent, optional, and stable while navigating', () => {
  const initial = normalizeBoardPageReferences({}, 12);
  assert.equal(sourcePageForBoardPage(initial, 2, 12), null);
  const edited = setBoardPageReference(initial, 2, 7, 12);
  assert.equal(sourcePageForBoardPage(edited, 2, 12), 7);
  assert.equal(sourcePageForBoardPage(edited, 3, 12), null);
  const unlinked = setBoardPageReference(edited, 2, null, 12);
  assert.equal(sourcePageForBoardPage(unlinked, 2, 12), null);
  assert.equal(sourcePageForBoardPage(edited, 2, 12), 7);
  assert.deepEqual(normalizeBoardPageReferences({ 1: 3, 2: 900, bad: 1, 4: null }, 12), { 1: 3, 4: null });
});

test('whiteboard view settings normalize safe defaults and page selections', () => {
  assert.deepEqual(normalizeWhiteboardDisplaySettings({ orientation: 'landscape', displayMode: 'stretch', scrollAxis: 'horizontal' }), {
    orientation: 'landscape', displayMode: 'stretch', scrollAxis: 'horizontal', paperSize: 'original', template: 'blank',
  });
  assert.deepEqual(normalizeWhiteboardDisplaySettings({}), DEFAULT_WHITEBOARD_DISPLAY);
  assert.equal(DEFAULT_WHITEBOARD_DISPLAY.displayMode, 'fit-width');
  assert.equal(normalizeWhiteboardDisplaySettings({ paperSize: 'a3' }).orientation, 'portrait');
  assert.deepEqual(WHITEBOARD_PAPER_SIZE_OPTIONS.map(({ value }) => value), ['original', 'a4', 'a3']);
  assert.deepEqual(WHITEBOARD_TEMPLATE_OPTIONS.map(({ value }) => value), [
    'blank', 'ruled', 'grid', 'split-halves', 'columns-three', 'thirds', 'margin',
  ]);
  assert.equal(DEFAULT_WHITEBOARD_DISPLAY.orientation, 'original');
  assert.deepEqual(whiteboardPageSize('original', { width: 720, height: 510 }, 'original'), { width: 720, height: 510 });
  assert.deepEqual(whiteboardPageSize('portrait', { width: 720, height: 510 }, 'a4'), { width: 595, height: 842 });
  assert.deepEqual(whiteboardPageSize('landscape', { width: 720, height: 510 }, 'a4'), { width: 842, height: 595 });
  assert.deepEqual(whiteboardPageSize('portrait', { width: 720, height: 510 }, 'a3'), { width: 842, height: 1191 });
  assert.deepEqual(whiteboardPageSize('landscape', { width: 720, height: 510 }, 'a3'), { width: 1191, height: 842 });
  assert.deepEqual(whiteboardPageSize('portrait', { width: 720, height: 510 }, 'original'), { width: 510, height: 720 });
  assert.deepEqual(whiteboardPageSize('landscape', { width: 720, height: 510 }, 'original'), { width: 720, height: 510 });
  assert.deepEqual(normalizeWhiteboardDisplayOverrides({ version: 2, overrides: { ruled: true } }), { template: 'ruled' });
  assert.deepEqual(normalizeWhiteboardFileSettingsOverrides({ version: 2, overrides: { ruled: false } }), { template: 'blank' });
  assert.deepEqual(whiteboardTemplateDividerPositions('split-halves'), [0.5]);
  assert.deepEqual(whiteboardTemplateDividerPositions('columns-three'), [1 / 3, 2 / 3]);
  assert.deepEqual(whiteboardTemplateDividerPositions('thirds'), [2 / 3]);
  assert.deepEqual(whiteboardTemplateDividerPositions('margin'), [0.86]);
  assert.deepEqual(whiteboardTemplateDividerPositions('blank'), []);
  assert.deepEqual(parsePageSelection('1, 3،5', 7), [1, 3, 5]);
  assert.deepEqual(parsePageSelection('2, 8', 7), []);
});

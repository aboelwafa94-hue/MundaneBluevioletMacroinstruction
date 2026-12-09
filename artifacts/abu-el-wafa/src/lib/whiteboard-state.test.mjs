import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_LAYER_VIEW,
  DEFAULT_WHITEBOARD_CUSTOM_DIMENSIONS,
  DEFAULT_WHITEBOARD_DISPLAY,
  layerViewFor,
  normalizeBoardPageReferences,
  insertBoardPageReferencesAfter,
  insertSharedBoardPageReferencesAfter,
  normalizeLayerView,
  normalizeWhiteboardDisplaySettings,
  normalizeWhiteboardDisplayOverrides,
  normalizeWhiteboardFileSettingsOverrides,
  normalizeWhiteboardCustomDimensions,
  normalizeWhiteboardCustomPresets,
  normalizeWhiteboardPageState,
  validateWhiteboardCustomDimensions,
  whiteboardDimensionsToPoints,
  parsePageSelection,
  setBoardPageReference,
  sourcePageForBoardPage,
  WHITEBOARD_PAPER_SIZE_OPTIONS,
  WHITEBOARD_TEMPLATE_OPTIONS,
  whiteboardPageSize,
  whiteboardTemplateDividerPositions,
  whiteboardTemplateDividers,
  withLayerView,
} from './whiteboard-state.ts';
import { computeWhiteboardPageFlow } from './whiteboard-page-layout.ts';
import { capturePageFlowAnchor, pageFlowScrollPosition } from './page-flow-anchor.ts';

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

test('whiteboard keeps the same page-relative reading position across axis changes and reopening', () => {
  const source = { width: 595, height: 842 };
  const pages = [
    whiteboardPageSize('portrait', source, 'a4'),
    whiteboardPageSize('landscape', source, 'a3'),
    whiteboardPageSize('landscape', source, 'original'),
  ];
  const zoom = 1.35;
  const scaledPages = pages.map(({ width, height }) => ({
    w: Math.round(width * zoom),
    h: Math.round(height * zoom),
  }));
  const makeFlow = (axis) => ({
    ...computeWhiteboardPageFlow(scaledPages, axis),
    horizontal: axis === 'horizontal',
    ws: scaledPages.map(({ w }) => w),
    hs: scaledPages.map(({ h }) => h),
  });
  const vertical = makeFlow('vertical');
  const horizontal = makeFlow('horizontal');
  const pageIndex = 1;
  const offset = 0.42;
  const initialScrollTop = vertical.tops[pageIndex] + vertical.hs[pageIndex] * offset;
  const anchor = capturePageFlowAnchor(vertical, initialScrollTop, 0);

  assert.equal(anchor.anchorPage, pageIndex + 1);
  assert.ok(Math.abs(anchor.anchorOffset - offset) < 1e-10);

  const horizontalScrollLeft = pageFlowScrollPosition(horizontal, anchor);
  const afterAxisChange = capturePageFlowAnchor(horizontal, 0, horizontalScrollLeft);
  assert.equal(afterAxisChange.anchorPage, pageIndex + 1);
  assert.ok(Math.abs(afterAxisChange.anchorOffset - offset) < 1e-10);

  const pdfView = {
    page: 4, zoom: 1.8, fit: 'width', scrollTop: 1200, scrollLeft: 0, anchorPage: 4, anchorOffset: 0.3,
  };
  let stored = withLayerView({}, 'page', pdfView);
  stored = withLayerView(stored, 'board', {
    page: pageIndex + 1,
    zoom,
    fit: null,
    scrollTop: initialScrollTop,
    scrollLeft: 0,
    anchorPage: anchor.anchorPage,
    anchorOffset: anchor.anchorOffset,
  });
  const reopenedBoard = layerViewFor(stored, 'board');
  const reopenedScrollLeft = pageFlowScrollPosition(horizontal, {
    anchorPage: reopenedBoard.anchorPage,
    anchorOffset: reopenedBoard.anchorOffset,
  });
  const reopenedAnchor = capturePageFlowAnchor(horizontal, 0, reopenedScrollLeft);

  assert.equal(reopenedBoard.page, pageIndex + 1);
  assert.equal(reopenedBoard.zoom, zoom);
  assert.equal(reopenedAnchor.anchorPage, pageIndex + 1);
  assert.ok(Math.abs(reopenedAnchor.anchorOffset - offset) < 1e-10);
  assert.deepEqual(layerViewFor(stored, 'page'), pdfView);

  const savedDisplaySettings = normalizeWhiteboardDisplayOverrides({ scrollAxis: 'horizontal' });
  const reopenedDisplaySettings = normalizeWhiteboardDisplaySettings(savedDisplaySettings);
  assert.equal(reopenedDisplaySettings.scrollAxis, 'horizontal');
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
  assert.deepEqual(insertBoardPageReferencesAfter({ 1: 2, 2: 5, 4: null }, 1, 12), {
    1: 2, 3: 5, 5: null,
  });
});

test('inserting a shared whiteboard page shifts references for every linked document independently', () => {
  const documents = [
    {
      documentId: 'biology',
      pdfPageCount: 6,
      references: { 1: 1, 2: 6, 4: null, 5: 8 },
    },
    {
      documentId: 'chemistry',
      pdfPageCount: 3,
      references: { 1: 3, 2: 2, 3: 1 },
    },
  ];
  const original = structuredClone(documents);
  const shifted = insertSharedBoardPageReferencesAfter(documents, 1);

  assert.deepEqual(shifted, {
    biology: { 1: 1, 3: 6, 5: null },
    chemistry: { 1: 3, 3: 2, 4: 1 },
  });
  assert.deepEqual(documents, original, 'PDF page counts and source references are not mutated');
});

test('whiteboard view settings normalize safe defaults and page selections', () => {
  assert.deepEqual(normalizeWhiteboardDisplaySettings({ orientation: 'landscape', displayMode: 'stretch', scrollAxis: 'horizontal' }), {
    ...DEFAULT_WHITEBOARD_DISPLAY,
    orientation: 'landscape', displayMode: 'stretch', scrollAxis: 'horizontal',
  });
  assert.deepEqual(normalizeWhiteboardDisplaySettings({}), DEFAULT_WHITEBOARD_DISPLAY);
  assert.equal(DEFAULT_WHITEBOARD_DISPLAY.displayMode, 'fit-width');
  assert.equal(normalizeWhiteboardDisplaySettings({ paperSize: 'a3' }).orientation, 'portrait');
  assert.deepEqual(WHITEBOARD_PAPER_SIZE_OPTIONS.map(({ value }) => value), ['original', 'a5', 'a4', 'a3', 'letter', 'custom']);
  assert.deepEqual(WHITEBOARD_TEMPLATE_OPTIONS.map(({ value }) => value), [
    'blank', 'ruled', 'grid', 'split-halves', 'split-halves-horizontal', 'columns-three',
    'thirds', 'thirds-horizontal', 'quadrants', 'split-custom', 'margin',
  ]);
  assert.equal(DEFAULT_WHITEBOARD_DISPLAY.orientation, 'original');
  assert.deepEqual(whiteboardPageSize('original', { width: 720, height: 510 }, 'original'), { width: 720, height: 510 });
  assert.deepEqual(whiteboardPageSize('portrait', { width: 720, height: 510 }, 'a4'), { width: 595, height: 842 });
  assert.deepEqual(whiteboardPageSize('landscape', { width: 720, height: 510 }, 'a4'), { width: 842, height: 595 });
  assert.deepEqual(whiteboardPageSize('portrait', { width: 720, height: 510 }, 'a3'), { width: 842, height: 1191 });
  assert.deepEqual(whiteboardPageSize('landscape', { width: 720, height: 510 }, 'a3'), { width: 1191, height: 842 });
  assert.deepEqual(whiteboardPageSize('portrait', { width: 720, height: 510 }, 'a5'), { width: 420, height: 595 });
  assert.deepEqual(whiteboardPageSize('landscape', { width: 720, height: 510 }, 'letter'), { width: 791, height: 612 });
  assert.deepEqual(whiteboardPageSize('landscape', { width: 720, height: 510 }, 'custom', DEFAULT_WHITEBOARD_CUSTOM_DIMENSIONS), { width: 1440, height: 810 });
  assert.deepEqual(whiteboardPageSize('portrait', { width: 720, height: 510 }, 'original'), { width: 510, height: 720 });
  assert.deepEqual(whiteboardPageSize('landscape', { width: 720, height: 510 }, 'original'), { width: 720, height: 510 });
  assert.deepEqual(normalizeWhiteboardDisplayOverrides({ version: 2, overrides: { ruled: true } }), { template: 'ruled' });
  assert.deepEqual(normalizeWhiteboardFileSettingsOverrides({ version: 2, overrides: { ruled: false } }), { template: 'blank' });
  assert.deepEqual(whiteboardTemplateDividerPositions('split-halves'), [0.5]);
  assert.deepEqual(whiteboardTemplateDividerPositions('columns-three'), [1 / 3, 2 / 3]);
  assert.deepEqual(whiteboardTemplateDividerPositions('thirds'), [2 / 3]);
  assert.deepEqual(whiteboardTemplateDividerPositions('margin'), [0.86]);
  assert.deepEqual(whiteboardTemplateDividerPositions('blank'), []);
  assert.deepEqual(whiteboardTemplateDividers('split-halves-horizontal'), [{ axis: 'horizontal', position: 0.5 }]);
  assert.deepEqual(whiteboardTemplateDividers('quadrants'), [
    { axis: 'vertical', position: 0.5 }, { axis: 'horizontal', position: 0.5 },
  ]);
  assert.deepEqual(whiteboardTemplateDividers('split-custom', 'horizontal', 0.75), [{ axis: 'horizontal', position: 0.75 }]);
  assert.deepEqual(parsePageSelection('1, 3،5', 7), [1, 3, 5]);
  assert.deepEqual(parsePageSelection('2, 8', 7), []);
});

test('custom whiteboard sizes validate, convert units, and preserve named local presets', () => {
  const px = { width: 1920, height: 1080, unit: 'px', dpi: 96 };
  assert.equal(validateWhiteboardCustomDimensions(px), null);
  assert.deepEqual(whiteboardDimensionsToPoints(px), { width: 1440, height: 810 });
  assert.equal(validateWhiteboardCustomDimensions({ ...px, width: 0 }), 'width');
  assert.equal(validateWhiteboardCustomDimensions({ width: 9000, height: 9000, unit: 'in', dpi: 96 }), 'too-large');
  assert.deepEqual(normalizeWhiteboardCustomDimensions({ width: -1 }), DEFAULT_WHITEBOARD_CUSTOM_DIMENSIONS);
  assert.deepEqual(normalizeWhiteboardCustomPresets([
    { id: 'a', name: 'Exam A4', dimensions: px, createdAt: 2 },
    { id: 'a', name: 'duplicate', dimensions: px, createdAt: 3 },
    { id: 'bad', name: 'Invalid', dimensions: { ...px, width: 0 } },
  ]), [{ id: 'a', name: 'Exam A4', dimensions: px, createdAt: 2 }]);
});

test('board default snapshots keep opened boards stable when app defaults change', () => {
  const firstDefaults = {
    ...DEFAULT_WHITEBOARD_DISPLAY,
    paperSize: 'a3',
    orientation: 'landscape',
    background: 'dark',
    lineOpacity: 40,
  };
  const existing = normalizeWhiteboardPageState(null, 1, [], [], firstDefaults);
  const laterDefaults = { ...DEFAULT_WHITEBOARD_DISPLAY, paperSize: 'a5', background: 'light' };
  const reopened = normalizeWhiteboardPageState(existing, 1, [], [], laterDefaults);
  assert.equal(reopened.defaults.paperSize, 'a3');
  assert.equal(reopened.defaults.orientation, 'landscape');
  assert.equal(reopened.defaults.background, 'dark');
  assert.equal(reopened.defaults.lineOpacity, 40);
  assert.equal(normalizeWhiteboardPageState(null, 1, [], [], laterDefaults).defaults.paperSize, 'a5');
});

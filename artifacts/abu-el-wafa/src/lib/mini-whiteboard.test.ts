import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MINI_WHITEBOARD_COLLAPSED_HEIGHT,
  MINI_WHITEBOARD_INITIAL_MIN_HEIGHT,
  MINI_WHITEBOARD_MAX_HEIGHT,
  MINI_WHITEBOARD_MIN_HEIGHT,
  MINI_WHITEBOARD_DRAG_THRESHOLD_PX,
  createMiniWhiteboardExtension,
  miniWhiteboardPageFlow,
  miniWhiteboardResizeScrollTop,
  miniWhiteboardSourceYAtDisplayY,
  miniWhiteboardYAfterInsertion,
  normalizeMiniWhiteboardDocumentState,
  normalizeMiniWhiteboardExtension,
  normalizeMiniWhiteboardTemplateLibrary,
  resizeMiniWhiteboardExtension,
  resolveMiniWhiteboardPlacement,
} from './mini-whiteboard';
import { drawMiniWhiteboardPageRaster, miniWhiteboardRasterPlan } from './mini-whiteboard-raster';
import { capturePageFlowGeometryAnchor, pageFlowGeometryScrollPosition } from './page-flow-anchor';

test('extension records keep normalized page-space anchors and bounded dimensions', () => {
  const extension = normalizeMiniWhiteboardExtension({
    id: 'extension-a', page: 3, anchorY: -50, height: 99999, template: 'dot-grid', backgroundImageFit: 'contain', order: 2,
  });
  assert.ok(extension);
  assert.equal(extension.page, 3);
  assert.equal(extension.anchorY, 0);
  assert.equal(extension.height, MINI_WHITEBOARD_MAX_HEIGHT);
  assert.equal(extension.template, 'dot-grid');
  assert.equal(extension.backgroundImageFit, 'contain');
  assert.equal(normalizeMiniWhiteboardExtension({ id: 'default-fit', page: 1 })?.backgroundImageFit, 'cover');
  assert.equal(normalizeMiniWhiteboardExtension({ id: 'bad', page: 0 }), null);
});

test('insertions split a source page into ordered segments and push later content down', () => {
  const first = createMiniWhiteboardExtension({ id: 'a', page: 1, anchorY: 200, height: 100, order: 0 });
  const second = createMiniWhiteboardExtension({ id: 'b', page: 1, anchorY: 500, height: 160, order: 1 });
  const flow = miniWhiteboardPageFlow(800, [second, first]);
  assert.deepEqual(flow.segments, [
    { sourceTop: 0, sourceBottom: 200, displayTop: 0 },
    { sourceTop: 200, sourceBottom: 500, displayTop: 300 },
    { sourceTop: 500, sourceBottom: 800, displayTop: 760 },
  ]);
  assert.deepEqual(flow.extensions.map(({ id, displayTop, displayHeight }) => ({ id, displayTop, displayHeight })), [
    { id: 'a', displayTop: 200, displayHeight: 100 },
    { id: 'b', displayTop: 600, displayHeight: 160 },
  ]);
  assert.equal(flow.height, 1060);
  assert.equal(miniWhiteboardYAfterInsertion(600, flow), 860);
});

test('spaces at page boundaries and collapsed spaces preserve all source page length', () => {
  const atStart = createMiniWhiteboardExtension({ id: 'start', page: 1, anchorY: 0, height: 120, order: 0 });
  const atEnd = createMiniWhiteboardExtension({ id: 'end', page: 1, anchorY: 100, height: 200, order: 1 });
  const flow = miniWhiteboardPageFlow(100, [atEnd, { ...atStart, collapsed: true }]);
  assert.deepEqual(flow.segments, [{ sourceTop: 0, sourceBottom: 100, displayTop: MINI_WHITEBOARD_COLLAPSED_HEIGHT }]);
  assert.equal(flow.height, MINI_WHITEBOARD_COLLAPSED_HEIGHT + 300);
  assert.equal(MINI_WHITEBOARD_MIN_HEIGHT, 24);
});

test('document state and personal template libraries reject invalid entries and duplicate ids', () => {
  const state = normalizeMiniWhiteboardDocumentState({
    version: 99,
    extensions: [
      { id: 'same', page: 1, anchorY: 40, height: 100 },
      { id: 'same', page: 1, anchorY: 60, height: 120 },
      { id: '', page: 1 },
    ],
  });
  assert.equal(state.version, 1);
  assert.equal(state.extensions.length, 1);
  const templates = normalizeMiniWhiteboardTemplateLibrary([
    { id: 'blank', name: 'مسطرة', template: 'ruled', isDefault: true },
    { id: 'grid', name: 'شبكة', template: 'grid', isDefault: true },
    { id: 'invalid', name: ' ' },
  ]);
  assert.equal(templates.length, 2);
  assert.deepEqual(templates.filter((template) => template.isDefault).map((template) => template.id), ['blank']);
});

test('height changes never reduce a space below its usable minimum', () => {
  const extension = normalizeMiniWhiteboardExtension({ id: 'small', page: 1, anchorY: 10, height: 1 });
  assert.equal(extension?.height, MINI_WHITEBOARD_MIN_HEIGHT);
});

test('dragging below the usable minimum collapses without changing the saved height', () => {
  const extension = createMiniWhiteboardExtension({ id: 'saved-ink', page: 1, anchorY: 10, height: 120, order: 0 });
  const collapsed = resizeMiniWhiteboardExtension(extension, MINI_WHITEBOARD_MIN_HEIGHT - 1);
  assert.equal(collapsed.collapsed, true);
  assert.equal(collapsed.height, 120, 'keep the last expanded height so reopening restores the space');
  const reopened = resizeMiniWhiteboardExtension(collapsed, 48);
  assert.equal(reopened.collapsed, undefined);
  assert.equal(reopened.height, 48, 'dragging from the collapsed handle can reopen below 72');
});

test('new Mini Whiteboards retain a practical starting height', () => {
  const placement = resolveMiniWhiteboardPlacement({
    anchorY: 120, startY: 100, endY: 110, pageHeight: 500, zoom: 1,
  });
  assert.equal(placement?.height, MINI_WHITEBOARD_INITIAL_MIN_HEIGHT);
});

test('resizing keeps the space top fixed and moves only content below it', () => {
  const extension = createMiniWhiteboardExtension({ id: 'fixed-top', page: 1, anchorY: 200, height: 120, order: 0 });
  const before = miniWhiteboardPageFlow(800, [extension]);
  const after = miniWhiteboardPageFlow(800, [{ ...extension, height: 320 }]);

  assert.equal(before.extensions[0]?.displayTop, after.extensions[0]?.displayTop);
  assert.equal(before.segments[0]?.displayTop, after.segments[0]?.displayTop);
  assert.equal(after.segments[1]?.displayTop, (before.segments[1]?.displayTop ?? 0) + 200);
  assert.equal(after.height, before.height + 200);
});

test('Mini Whiteboard resize compensates browser scroll shifts to keep its upper edge fixed', () => {
  const startScrollTop = 420;
  const startBoardTop = 180;
  const browserShiftedBoardTop = 212;
  const adjustedScrollTop = miniWhiteboardResizeScrollTop(startScrollTop, startBoardTop, browserShiftedBoardTop);

  assert.equal(adjustedScrollTop, 452);
  assert.equal(browserShiftedBoardTop - (adjustedScrollTop - startScrollTop), startBoardTop);
  assert.equal(miniWhiteboardResizeScrollTop(startScrollTop, null, browserShiftedBoardTop), startScrollTop);
});

test('adding a Mini Whiteboard preserves the current pixel position instead of jumping by page fraction', () => {
  const before = { horizontal: false, tops: [0], lefts: [0], ws: [600], hs: [800] };
  const extension = createMiniWhiteboardExtension({ id: 'anchor', page: 1, anchorY: 200, height: 200, order: 0 });
  const flow = miniWhiteboardPageFlow(800, [extension]);
  const after = { ...before, hs: [flow.height] };
  const anchor = capturePageFlowGeometryAnchor(before, 250, 0);

  assert.equal(pageFlowGeometryScrollPosition(after, anchor), 250);
  assert.equal(flow.segments[0]?.displayTop, 0, 'content above the insertion keeps its display position');
  assert.equal(flow.segments[1]?.displayTop, 400, 'content below the insertion moves down by the board height');
});

test('pointer positions inside an extension map back to its insertion anchor', () => {
  const extension = createMiniWhiteboardExtension({ id: 'space', page: 1, anchorY: 200, height: 120, order: 0 });
  const flow = miniWhiteboardPageFlow(800, [extension]);
  assert.equal(miniWhiteboardSourceYAtDisplayY(100, flow), 100);
  assert.equal(miniWhiteboardSourceYAtDisplayY(250, flow), 200);
  assert.equal(miniWhiteboardSourceYAtDisplayY(450, flow), 330);
});

test('a tap does not create a Mini Whiteboard', () => {
  assert.equal(resolveMiniWhiteboardPlacement({
    anchorY: 360, startY: 360, endY: 362, pageHeight: 800, zoom: 1,
  }), null);
  assert.equal(resolveMiniWhiteboardPlacement({
    anchorY: 360, startY: 360, endY: 360 + MINI_WHITEBOARD_DRAG_THRESHOLD_PX / 2, pageHeight: 800, zoom: 2,
  }), null);
});

test('dragging creates a custom-height Mini Whiteboard and clamps its anchor', () => {
  assert.deepEqual(resolveMiniWhiteboardPlacement({
    anchorY: 900, startY: 300, endY: 520, pageHeight: 800, zoom: 2,
  }), { anchorRatio: 1, height: 220 });
  assert.deepEqual(resolveMiniWhiteboardPlacement({
    anchorY: 200, startY: 300, endY: 80, pageHeight: 800, zoom: 1,
  }), { anchorRatio: 0.25, height: 220 });
});

test('raster slices preserve every source pixel and add only the requested vertical gaps', () => {
  const first = createMiniWhiteboardExtension({ id: 'first', page: 1, anchorY: 200, height: 100, order: 0 });
  const last = createMiniWhiteboardExtension({ id: 'last', page: 1, anchorY: 700, height: 200, order: 1 });
  const flow = miniWhiteboardPageFlow(800, [first, last]);
  const plan = miniWhiteboardRasterPlan(flow, 1600, 800);
  assert.equal(plan.outputHeight, 2200);
  assert.deepEqual(plan.slices, [
    { sourceTop: 0, sourceHeight: 400, displayTop: 0, pixelHeight: 400 },
    { sourceTop: 400, sourceHeight: 1000, displayTop: 600, pixelHeight: 1000 },
    { sourceTop: 1400, sourceHeight: 200, displayTop: 2000, pixelHeight: 200 },
  ]);
  assert.equal(plan.slices.reduce((sum, slice) => sum + slice.sourceHeight, 0), 1600);
});

test('Mini Whiteboard page slices draw into the final canvas without a temporary full-page copy', () => {
  const extension = createMiniWhiteboardExtension({ id: 'first', page: 1, anchorY: 200, height: 100, order: 0 });
  const flow = miniWhiteboardPageFlow(800, [extension]);
  const drawCalls: unknown[][] = [];
  let clearCalls = 0;
  const source = { width: 1600, height: 1600 } as HTMLCanvasElement;
  const target = {
    width: 0,
    height: 0,
    getContext: () => ({
      clearRect: () => { clearCalls += 1; },
      drawImage: (...args: unknown[]) => { drawCalls.push(args); },
    }),
  } as unknown as HTMLCanvasElement;

  drawMiniWhiteboardPageRaster(source, target, flow, 800);

  assert.equal(target.width, 1600);
  assert.equal(target.height, 1800);
  assert.equal(drawCalls.length, 2);

  drawMiniWhiteboardPageRaster(source, target, flow, 800);
  assert.equal(clearCalls, 1);
  assert.equal(drawCalls.length, 4);
});

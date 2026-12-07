import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MINI_WHITEBOARD_MAX_HEIGHT,
  MINI_WHITEBOARD_MIN_HEIGHT,
  createMiniWhiteboardExtension,
  miniWhiteboardPageFlow,
  miniWhiteboardYAfterInsertion,
  normalizeMiniWhiteboardDocumentState,
  normalizeMiniWhiteboardExtension,
  normalizeMiniWhiteboardTemplateLibrary,
} from './mini-whiteboard';

test('extension records keep normalized page-space anchors and bounded dimensions', () => {
  const extension = normalizeMiniWhiteboardExtension({
    id: 'extension-a', page: 3, anchorY: -50, height: 99999, template: 'dot-grid', order: 2,
  });
  assert.ok(extension);
  assert.equal(extension.page, 3);
  assert.equal(extension.anchorY, 0);
  assert.equal(extension.height, MINI_WHITEBOARD_MAX_HEIGHT);
  assert.equal(extension.template, 'dot-grid');
  assert.equal(normalizeMiniWhiteboardExtension({ id: 'bad', page: 0 }), null);
});

test('insertions split a source page into ordered segments and push later content down', () => {
  const first = createMiniWhiteboardExtension({ id: 'a', page: 1, anchorY: 200, height: 100, order: 0 });
  const second = createMiniWhiteboardExtension({ id: 'b', page: 1, anchorY: 500, height: 160, order: 1 });
  const flow = miniWhiteboardPageFlow(800, [second, first]);
  assert.deepEqual(flow.segments, [
    { sourceTop: 0, sourceBottom: 200, displayTop: 0 },
    { sourceTop: 200, sourceBottom: 500, displayTop: 300 },
    { sourceTop: 500, sourceBottom: 800, displayTop: 660 },
  ]);
  assert.deepEqual(flow.extensions.map(({ id, displayTop, displayHeight }) => ({ id, displayTop, displayHeight })), [
    { id: 'a', displayTop: 200, displayHeight: 100 },
    { id: 'b', displayTop: 500, displayHeight: 160 },
  ]);
  assert.equal(flow.height, 960);
  assert.equal(miniWhiteboardYAfterInsertion(600, flow), 860);
});

test('spaces at page boundaries and collapsed spaces preserve all source page length', () => {
  const atStart = createMiniWhiteboardExtension({ id: 'start', page: 1, anchorY: 0, height: 120, order: 0 });
  const atEnd = createMiniWhiteboardExtension({ id: 'end', page: 1, anchorY: 100, height: 200, order: 1 });
  const flow = miniWhiteboardPageFlow(100, [atEnd, { ...atStart, collapsed: true }]);
  assert.deepEqual(flow.segments, [{ sourceTop: 0, sourceBottom: 100, displayTop: MINI_WHITEBOARD_MIN_HEIGHT + 200 }]);
  assert.equal(flow.height, MINI_WHITEBOARD_MIN_HEIGHT + 300);
  assert.equal(MINI_WHITEBOARD_MIN_HEIGHT, 72);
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

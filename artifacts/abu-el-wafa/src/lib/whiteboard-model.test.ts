import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addWhiteboardPage,
  createWhiteboardPage,
  createWhiteboardProject,
  deleteWhiteboardPage,
  duplicateWhiteboardPage,
  reorderWhiteboardPage,
  resolveWhiteboardOrientation,
  resolveWhiteboardViewMode,
  whiteboardAnnotationKey,
  WHITEBOARD_TEMPLATES,
} from './whiteboard-model';

test('whiteboard pages keep independent layout, source link, and page order', () => {
  const first = createWhiteboardPage('board-a', WHITEBOARD_TEMPLATES.find((item) => item.id === 'line')!, 'page-a', { docId: 'pdf-a', page: 7 });
  let project = createWhiteboardProject('board-a', 'Lesson', first, 'pdf-a', 10);
  project = { ...project, scrollTop: 510, scrollLeft: 24 };
  const second = createWhiteboardPage('board-a', WHITEBOARD_TEMPLATES.find((item) => item.id === 'cornell')!, 'page-b', { docId: 'pdf-a', page: 8 });

  project = addWhiteboardPage(project, second);
  assert.deepEqual(project.pageIds, ['page-a', 'page-b']);
  assert.equal(project.activePageId, 'page-b');
  assert.equal(project.scrollTop, 0);
  assert.equal(project.scrollLeft, 0);
  assert.equal(first.sourcePage, 7);
  assert.equal(second.layout, 'cornell');
  assert.notEqual(whiteboardAnnotationKey(project.id, first.id), whiteboardAnnotationKey(project.id, second.id));

  project = reorderWhiteboardPage(project, 1, 0);
  assert.deepEqual(project.pageIds, ['page-b', 'page-a']);
  project = deleteWhiteboardPage(project, 'page-b');
  assert.deepEqual(project.pageIds, ['page-a']);
  assert.equal(project.activePageId, 'page-a');
  assert.equal(deleteWhiteboardPage(project, 'page-a').pageIds.length, 1, 'the final page cannot be removed');
});

test('duplicating a whiteboard page makes independent image IDs and preserves its template', () => {
  const source = createWhiteboardPage('board-a', WHITEBOARD_TEMPLATES[0], 'source-page');
  source.images = [{ id: 'image-a', assetId: 'asset-a', x: 10, y: 20, width: 100, height: 80 }];
  const duplicate = duplicateWhiteboardPage(createWhiteboardProject('board-a', 'Lesson', source), source, 'copy-page');
  assert.equal(duplicate.id, 'copy-page');
  assert.equal(duplicate.layout, source.layout);
  assert.equal(duplicate.paperColor, source.paperColor);
  assert.equal(duplicate.images[0].assetId, 'asset-a');
  assert.notEqual(duplicate.images[0].id, source.images[0].id);
});

test('page orientation and view mode remain per-page settings across local serialization', () => {
  const portrait = createWhiteboardPage('board-a', WHITEBOARD_TEMPLATES[0], 'portrait-page');
  const landscape = {
    ...createWhiteboardPage('board-a', WHITEBOARD_TEMPLATES[0], 'landscape-page'),
    orientation: 'landscape' as const,
    viewMode: 'stretch' as const,
    images: [{ id: 'image-1', assetId: 'asset-1', x: 32, y: 48, width: 180, height: 120 }],
  };
  const reopened = JSON.parse(JSON.stringify([portrait, landscape])) as typeof portrait[];

  assert.equal(resolveWhiteboardOrientation(reopened[0]!), 'portrait');
  assert.equal(resolveWhiteboardViewMode(reopened[0]!), 'fill');
  assert.equal(resolveWhiteboardOrientation(reopened[1]!), 'landscape');
  assert.equal(resolveWhiteboardViewMode(reopened[1]!), 'stretch');
  assert.deepEqual(reopened[1]!.images, landscape.images);
  assert.equal(portrait.orientation, 'portrait', 'changing the second page did not change the first');
  assert.equal(portrait.viewMode, 'fill');
});

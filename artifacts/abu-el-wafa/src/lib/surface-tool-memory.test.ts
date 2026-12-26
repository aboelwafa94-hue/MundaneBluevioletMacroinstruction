import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TOOL_SURFACE_BOARD_PREFIX, firstStoredToolState, toolSurfaceId, toolSurfaceStorageKey,
} from './surface-tool-memory.ts';

test('the board and the document are different surfaces even when they share a document id', () => {
  const page = toolSurfaceId('page', 'doc-1', 'doc-1');
  const board = toolSurfaceId('board', 'doc-1', 'doc-1');
  assert.equal(page, 'doc-1');
  assert.equal(board, `${TOOL_SURFACE_BOARD_PREFIX}doc-1`);
  assert.notEqual(page, board);
});

test('each document gets its own surface, and a shared whiteboard uses its own scope', () => {
  assert.equal(toolSurfaceId('page', 'doc-a'), 'doc-a');
  assert.equal(toolSurfaceId('page', 'doc-b'), 'doc-b');
  assert.notEqual(toolSurfaceId('page', 'doc-a'), toolSurfaceId('page', 'doc-b'));
  assert.equal(toolSurfaceId('board', 'doc-a', 'board-shared'), `${TOOL_SURFACE_BOARD_PREFIX}board-shared`);
  assert.equal(toolSurfaceId('board', 'doc-a', 'board-shared'), toolSurfaceId('board', 'doc-b', 'board-shared'));
  // A board with no scope of its own still gets a surface rather than falling back to the app key.
  assert.equal(toolSurfaceId('board', 'doc-a', ''), `${TOOL_SURFACE_BOARD_PREFIX}doc-a`);
});

test('duplicate floating views of one PDF have independent tool settings', () => {
  const firstWindow = toolSurfaceId('page', 'doc-a', null, 'floating:window-1');
  const secondWindow = toolSurfaceId('page', 'doc-a', null, 'floating:window-2');
  assert.notEqual(firstWindow, secondWindow);
  assert.notEqual(firstWindow, toolSurfaceId('page', 'doc-a'));
  assert.notEqual(
    toolSurfaceId('board', 'doc-a', 'shared-board', 'floating:window-1'),
    toolSurfaceId('board', 'doc-a', 'shared-board', 'floating:window-2'),
  );
});

test('surface keys are separate storage entries under the tool prefs base key', () => {
  const base = 'aew:tools';
  assert.equal(toolSurfaceStorageKey(base, 'doc-a'), 'aew:tools:doc-a');
  assert.equal(toolSurfaceStorageKey(base, `${TOOL_SURFACE_BOARD_PREFIX}doc-a`), 'aew:tools:board-doc-a');
  assert.notEqual(toolSurfaceStorageKey(base, 'doc-a'), toolSurfaceStorageKey(base, `${TOOL_SURFACE_BOARD_PREFIX}doc-a`));
  assert.equal(toolSurfaceStorageKey(base, ''), base);
});

test('switching between split documents restores each file tool and color', () => {
  const storage = new Map<string, { tool: string; color: string }>();
  const keyForDocument = (docId: string) =>
    toolSurfaceStorageKey('aew:tools', toolSurfaceId('page', docId));

  storage.set(keyForDocument('doc-top'), { tool: 'highlight', color: '#18a999' });
  storage.set(keyForDocument('doc-bottom'), { tool: 'pen', color: '#d64045' });

  const activateDocument = (docId: string) => storage.get(keyForDocument(docId));
  assert.deepEqual(activateDocument('doc-top'), { tool: 'highlight', color: '#18a999' });
  assert.deepEqual(activateDocument('doc-bottom'), { tool: 'pen', color: '#d64045' });
  assert.deepEqual(activateDocument('doc-top'), { tool: 'highlight', color: '#18a999' });
});

test('reading prefers the surface, then the older document key, then the app-wide key', () => {
  const surface = { tool: 'pen', ink: '#000000' };
  const document = { tool: 'pen', ink: '#ff0000' };
  const global = { tool: 'pen', ink: '#ffffff' };
  assert.deepEqual(firstStoredToolState(surface, document, global), surface);
  assert.deepEqual(firstStoredToolState(null, document, global), document);
  assert.deepEqual(firstStoredToolState(undefined, null, global), global);
  assert.equal(firstStoredToolState(null, undefined), null);
  // An empty object is still stored state: it must not be skipped for the next candidate.
  assert.deepEqual(firstStoredToolState({}, document), {});
});

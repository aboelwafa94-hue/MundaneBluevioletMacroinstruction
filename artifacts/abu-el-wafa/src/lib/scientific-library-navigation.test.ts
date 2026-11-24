import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { normalizeSmartDock, DEFAULT_SMART_DOCK } from './smart-dock-settings';
import {
  scientificDiagramInsertHref, scientificDiagramInsertRequest, scientificLibraryActiveWorkspace, scientificLibraryHref,
  scientificLibraryReturnPath, scientificLibraryTarget,
} from './scientific-library-navigation';

test('scientific library shortcut safely returns to the open document route', () => {
  const documentLocation = '/document/doc-123?pane=primary';
  const libraryLocation = scientificLibraryHref(documentLocation);

  assert.equal(libraryLocation, '/scientific-library?from=%2Fdocument%2Fdoc-123%3Fpane%3Dprimary');
  assert.equal(scientificLibraryReturnPath(libraryLocation), documentLocation);
});

test('scientific library return path rejects non-document and unsafe destinations', () => {
  assert.equal(scientificLibraryReturnPath('/scientific-library?from=%2F'), '/');
  assert.equal(scientificLibraryReturnPath('/scientific-library?from=https%3A%2F%2Fevil.example'), '/');
  assert.equal(scientificLibraryReturnPath('/scientific-library?from=%2F%2Fevil.example'), '/');
  assert.equal(scientificLibraryReturnPath('/scientific-library'), '/');
});

test('scientific diagram insertion returns to the same document and preserves its other query state', () => {
  const href = scientificDiagramInsertHref('/document/doc-123?pane=secondary#board', 'custom-diagram-1');
  assert.equal(href, '/document/doc-123?pane=secondary&addScientificDiagram=custom-diagram-1#board');
  assert.deepEqual(scientificDiagramInsertRequest(href), {
    documentId: 'doc-123',
    targetDocumentId: 'doc-123',
    targetPane: 'primary',
    diagramId: 'custom-diagram-1',
  });
  assert.equal(scientificDiagramInsertRequest('/scientific-library?addScientificDiagram=x'), null);
  assert.equal(scientificDiagramInsertRequest('/document/doc-123?addScientificDiagram='), null);
  assert.throws(() => scientificDiagramInsertHref('/settings', 'diagram'), /مستند/);
});

test('scientific library returns an insert to the active document pane without duplicating it in duplicate panes', () => {
  const libraryLocation = scientificLibraryHref('/document/primary?pane=primary', {
    pane: 'secondary',
    documentId: 'secondary',
  });
  const target = scientificLibraryTarget(libraryLocation);
  assert.deepEqual(target, { pane: 'secondary', documentId: 'secondary' });
  const returnWithInsert = scientificDiagramInsertHref(
    scientificLibraryReturnPath(libraryLocation),
    'diagram-1',
    target,
  );
  assert.deepEqual(scientificDiagramInsertRequest(returnWithInsert), {
    documentId: 'primary',
    targetDocumentId: 'secondary',
    targetPane: 'secondary',
    diagramId: 'diagram-1',
  });
});

test('scientific library falls back to the currently active document pane, not a new blank board', () => {
  assert.deepEqual(scientificLibraryActiveWorkspace({
    openIds: ['primary-doc', 'active-doc'],
    primaryId: 'primary-doc',
    secondaryId: 'active-doc',
    activePane: 'secondary',
  }), {
    location: '/document/primary-doc',
    target: { pane: 'secondary', documentId: 'active-doc' },
  });
  assert.deepEqual(scientificLibraryActiveWorkspace({
    openIds: ['only-doc'],
    primaryId: 'only-doc',
    secondaryId: null,
    activePane: 'secondary',
  }), {
    location: '/document/only-doc',
    target: { pane: 'primary', documentId: 'only-doc' },
  });
  assert.equal(scientificLibraryActiveWorkspace({ openIds: [], primaryId: 'stale', secondaryId: null }), null);
  assert.equal(scientificLibraryActiveWorkspace({ openIds: ['different'], primaryId: 'stale', activePane: 'primary' }), null);
});

test('scientific diagram insertion keeps the current layer and refuses to create a blank document', async () => {
  const [library, workspace] = await Promise.all([
    readFile(new URL('../pages/scientific-library.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../pages/workspace.tsx', import.meta.url), 'utf8'),
  ]);
  const addStart = library.indexOf('const addDiagramToBoard = async');
  const addEnd = library.indexOf('const downloadLibraryBackup', addStart);
  const addFlow = library.slice(addStart, addEnd);
  assert.match(addFlow, /scientificLibraryActiveWorkspace/);
  assert.match(addFlow, /افتح السبورة أو الملف الذي تريد الإضافة إليه أولًا/);
  assert.doesNotMatch(addFlow, /await createDoc/);

  const insertStart = workspace.indexOf('const request = scientificInsertRequest;');
  const insertEnd = workspace.indexOf('const importPdfPagesToWhiteboard', insertStart);
  const insertFlow = workspace.slice(insertStart, insertEnd);
  assert.match(insertFlow, /const key = annotationKeyFor\(layer, targetPage\)/);
  assert.doesNotMatch(insertFlow, /switchLayer\('board'\)/);
  assert.match(workspace, /const browserWorkspaceLocation = `\$\{window\.location\.pathname\}\$\{window\.location\.search\}/);
  assert.match(library, /const libraryLocation = `\$\{window\.location\.pathname\}\$\{window\.location\.search\}/);
});

test('Smart Dock keeps the scientific library optional and removes duplicate tools', () => {
  assert.equal(DEFAULT_SMART_DOCK.items.includes('scientificLibrary'), false);
  const normalized = normalizeSmartDock({
    items: ['scientificLibrary', 'pen', 'scientificLibrary', 'separator', 'separator'],
  });
  assert.deepEqual(normalized.items, ['scientificLibrary', 'pen', 'pencil', 'separator', 'separator']);
});

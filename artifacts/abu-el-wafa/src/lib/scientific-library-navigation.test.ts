import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeSmartDock, DEFAULT_SMART_DOCK } from './smart-dock-settings';
import { scientificLibraryHref, scientificLibraryReturnPath } from './scientific-library-navigation';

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

test('Smart Dock keeps the scientific library optional and removes duplicate tools', () => {
  assert.equal(DEFAULT_SMART_DOCK.items.includes('scientificLibrary'), false);
  const normalized = normalizeSmartDock({
    items: ['scientificLibrary', 'pen', 'scientificLibrary', 'separator', 'separator'],
  });
  assert.deepEqual(normalized.items, ['scientificLibrary', 'pen', 'separator', 'separator']);
});

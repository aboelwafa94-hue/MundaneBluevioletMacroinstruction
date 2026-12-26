import test from 'node:test';
import assert from 'node:assert/strict';
import {
  captureWorkspaceSnapshot,
  deferWorkspaceSession,
  deleteManualWorkspaceSnapshot,
  listManualWorkspaceSnapshots,
  normalizeWorkspaceSnapshot,
  readDeferredWorkspaceSession,
  readWorkspaceSessionEnvelope,
  renameManualWorkspaceSnapshot,
  remapWorkspaceSnapshot,
  restoreWorkspaceSnapshot,
  saveLatestWorkspaceSession,
  saveManualWorkspaceSnapshot,
  updateManualWorkspaceSnapshot,
  WORKSPACE_LAYOUT_STORAGE_KEY,
  WORKSPACE_SESSION_STORAGE_KEY,
  WORKSPACE_SNAPSHOTS_STORAGE_KEY,
  workspaceViewStorageKey,
  type SnapshotStorage,
  type WorkspaceSnapshot,
} from './workspace-snapshots';

class MemoryStorage implements SnapshotStorage {
  values = new Map<string, string>();
  failSetOnceFor: string | null = null;

  getItem(key: string) {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string) {
    if (this.failSetOnceFor === key) {
      this.failSetOnceFor = null;
      throw new Error('quota');
    }
    this.values.set(key, value);
  }

  removeItem(key: string) {
    this.values.delete(key);
  }
}

function putJson(storage: MemoryStorage, key: string, value: unknown) {
  storage.setItem(key, JSON.stringify(value));
}

function layout(overrides: Record<string, unknown> = {}) {
  return {
    openIds: ['doc-a', 'doc-b'],
    primaryId: 'doc-a',
    secondaryId: 'doc-b',
    activePane: 'secondary',
    mode: 'split',
    orientation: 'horizontal',
    ratio: 0.63,
    syncScroll: false,
    syncZoom: true,
    maximizedPane: null,
    floating: { x: 100, y: 70, width: 500, height: 420, opacity: 90, pinned: false, hidden: false },
    ...overrides,
  };
}

function snapshot(): WorkspaceSnapshot {
  return {
    id: 'manual-1',
    name: 'مقارنة',
    createdAt: 10,
    updatedAt: 20,
    layout: layout() as WorkspaceSnapshot['layout'],
    documents: [
      { id: 'doc-a', title: 'الأول', kind: 'pdf' },
      { id: 'doc-b', title: 'الثاني', kind: 'pptx' },
    ],
    views: [
      { documentId: 'doc-a', pane: 'primary', state: { page: 10, zoom: 1.5, anchorPage: 10, anchorOffset: 0.4, scrollTop: 500 } },
      { documentId: 'doc-b', pane: 'secondary', state: { page: 20, zoom: 1.2, anchorPage: 20, anchorOffset: 0.1, scrollTop: 200 } },
    ],
  };
}

test('capture keeps independent page anchors for duplicate PDF panes', () => {
  const storage = new MemoryStorage();
  putJson(storage, WORKSPACE_LAYOUT_STORAGE_KEY, layout({
    openIds: ['doc-a'],
    primaryId: 'doc-a',
    secondaryId: 'doc-a',
    mode: 'split',
  }));
  putJson(storage, workspaceViewStorageKey('doc-a', 'primary'), { layer: 'page', page: 10, zoom: 1.4, anchorPage: 10, anchorOffset: 0.2 });
  putJson(storage, workspaceViewStorageKey('doc-a', 'secondary'), { layer: 'page', page: 20, zoom: 1.7, anchorPage: 20, anchorOffset: 0.8 });

  const captured = captureWorkspaceSnapshot([{ id: 'doc-a', title: 'كتاب', kind: 'pdf' }], 'مقارنة', 'saved-1', 50, storage);
  assert.ok(captured);
  assert.deepEqual(captured.documents, [{ id: 'doc-a', title: 'كتاب', kind: 'pdf' }]);
  assert.equal(captured.views.find((view) => view.pane === 'primary')?.state.page, 10);
  assert.equal(captured.views.find((view) => view.pane === 'secondary')?.state.page, 20);
  assert.equal(captured.layout.ratio, 0.63);
});

test('floating PDF windows keep duplicate reading positions in workspace snapshots', () => {
  const storage = new MemoryStorage();
  const floatingWindows = [
    { id: 'view-a', docId: 'doc-a', x: 40, y: 50, width: 420, height: 480, opacity: 96, pinned: false, hidden: false, zIndex: 1 },
    { id: 'view-b', docId: 'doc-a', x: 90, y: 80, width: 460, height: 500, opacity: 84, pinned: true, hidden: true, zIndex: 2 },
  ];
  putJson(storage, WORKSPACE_LAYOUT_STORAGE_KEY, layout({
    openIds: ['doc-a'],
    primaryId: 'doc-a',
    secondaryId: 'doc-a',
    mode: 'floating',
    floatingWindows,
    activeFloatingWindowId: 'view-b',
  }));
  putJson(storage, workspaceViewStorageKey('doc-a', 'floating:view-a'), { page: 4, zoom: 1.3 });
  putJson(storage, workspaceViewStorageKey('doc-a', 'floating:view-b'), { page: 18, zoom: 1.6 });

  const captured = captureWorkspaceSnapshot([{ id: 'doc-a', title: 'كتاب', kind: 'pdf' }], 'نوافذ', 'saved-floating', 60, storage);
  assert.ok(captured);
  assert.equal(captured.layout.floatingWindows?.length, 2);
  assert.equal(captured.layout.activeFloatingWindowId, 'view-b');
  assert.equal(captured.views.find((view) => view.pane === 'floating:view-a')?.state.page, 4);
  assert.equal(captured.views.find((view) => view.pane === 'floating:view-b')?.state.page, 18);

  const restored = remapWorkspaceSnapshot(captured, { availableDocumentIds: new Set(['doc-a']) });
  assert.equal(restored.layout.floatingWindows?.length, 2);
  assert.equal(restored.views.filter((view) => view.pane.startsWith('floating:')).length, 2);
  const restoredStorage = new MemoryStorage();
  restoreWorkspaceSnapshot(captured, { availableDocumentIds: new Set(['doc-a']), storage: restoredStorage });
  assert.equal(JSON.parse(restoredStorage.getItem(workspaceViewStorageKey('doc-a', 'floating:view-a')) ?? 'null').page, 4);
  assert.equal(JSON.parse(restoredStorage.getItem(workspaceViewStorageKey('doc-a', 'floating:view-b')) ?? 'null').page, 18);
});

test('workspace snapshots accept the expanded split range and clamp invalid extremes', () => {
  const wide = normalizeWorkspaceSnapshot({
    ...snapshot(),
    layout: layout({ ratio: 0.04 }),
  });
  const narrow = normalizeWorkspaceSnapshot({
    ...snapshot(),
    layout: layout({ ratio: 0.97 }),
  });
  assert.equal(wide?.layout.ratio, 0.08);
  assert.equal(narrow?.layout.ratio, 0.92);
});

test('manual save, rename, update, and delete only change workspace metadata', () => {
  const storage = new MemoryStorage();
  const saved = snapshot();
  putJson(storage, WORKSPACE_LAYOUT_STORAGE_KEY, saved.layout);
  putJson(storage, workspaceViewStorageKey('doc-a'), { page: 3 });
  putJson(storage, WORKSPACE_SESSION_STORAGE_KEY, { version: 1, latest: saved, deferred: null });

  saveManualWorkspaceSnapshot(saved, storage);
  renameManualWorkspaceSnapshot(saved.id, 'مراجعة', storage);
  const renamed = listManualWorkspaceSnapshots(storage)[0];
  assert.equal(renamed.name, 'مراجعة');
  updateManualWorkspaceSnapshot(saved.id, { ...saved, name: 'محدّثة', updatedAt: 100 }, storage);
  assert.equal(listManualWorkspaceSnapshots(storage)[0].name, 'محدّثة');
  deleteManualWorkspaceSnapshot(saved.id, storage);
  assert.deepEqual(listManualWorkspaceSnapshots(storage), []);
  assert.equal(storage.getItem(workspaceViewStorageKey('doc-a')), JSON.stringify({ page: 3 }));
  assert.equal(readWorkspaceSessionEnvelope(storage).latest?.id, saved.id);
});

test('deferred session remains available only during its current app session', () => {
  const storage = new MemoryStorage();
  const saved = snapshot();
  deferWorkspaceSession(saved, 'session-current', storage);
  assert.equal(readWorkspaceSessionEnvelope(storage).latest, null);
  assert.equal(readDeferredWorkspaceSession('session-current', storage)?.id, saved.id);
  assert.equal(readDeferredWorkspaceSession('session-next', storage), null);

  const newer = { ...saved, id: 'session-new', name: 'الجلسة الجديدة', updatedAt: 200 };
  saveLatestWorkspaceSession(newer, 'session-next', storage);
  assert.equal(readWorkspaceSessionEnvelope(storage).latest?.id, newer.id);
  assert.equal(readWorkspaceSessionEnvelope(storage).deferred, null);
});

test('restore can open available files or map a missing file without mutating the source snapshot', () => {
  const storage = new MemoryStorage();
  const saved = snapshot();
  putJson(storage, workspaceViewStorageKey('doc-a', 'primary'), { page: 99 });

  const availableOnly = restoreWorkspaceSnapshot(saved, {
    availableDocumentIds: new Set(['doc-b']),
    documents: [{ id: 'doc-b', title: 'الثاني', kind: 'pptx' }],
    storage,
  });
  assert.equal(availableOnly.primaryId, 'doc-b');
  assert.equal(availableOnly.layout.mode, 'single');
  assert.equal(storage.getItem(workspaceViewStorageKey('doc-b')), JSON.stringify(saved.views[1].state));
  assert.equal(saved.layout.primaryId, 'doc-a');

  const replacedStorage = new MemoryStorage();
  const replaced = restoreWorkspaceSnapshot(saved, {
    availableDocumentIds: new Set(['doc-b', 'replacement']),
    replacements: { 'doc-a': 'replacement' },
    documents: [
      { id: 'doc-b', title: 'الثاني', kind: 'pptx' },
      { id: 'replacement', title: 'نسخة محلية', kind: 'pdf' },
    ],
    storage: replacedStorage,
  });
  assert.equal(replaced.layout.primaryId, 'replacement');
  assert.equal(replaced.layout.secondaryId, 'doc-b');
  assert.equal(replaced.snapshot.documents.find((doc) => doc.id === 'replacement')?.title, 'نسخة محلية');
  assert.equal(saved.documents[0].id, 'doc-a');
});

test('restore rolls back view keys if committing the layout fails', () => {
  const storage = new MemoryStorage();
  const saved = snapshot();
  const key = workspaceViewStorageKey('doc-a', 'primary');
  const before = JSON.stringify({ page: 77 });
  storage.setItem(key, before);
  storage.failSetOnceFor = WORKSPACE_LAYOUT_STORAGE_KEY;

  assert.throws(() => restoreWorkspaceSnapshot(saved, { storage }), /تعذرت استعادة/);
  assert.equal(storage.getItem(key), before);
});

test('empty current layout is not captured and storage errors are explicit', () => {
  const storage = new MemoryStorage();
  putJson(storage, WORKSPACE_LAYOUT_STORAGE_KEY, layout({ openIds: [], primaryId: '' }));
  assert.equal(captureWorkspaceSnapshot([], 'فارغة', 'empty', 1, storage), null);

  storage.setItem(WORKSPACE_SNAPSHOTS_STORAGE_KEY, '{broken');
  assert.throws(() => listManualWorkspaceSnapshots(storage), /غير صالحة/);
});

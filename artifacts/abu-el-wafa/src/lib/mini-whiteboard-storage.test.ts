import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import test from 'node:test';
import type { AnnObj } from './annotations';
import { createDoc, getBlob } from './db';
import { createMiniWhiteboardExtension } from './mini-whiteboard';
import {
  loadMiniWhiteboardDocument,
  readMiniWhiteboardGlobalPreset,
  miniWhiteboardInkStorageKey,
  readMiniWhiteboardTemplateLibrary,
  saveMiniWhiteboardDocumentState,
  saveMiniWhiteboardInk,
  writeMiniWhiteboardGlobalPreset,
  writeMiniWhiteboardTemplateLibrary,
} from './mini-whiteboard-storage';

const docMeta = (id: string) => ({
  id,
  kind: 'pdf' as const,
  title: 'درس',
  createdAt: 100,
  updatedAt: 200,
  openedAt: 150,
  favorite: false,
  folderId: null,
  pageCount: 12,
  size: 4,
  thumbnail: null,
  lastPage: 3,
});

class MemoryStorage {
  private values = new Map<string, string>();
  get length() { return this.values.size; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(String(key), String(value)); }
  removeItem(key: string) { this.values.delete(key); }
}

test('mini whiteboard positions and ink persist locally under the owning document', async () => {
  const docId = `mini-whiteboard-${Date.now()}`;
  await createDoc(docMeta(docId), new Blob(['unchanged-pdf'], { type: 'application/pdf' }));
  const extension = createMiniWhiteboardExtension({
    id: `${docId}-space`,
    page: 2,
    anchorY: 420,
    anchorRatio: 0.5,
    height: 180,
    order: 0,
    preset: { template: 'ruled', watermarkText: 'دكتور ابوالوفا' },
  });
  const ink = [{ id: 'local-stroke', type: 'pen' } as unknown as AnnObj];
  await saveMiniWhiteboardDocumentState(docId, { version: 1, extensions: [extension] });
  await saveMiniWhiteboardInk(docId, extension.id, ink);

  const loaded = await loadMiniWhiteboardDocument(docId);
  assert.deepEqual(loaded.state.extensions, [extension]);
  assert.deepEqual(loaded.inkByExtension[extension.id], ink);
  assert.equal(miniWhiteboardInkStorageKey(docId, extension.id).startsWith(`${docId}::mini-whiteboard::ink::`), true);
  assert.equal(await (await getBlob(docId))?.text(), 'unchanged-pdf', 'mini whiteboard state and ink never replace the source PDF');
});

test('saved mini whiteboard templates stay in local storage and normalize safely', () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: new MemoryStorage() });
  try {
    writeMiniWhiteboardTemplateLibrary([{
      id: 'teacher-template',
      name: 'ورقة الدكتور',
      template: 'dot-grid',
      backgroundColor: '#ffffff',
      lineColor: '#8aaabb',
      lineSpacing: 30,
      lineOpacity: 42,
      watermarkText: 'دكتور ابوالوفا',
      isDefault: true,
      createdAt: 1,
    }]);
    assert.equal(readMiniWhiteboardTemplateLibrary()[0]?.isDefault, true);
    assert.equal(readMiniWhiteboardTemplateLibrary()[0]?.watermarkText, 'دكتور ابوالوفا');
  } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

test('global Mini Whiteboard defaults persist independently for newly created spaces', () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: new MemoryStorage() });
  try {
    const saved = writeMiniWhiteboardGlobalPreset({
      template: 'grid',
      backgroundColor: '#fefefe',
      lineColor: '#789abc',
      lineSpacing: 32,
      lineOpacity: 40,
      watermarkText: 'دكتور ابوالوفا',
    });
    assert.equal(saved.id, 'mini-whiteboard-global-default');
    assert.deepEqual(readMiniWhiteboardGlobalPreset(), saved);
    assert.deepEqual(readMiniWhiteboardTemplateLibrary(), [],
      'the global preset does not overwrite named templates');
  } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

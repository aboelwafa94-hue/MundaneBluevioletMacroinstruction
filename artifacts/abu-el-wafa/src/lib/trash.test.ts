import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import test from 'node:test';
import { clearTrash, listTrashEntries, TRASH_ENTRY_LIMIT } from './trash';
import { clearAuditLog, listAuditEvents } from './audit-log';

class MemoryStorage {
  private values = new Map<string, string>();
  get length() { return this.values.size; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, String(value)); }
  removeItem(key: string) { this.values.delete(key); }
}

class TestFileReader {
  result: string | ArrayBuffer | null = null;
  error: DOMException | null = null;
  onload: ((this: FileReader, event: ProgressEvent<FileReader>) => unknown) | null = null;
  onerror: ((this: FileReader, event: ProgressEvent<FileReader>) => unknown) | null = null;
  readAsDataURL(blob: Blob) {
    void blob.arrayBuffer().then((bytes) => {
      this.result = `data:${blob.type};base64,${Buffer.from(bytes).toString('base64')}`;
      this.onload?.call(this as unknown as FileReader, new Event('load') as ProgressEvent<FileReader>);
    }).catch((error: unknown) => {
      this.error = new DOMException(error instanceof Error ? error.message : 'read failed');
      this.onerror?.call(this as unknown as FileReader, new Event('error') as ProgressEvent<FileReader>);
    });
  }
}

Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: new MemoryStorage() });
Object.defineProperty(globalThis, 'FileReader', { configurable: true, value: TestFileReader });

const dbPromise = import('./db');
const loadDb = () => dbPromise;

const pdfBytes = new Uint8Array([37, 80, 68, 70, 45, 49, 46, 55, 10, 1, 2, 3]);

function meta(id: string, title: string, lastPage = 3) {
  return {
    id, kind: 'pdf' as const, title, createdAt: 10, updatedAt: 20, openedAt: 15,
    favorite: true, folderId: null, pageCount: 5, size: pdfBytes.byteLength, thumbnail: null, lastPage,
  };
}

async function reset() {
  const db = await loadDb();
  await db.clearAllData();
  await clearTrash();
  await clearAuditLog();
  return db;
}

test('deleting a document keeps a restorable copy in the separate trash store', async () => {
  const db = await reset();
  await db.createDoc(meta('pdf-one', 'درس الخلية'), new Blob([pdfBytes], { type: 'application/pdf' }), [
    [db.annKey('pdf-one', 'page', 1), [{ id: 'cell-mark' } as never]],
  ]);
  await db.createDoc(meta('pdf-two', 'درس آخر'), new Blob([pdfBytes], { type: 'application/pdf' }));

  await db.deleteDoc('pdf-one');
  assert.equal(await db.getDoc('pdf-one'), undefined, 'the document is removed from the library');
  assert.equal(await db.getBlob('pdf-one'), undefined);

  const entries = await listTrashEntries();
  assert.equal(entries.length, 1);
  assert.equal(entries[0].docId, 'pdf-one');
  assert.equal(entries[0].title, 'درس الخلية');
  assert.equal(entries[0].byteSize, pdfBytes.byteLength);

  await db.restoreDeletedDocument(entries[0].id);
  assert.equal((await db.getDoc('pdf-one'))?.title, 'درس الخلية');
  assert.equal((await db.getDoc('pdf-one'))?.lastPage, 3);
  assert.deepEqual(new Uint8Array(await (await db.getBlob('pdf-one'))!.arrayBuffer()), pdfBytes);
  assert.deepEqual((await db.getAnnotations(db.annKey('pdf-one', 'page', 1))).map((item) => item.id), ['cell-mark']);
  assert.equal((await db.getDoc('pdf-two'))?.title, 'درس آخر', 'other documents are untouched');
  assert.deepEqual(await listTrashEntries(), [], 'the restored entry leaves the trash');

  const types = (await listAuditEvents(10)).map((event) => event.type);
  assert.deepEqual(types, ['document.restore', 'document.delete']);
});

test('restoring refuses to overwrite a document that exists again', async () => {
  const db = await reset();
  await db.createDoc(meta('pdf-one', 'الأصلي'), new Blob([pdfBytes], { type: 'application/pdf' }));
  await db.deleteDoc('pdf-one');
  const [entry] = await listTrashEntries();
  await db.createDoc(meta('pdf-one', 'نسخة جديدة'), new Blob([pdfBytes], { type: 'application/pdf' }));

  await assert.rejects(db.restoreDeletedDocument(entry.id), /المعرّف نفسه/);
  assert.equal((await db.getDoc('pdf-one'))?.title, 'نسخة جديدة');
  assert.equal((await listTrashEntries()).length, 1, 'the entry stays available');
});

test('the trash keeps only the newest entries and never blocks the delete', async () => {
  const db = await reset();
  for (let index = 0; index < TRASH_ENTRY_LIMIT + 3; index++) {
    await db.createDoc(meta(`doc-${index}`, `ملف ${index}`), new Blob([pdfBytes], { type: 'application/pdf' }));
    await db.deleteDoc(`doc-${index}`);
  }
  const entries = await listTrashEntries();
  assert.equal(entries.length, TRASH_ENTRY_LIMIT);
  assert.equal(entries[0].docId, `doc-${TRASH_ENTRY_LIMIT + 2}`, 'newest delete is kept');
  assert.equal(entries.at(-1)?.docId, 'doc-3', 'the oldest deletes were dropped');
});

test('erasing the library also empties the trash', async () => {
  const db = await reset();
  await db.createDoc(meta('pdf-one', 'ملف'), new Blob([pdfBytes], { type: 'application/pdf' }));
  await db.deleteDoc('pdf-one');
  assert.equal((await listTrashEntries()).length, 1);
  await db.clearAllData();
  assert.deepEqual(await listTrashEntries(), []);
});

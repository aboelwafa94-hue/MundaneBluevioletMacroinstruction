import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import test from 'node:test';
import type { AnnObj } from './annotations';
import { createDoc, getAnnotations, getBlob, getDoc, listDocs, saveAnnotationBatch } from './db';
import {
  exportLessonPackage, importLessonPackage, isEncryptedLessonFile, lessonFileName, readLessonPackageFile, remapLessonKey,
} from './lesson-package';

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
  onload: ((this: FileReader, event: ProgressEvent<FileReader>) => unknown) | null = null;
  onerror: ((this: FileReader, event: ProgressEvent<FileReader>) => unknown) | null = null;
  readAsDataURL(blob: Blob) {
    void blob.arrayBuffer().then((bytes) => {
      this.result = `data:${blob.type};base64,${Buffer.from(bytes).toString('base64')}`;
      this.onload?.call(this as unknown as FileReader, new Event('load') as ProgressEvent<FileReader>);
    });
  }
}
const meta = (id: string, title: string) => ({
  id, kind: 'pdf' as const, title, createdAt: 1, updatedAt: 2, openedAt: 3, favorite: false, folderId: 'folder-x',
  pageCount: 9, size: 5, thumbnail: null, lastPage: 7,
});
const ann = (id: string) => [{ id } as unknown as AnnObj];

test('one lesson exports with its book, pages, board and position, and imports without touching the rest of the library', async () => {
  const prev = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const store = new MemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: store });
  Object.defineProperty(globalThis, 'FileReader', { configurable: true, value: TestFileReader });
  try {
    await createDoc(meta('L1', 'درس الفيزياء'), new Blob(['book-bytes'], { type: 'application/pdf' }));
    await createDoc(meta('L2', 'درس آخر'), new Blob(['other'], { type: 'application/pdf' }));
    await saveAnnotationBatch('L1', [['L1::page::2', ann('p2')], ['L1::board::1', ann('b1')]]);
    await saveAnnotationBatch('L2', [['L2::page::1', ann('o1')]]);
    store.setItem('aew:view:L1', '{"scrollTop":900}');
    store.setItem('aew:view:L2', '{"scrollTop":5}');

    const exported = await exportLessonPackage('L1');
    assert.equal(exported.pages, 2);
    assert.match(exported.fileName, /\.lesson\.json$/);
    const file = new Blob([await exported.blob.text()]);
    assert.equal(await isEncryptedLessonFile(file), false);
    const { lesson } = await readLessonPackageFile(file);
    assert.deepEqual(lesson.preferences, [['aew:view:L1', '{"scrollTop":900}']]);

    // Existing lesson: copy mode adds a new document and leaves L1 and L2 alone.
    const copy = await importLessonPackage(lesson, 'copy');
    assert.equal(copy.existed, true);
    assert.notEqual(copy.docId, 'L1');
    assert.equal((await listDocs()).length, 3);
    assert.equal((await getAnnotations(`${copy.docId}::board::1`)).length, 1);
    assert.equal(store.getItem(`aew:view:${copy.docId}`), '{"scrollTop":900}');
    assert.equal((await getDoc(copy.docId))?.folderId, null);
    assert.equal((await getDoc(copy.docId))?.lastPage, 7);
    assert.equal(await (await getBlob(copy.docId))?.text(), 'book-bytes');

    // Replace mode updates only this lesson.
    await saveAnnotationBatch('L1', [['L1::page::2', ann('changed')], ['L1::page::5', ann('extra')]]);
    const replaced = await importLessonPackage(lesson, 'replace');
    assert.equal(replaced.docId, 'L1');
    assert.equal(replaced.mode, 'replace');
    assert.equal((await getAnnotations('L1::page::5')).length, 0, 'stale page cleared');
    assert.equal((await getAnnotations('L1::page::2'))[0]?.id, 'p2');
    assert.equal((await getAnnotations('L2::page::1')).length, 1, 'other lesson untouched');
    assert.equal(store.getItem('aew:view:L2'), '{"scrollTop":5}');

    // Fresh device: same id is kept.
    const other = await importLessonPackage({ ...lesson, doc: { ...lesson.doc, id: 'L9' }, annotations: lesson.annotations.map((e) => ({ ...e, key: remapLessonKey(e.key, 'L1', 'L9') })), preferences: [['aew:view:L9', 'x']] }, 'copy');
    assert.equal(other.docId, 'L9');
    assert.equal(other.existed, false);
  } finally {
    if (prev) Object.defineProperty(globalThis, 'localStorage', prev);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
});

test('encrypted lesson files need the passphrase and full backups are rejected', async () => {
  const prev = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: new MemoryStorage() });
  Object.defineProperty(globalThis, 'FileReader', { configurable: true, value: TestFileReader });
  try {
    await createDoc(meta('E1', 'درس مشفر'), new Blob(['x'], { type: 'application/pdf' }));
    const { blob } = await exportLessonPackage('E1', { passphrase: 'correct horse battery' });
    const file = new Blob([await blob.text()]);
    assert.equal(await isEncryptedLessonFile(file), true);
    await assert.rejects(() => readLessonPackageFile(file, 'wrong passphrase!!'));
    const ok = await readLessonPackageFile(file, 'correct horse battery');
    assert.equal(ok.lesson.doc.id, 'E1');
    await assert.rejects(() => readLessonPackageFile(new Blob([JSON.stringify({ format: 'abu-el-wafa-local-backup', version: 1 })])), /ليس ملف درس/);
    assert.match(lessonFileName('a/b:c'), /^a b c-\d{4}-\d{2}-\d{2}\.lesson\.json$/);
  } finally {
    if (prev) Object.defineProperty(globalThis, 'localStorage', prev);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
});

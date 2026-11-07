import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import test from 'node:test';
import type { AnnObj } from './annotations';

const meta = (id: string) => ({
  id, kind: 'pdf' as const, title: 'Lesson PDF', createdAt: 1, updatedAt: 2, openedAt: 2,
  favorite: false, folderId: null, pageCount: 4, size: 8, thumbnail: null, lastPage: 3,
});
const objects = (id: string) => [{ id } as unknown as AnnObj];

test('PDF clear/recovery is page-scoped, keeps source bytes and whiteboard data, and merges newer marks', async () => {
  const db = await import('./db');
  await db.createDoc(meta('erase-book'), new Blob(['unchanged-pdf'], { type: 'application/pdf' }));
  await db.createDoc(meta('other-book'), new Blob(['other-pdf'], { type: 'application/pdf' }));
  await db.saveAnnotationBatch('erase-book', [
    [db.annKey('erase-book', 'page', 1), objects('old-page-1')],
    [db.annKey('erase-book', 'page', 4), objects('old-page-4')],
    [db.annKey('erase-book', 'board', 1), objects('board-ink')],
  ]);
  await db.saveAnnotationBatch('other-book', [
    [db.annKey('other-book', 'page', 1), objects('other-ink')],
  ]);

  const cleared = await db.clearPdfAnnotations('erase-book');
  assert.equal(cleared.clearedCount, 2);
  assert.deepEqual(await db.getAnnotations(db.annKey('erase-book', 'page', 1)), []);
  assert.deepEqual((await db.getAnnotations(db.annKey('erase-book', 'board', 1))).map((item) => item.id), ['board-ink']);
  assert.deepEqual((await db.getAnnotations(db.annKey('other-book', 'page', 1))).map((item) => item.id), ['other-ink']);
  assert.equal(await (await db.getBlob('erase-book'))?.text(), 'unchanged-pdf');
  assert.equal((await db.getDoc('erase-book'))?.lastPage, 3);
  assert.equal(await db.hasPdfAnnotationRecovery('erase-book'), true);

  await db.saveAnnotationBatch('erase-book', [
    [db.annKey('erase-book', 'page', 1), objects('new-page-1')],
  ]);
  const restored = await db.restorePdfAnnotations('erase-book');
  assert.equal(restored.restoredCount, 2);
  assert.deepEqual(
    (await db.getAnnotations(db.annKey('erase-book', 'page', 1))).map((item) => item.id).sort(),
    ['new-page-1', 'old-page-1'],
  );
  assert.deepEqual((await db.getAnnotations(db.annKey('erase-book', 'page', 4))).map((item) => item.id), ['old-page-4']);
  assert.equal(await db.hasPdfAnnotationRecovery('erase-book'), false);
});

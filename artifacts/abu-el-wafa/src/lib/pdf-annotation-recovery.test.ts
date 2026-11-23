import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import test from 'node:test';
import type { AnnObj } from './annotations';
import { resolveLocalImageAssets } from './local-image-assets';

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

test('local image crop and rotation settings survive IndexedDB reload while the source PDF and image stay unchanged', async () => {
  const db = await import('./db');
  const sourcePdf = new Blob(['original-pdf-bytes'], { type: 'application/pdf' });
  const imageBytes = new Blob(['original-local-image'], { type: 'image/png' });
  await db.createDoc(meta('edited-image-book'), sourcePdf);
  await db.putBlob('edited-image-asset', imageBytes);
  const image: AnnObj = {
    id: 'edited-image',
    type: 'image',
    color: '#123456',
    x: 10,
    y: 20,
    width: 80,
    height: 50,
    src: '',
    assetId: 'edited-image-asset',
    crop: { left: 0.1, top: 0.05, right: 0.2, bottom: 0.1 },
    rotation: 90,
    placement: 'front',
  };
  await db.saveAnnotationBatch('edited-image-book', [
    [db.annKey('edited-image-book', 'page', 2), [image]],
    [db.annKey('edited-image-book', 'board', 1), [{ ...image, id: 'pasted-image', x: 100 }]],
  ]);

  const reloadedPageImage = (await db.getAnnotations(db.annKey('edited-image-book', 'page', 2)))[0];
  const reloadedBoardImage = (await db.getAnnotations(db.annKey('edited-image-book', 'board', 1)))[0];
  assert.equal(reloadedPageImage?.type, 'image');
  assert.equal(reloadedBoardImage?.type, 'image');
  if (reloadedPageImage?.type !== 'image' || reloadedBoardImage?.type !== 'image') throw new Error('Expected persisted image annotations');
  assert.deepEqual(reloadedPageImage.crop, image.crop);
  assert.equal(reloadedPageImage.rotation, 90);
  assert.equal(reloadedBoardImage.assetId, 'edited-image-asset');
  const exportImage = (await resolveLocalImageAssets([reloadedPageImage], 'missing image'))[0];
  assert.equal(exportImage?.type, 'image');
  if (exportImage?.type !== 'image') throw new Error('Expected a local image ready for export');
  assert.match(exportImage.src, /^data:image\/png;base64,/);
  assert.equal(exportImage.assetId, undefined);
  assert.deepEqual(exportImage.crop, image.crop);
  assert.equal(exportImage.rotation, 90);
  assert.equal(await (await db.getBlob('edited-image-book'))?.text(), 'original-pdf-bytes');
  assert.equal(await (await db.getBlob('edited-image-asset'))?.text(), 'original-local-image');
});

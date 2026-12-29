import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import test from 'node:test';
import type { AnnObj } from './annotations';

test('native pen deltas merge into the existing page record without replacing old objects', async () => {
  const db = await import('./db');
  const docId = 'native-annotation-merge';
  await db.createDoc({
    id: docId,
    kind: 'pdf',
    title: 'Native annotation test',
    createdAt: 1,
    updatedAt: 1,
    openedAt: 1,
    favorite: false,
    folderId: null,
    pageCount: 2,
    size: 12,
    thumbnail: null,
    lastPage: 1,
  }, new Blob(['unchanged source PDF']));

  const originalStroke = {
    id: 'old-stroke',
    type: 'pen',
    color: '#123456',
    width: 2,
    points: [1, 2, 3, 4],
    brush: 'fountain',
    brushPresetId: 'saved-preset',
    widths: [0.8, 1.2],
    breaks: [1],
    nibRotations: [0.4, 0.7],
    tilts: [0.2, 0.3],
    opacity: 0.75,
    roundness: 0.6,
    futureField: { retained: true },
  };
  const savedText = {
    id: 'old-text',
    type: 'text',
    color: '#234567',
    size: 18,
    x: 20,
    y: 30,
    text: 'ملاحظة محفوظة',
    width: 160,
    customMetadata: ['keep', 'all'],
  };
  await db.saveAnnotationBatch(docId, [[
    db.annKey(docId, 'page', 1),
    [originalStroke as unknown as AnnObj, savedText as unknown as AnnObj],
  ]]);

  const nativeStroke = {
    id: 'native-stroke',
    type: 'pen',
    color: '#176d70',
    width: 3,
    points: [10, 11, 12, 13],
    brush: 'pen',
  } as unknown as AnnObj;
  const pageKey = db.annKey(docId, 'page', 1);
  const firstMerge = await db.mergeAnnotationBatch(docId, [[pageKey, [nativeStroke]]]);
  assert.deepEqual(firstMerge[0]?.[1], [originalStroke, savedText, nativeStroke]);

  // A retry after an interrupted acknowledgement must be idempotent by annotation ID.
  await db.mergeAnnotationBatch(docId, [[pageKey, [nativeStroke]]]);
  const persisted = await db.getAnnotations(pageKey);
  assert.deepEqual(persisted, [originalStroke, savedText, nativeStroke]);
  assert.deepEqual(persisted[0], originalStroke, 'legacy stroke extensions remain untouched');
  assert.deepEqual(persisted[1], savedText, 'non-pen objects remain untouched');
  assert.equal(await (await db.getBlob(docId))?.text(), 'unchanged source PDF');
});

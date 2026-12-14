import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import test from 'node:test';
import { getAnnotations, getBlob, listDocs, listFolders, openDb } from './db';

const DB_NAME = 'abu-el-wafa-studio';

function seedVersionTwoDatabase(): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      const docs = db.createObjectStore('docs', { keyPath: 'id' });
      const folders = db.createObjectStore('folders', { keyPath: 'id' });
      const blobs = db.createObjectStore('blobs');
      const annotations = db.createObjectStore('annotations');
      db.createObjectStore('future-version-store');

      docs.put({
        id: 'saved-pdf',
        kind: 'pdf',
        title: 'Saved lesson',
        createdAt: 1,
        updatedAt: 2,
        openedAt: 2,
        favorite: false,
        folderId: 'saved-folder',
        pageCount: 3,
        size: 4,
        thumbnail: null,
        lastPage: 2,
      });
      folders.put({ id: 'saved-folder', name: 'Biology', createdAt: 1, parentId: null });
      blobs.put(new Blob(['existing-pdf-bytes'], { type: 'application/pdf' }), 'saved-pdf');
      annotations.put({ objects: [{ id: 'saved-ink' }], updatedAt: 2 }, 'saved-pdf::page::2');
    };
    request.onsuccess = () => {
      request.result.close();
      resolve();
    };
    request.onerror = () => reject(request.error);
  });
}

test('rollback adds translator stores without downgrading or losing library data', async () => {
  await seedVersionTwoDatabase();
  const db = await openDb();

  try {
    assert.equal(db.version, 3);
    assert.equal(db.objectStoreNames.contains('future-version-store'), true);
    assert.equal(db.objectStoreNames.contains('dictionaryEntries'), true);
    assert.equal(db.objectStoreNames.contains('dictionaryHistory'), true);
    assert.equal((await listDocs()).find((doc) => doc.id === 'saved-pdf')?.lastPage, 2);
    assert.equal((await listFolders()).find((folder) => folder.id === 'saved-folder')?.name, 'Biology');
    const blob = await getBlob('saved-pdf');
    assert.ok(blob);
    assert.equal(await blob.text(), 'existing-pdf-bytes');
    assert.deepEqual(
      (await getAnnotations('saved-pdf::page::2')).map((item) => item.id),
      ['saved-ink'],
    );
  } finally {
    db.close();
  }
});

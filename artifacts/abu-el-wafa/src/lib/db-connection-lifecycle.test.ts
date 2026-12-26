import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createDoc, getDoc, listDocs, listFolders, openDb, resetDbConnection, uid, updateDoc } from './db';

const DB_NAME = 'abu-el-wafa-studio';

function openHigherVersion(): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 3);
    request.onupgradeneeded = () => {
      // Another window upgraded the schema; nothing here touches our stores.
    };
    request.onsuccess = () => {
      request.result.close();
      resolve();
    };
    request.onerror = () => reject(request.error);
  });
}

test('a connection closed by another window is replaced, not reused', async () => {
  const first = await openDb();
  assert.equal(first.objectStoreNames.contains('docs'), true);

  // Another window/tab upgrades the schema: our onversionchange closes the
  // connection, which is exactly the state that used to fail every later
  // transaction with "The database connection is closing".
  await openHigherVersion();

  const docs = await listDocs();
  const folders = await listFolders();
  assert.deepEqual(docs, []);
  assert.deepEqual(folders, []);
  assert.equal((await openDb()).version, 3);
});

test('a closed cached connection is retried once with a fresh open', async () => {
  const db = await openDb();
  db.close();
  // Simulate a browser-forced close that never fired an event: the cached
  // handle is dead but still remembered.
  const docs = await listDocs();
  assert.deepEqual(docs, []);
});

test('resetDbConnection forgets the handle without touching stored data', async () => {
  resetDbConnection();
  const db = await openDb();
  assert.equal(db.objectStoreNames.contains('docs'), true);
  assert.equal(db.objectStoreNames.contains('blobs'), true);
});

test('PDF content versions persist across metadata edits and change when source bytes are replaced', async () => {
  const id = `content-version-${uid()}`;
  const now = Date.now();
  const meta = {
    id,
    kind: 'pdf' as const,
    title: 'Versioned PDF',
    createdAt: now,
    updatedAt: now,
    openedAt: null,
    favorite: false,
    folderId: null,
    pageCount: 2,
    size: 8,
    thumbnail: null,
    lastPage: 1,
  };

  await createDoc(meta, new Blob(['first-pdf'], { type: 'application/pdf' }));
  const first = await getDoc(id);
  assert.ok(first?.contentVersion);

  await createDoc({ ...meta, title: 'Metadata-only write' });
  assert.equal((await getDoc(id))?.contentVersion, first?.contentVersion);

  await updateDoc(id, { title: 'Renamed PDF' });
  assert.equal((await getDoc(id))?.contentVersion, first?.contentVersion);

  await createDoc({ ...meta, title: 'Replaced PDF' }, new Blob(['second-pdf'], { type: 'application/pdf' }));
  const replaced = await getDoc(id);
  assert.ok(replaced?.contentVersion);
  assert.notEqual(replaced?.contentVersion, first?.contentVersion);
});

test('legacy PDFs receive one persisted content version without a database reset', async () => {
  const id = `legacy-content-version-${uid()}`;
  const now = Date.now();
  const db = await openDb();
  const tx = db.transaction(['docs'], 'readwrite');
  tx.objectStore('docs').put({
    id,
    kind: 'pdf',
    title: 'Legacy PDF',
    createdAt: now,
    updatedAt: now,
    openedAt: null,
    favorite: false,
    folderId: null,
    pageCount: 1,
    size: 4,
    thumbnail: null,
    lastPage: 1,
  });
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });

  const migrated = await getDoc(id);
  assert.ok(migrated?.contentVersion);
  assert.equal((await getDoc(id))?.contentVersion, migrated?.contentVersion);
  assert.equal((await listDocs()).find((doc) => doc.id === id)?.contentVersion, migrated?.contentVersion);
});

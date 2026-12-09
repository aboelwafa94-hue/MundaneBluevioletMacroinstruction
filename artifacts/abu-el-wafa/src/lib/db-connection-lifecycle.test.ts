import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import test from 'node:test';
import { listDocs, listFolders, openDb, resetDbConnection } from './db';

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

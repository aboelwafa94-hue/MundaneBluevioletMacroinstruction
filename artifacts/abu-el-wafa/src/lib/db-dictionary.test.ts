import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addTranslatorHistory,
  exportLocalBackup,
  importLocalBackup,
  listDictionaryEntries,
  listTranslatorHistory,
  openDb,
  putDictionaryEntry,
  searchLocalDictionaryEntries,
} from './db';

class TestStorage {
  private values = new Map<string, string>();
  get length() { return this.values.size; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, String(value)); }
  removeItem(key: string) { this.values.delete(key); }
  clear() { this.values.clear(); }
}

if (typeof globalThis.localStorage === 'undefined') {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: new TestStorage() });
}

test('stores personal vocabulary and history locally and keeps it across older backups', async () => {
  const db = await openDb();
  try {
    await putDictionaryEntry({
      id: 'arabic-cat',
      source: 'قِطّ',
      sourceLanguage: 'ar',
      meanings: ['cat', 'house cat'],
      favorite: true,
      updatedAt: 10,
    });
    const arabic = await searchLocalDictionaryEntries('قط');
    assert.equal(arabic[0]?.id, 'arabic-cat');
    assert.equal(arabic[0]?.source, 'قِطّ');

    const reverse = await searchLocalDictionaryEntries('house cat');
    assert.equal(reverse[0]?.source, 'house cat');
    assert.deepEqual(reverse[0]?.meanings, ['قِطّ']);
    assert.equal(reverse[0]?.sourceLanguage, 'en');
    assert.equal((await listDictionaryEntries())[0]?.favorite, true);

    await addTranslatorHistory('cat', 'manual');
    await addTranslatorHistory('cat', 'manual');
    assert.equal((await listTranslatorHistory()).length, 1);

    const exported = JSON.parse(await (await exportLocalBackup()).text()) as {
      dictionaryEntries: Array<{ id: string }>;
      dictionaryHistory: Array<{ query: string }>;
    };
    assert.equal(exported.dictionaryEntries[0]?.id, 'arabic-cat');
    assert.equal(exported.dictionaryHistory[0]?.query, 'cat');

    // A v1 backup made before these stores existed must not erase the user's
    // newer local vocabulary and search history.
    const olderBackup = {
      format: 'abu-el-wafa-local-backup',
      version: 1,
      exportedAt: new Date(0).toISOString(),
      preferences: [],
      docs: [],
      folders: [],
      annotations: [],
      blobs: [],
    };
    const file = Object.assign(new Blob([JSON.stringify(olderBackup)], { type: 'application/json' }), {
      name: 'older-backup.json',
    }) as File;
    await importLocalBackup(file);
    assert.equal((await listDictionaryEntries())[0]?.id, 'arabic-cat');
    assert.equal((await listTranslatorHistory())[0]?.query, 'cat');
  } finally {
    db.close();
  }
});

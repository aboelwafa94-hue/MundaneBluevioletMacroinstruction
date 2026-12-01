import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import test from 'node:test';
import type { AnnObj } from './annotations';
import { createDoc, getAnnotations, saveAnnotationBatch } from './db';
import {
  deleteAutoBackup, isAutoBackupDue, listAutoBackupMetas, normalizeAutoBackupInterval,
  readAutoBackupPayload, restoreAutoBackupSnapshot, runAutoBackup, saveAutoBackupSettings,
  selectSnapshotsToDelete, folderBackupFileName, joinBackupPath, loadAutoBackupSettings, encodeAndroidFolder, decodeAndroidFolder, describeAutoBackupFolder, type AutoBackupMeta,
} from './auto-backup';

class MemoryStorage {
  private values = new Map<string, string>();
  get length() { return this.values.size; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, String(value)); }
  removeItem(key: string) { this.values.delete(key); }
}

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

const annotation = (id: string) => [{ id } as unknown as AnnObj];

test('automatic backup intervals, due checks and rotation stay predictable', () => {
  assert.equal(normalizeAutoBackupInterval(0), 1);
  assert.equal(normalizeAutoBackupInterval(999), 168);
  assert.equal(normalizeAutoBackupInterval(undefined), 24);
  assert.equal(normalizeAutoBackupInterval(12.4), 12);

  const base = {
    enabled: true,
    intervalHours: 24,
    lastRunAt: 1_000,
    lastStatus: 'saved' as const,
    lastError: null,
    lastBytes: 10,
    lastSignature: 'sig',
  };
  assert.equal(isAutoBackupDue({ ...base, enabled: false }, 10_000_000), false);
  assert.equal(isAutoBackupDue({ ...base, lastRunAt: null }, 5), true);
  assert.equal(isAutoBackupDue(base, 1_000 + 23 * 3_600_000), false);
  assert.equal(isAutoBackupDue(base, 1_000 + 25 * 3_600_000), true);

  const metas: AutoBackupMeta[] = [1, 2, 3, 4, 5].map((n) => ({
    id: `auto-${n}`, createdAt: n, bytes: 1, docCount: 1, annotationPages: 1, signature: 'sig',
  }));
  assert.deepEqual(selectSnapshotsToDelete(metas, 2), ['auto-3', 'auto-2', 'auto-1']);
  assert.deepEqual(selectSnapshotsToDelete(metas, 9), []);
});

test('automatic backup keeps lesson annotations, skips unchanged data, and restores after loss', async () => {
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const storage = new MemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  try {
    storage.setItem('aew:test-preference', 'on');
    await createDoc(docMeta('doc-auto-1'), new Blob(['pdf']));
    await saveAnnotationBatch('doc-auto-1', [['doc-auto-1::page::1', annotation('a1')]]);

    saveAutoBackupSettings({ enabled: false });
    assert.equal((await runAutoBackup({ now: 1_900_000 })).status, 'disabled');

    saveAutoBackupSettings({ enabled: true, intervalHours: 24 });
    const first = await runAutoBackup({ force: true, now: 2_000_000 });
    assert.equal(first.status, 'saved');

    const metas = await listAutoBackupMetas();
    assert.equal(metas.length, 1);
    const payload = await readAutoBackupPayload(metas[0].id);
    assert.equal(payload?.format, 'abu-el-wafa-auto-backup');
    assert.equal(payload?.annotations.length, 1);
    assert.equal(payload?.docs.length, 1);
    assert.ok(payload?.preferences.some(([key, value]) => key === 'aew:test-preference' && value === 'on'));

    const unchanged = await runAutoBackup({ force: true, now: 2_100_000 });
    assert.equal(unchanged.status, 'skipped');
    assert.equal((await listAutoBackupMetas()).length, 1);

    await saveAnnotationBatch('doc-auto-1', [['doc-auto-1::page::1', []]]);
    assert.deepEqual(await getAnnotations('doc-auto-1::page::1'), []);

    const restored = await restoreAutoBackupSnapshot(metas[0].id);
    assert.equal(restored.restoredDocs, 1);
    assert.equal(restored.restoredPages, 1);
    assert.equal(restored.missingDocs, 0);
    assert.equal((await getAnnotations('doc-auto-1::page::1')).length, 1);

    await deleteAutoBackup(metas[0].id);
    assert.equal((await listAutoBackupMetas()).length, 0);
  } finally {
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
});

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

test('folder backup writes a full export, rotates three files, skips unchanged data and records errors', async () => {
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: new MemoryStorage() });
  Object.defineProperty(globalThis, 'FileReader', { configurable: true, value: TestFileReader });
  try {
    assert.equal(joinBackupPath('D:\\Backups\\', 'x.json'), 'D:\\Backups\\x.json');
    assert.equal(joinBackupPath('/home/a/b/', 'x.json'), '/home/a/b/x.json');
    assert.equal(folderBackupFileName(4), 'abu-el-wafa-auto-backup-2.json');

    await createDoc(docMeta('doc-folder-1'), new Blob(['pdf-bytes']));
    await saveAnnotationBatch('doc-folder-1', [['doc-folder-1::page::1', annotation('f1')]]);
    saveAutoBackupSettings({ enabled: true, folderPath: 'D:\\Backups' });

    const written: Array<{ path: string; text: string }> = [];
    const writer = async (folder: string, name: string, bytes: Uint8Array) => { written.push({ path: joinBackupPath(folder, name), text: new TextDecoder().decode(bytes) }); };

    await runAutoBackup({ force: true, now: 9_000_000, folderWriter: writer });
    assert.equal(written.length, 1);
    assert.equal(written[0].path, 'D:\\Backups\\abu-el-wafa-auto-backup-1.json');
    const parsed = JSON.parse(written[0].text);
    assert.equal(parsed.format, 'abu-el-wafa-local-backup');
    assert.ok(parsed.blobs.some((entry: { key: string }) => entry.key === 'doc-folder-1'));

    await runAutoBackup({ force: true, now: 9_100_000, folderWriter: writer });
    assert.equal(written.length, 1, 'unchanged data is not rewritten');

    for (let n = 2; n <= 4; n += 1) {
      await saveAnnotationBatch('doc-folder-1', [['doc-folder-1::page::1', annotation(`f${n}`)]]);
      await runAutoBackup({ force: true, now: 9_000_000 + n * 1_000_000, folderWriter: writer });
    }
    assert.deepEqual(written.map((entry) => entry.path.split('\\').pop()), [
      'abu-el-wafa-auto-backup-1.json', 'abu-el-wafa-auto-backup-2.json',
      'abu-el-wafa-auto-backup-3.json', 'abu-el-wafa-auto-backup-1.json',
    ]);

    await saveAnnotationBatch('doc-folder-1', [['doc-folder-1::page::1', annotation('f9')]]);
    const failing = async () => { throw new Error('denied'); };
    const result = await runAutoBackup({ force: true, now: 20_000_000, folderWriter: failing });
    assert.equal(result.status, 'saved', 'internal snapshot still succeeds');
    assert.equal(loadAutoBackupSettings().folderLastError, 'denied');
  } finally {
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
});

test('android folder choices round-trip and display by folder name', () => {
  const stored = encodeAndroidFolder({ uri: 'content://tree/primary%3ALessons', documentTopTreeUri: 'content://tree/primary%3A', name: 'Lessons' });
  assert.deepEqual(decodeAndroidFolder(stored), { uri: 'content://tree/primary%3ALessons', documentTopTreeUri: 'content://tree/primary%3A', name: 'Lessons' });
  assert.equal(describeAutoBackupFolder(stored), 'Lessons');
  assert.equal(describeAutoBackupFolder('D:\\Backups'), 'D:\\Backups');
  assert.equal(decodeAndroidFolder('D:\\Backups'), null);
  assert.equal(decodeAndroidFolder('android-tree:{bad'), null);
});

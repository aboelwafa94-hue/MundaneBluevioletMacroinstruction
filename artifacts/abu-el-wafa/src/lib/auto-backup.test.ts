import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import test from 'node:test';
import type { AnnObj } from './annotations';
import { createDoc, getAnnotations, saveAnnotationBatch } from './db';
import {
  deleteAutoBackup, isAutoBackupDue, listAutoBackupMetas, normalizeAutoBackupInterval,
  readAutoBackupPayload, restoreAutoBackupSnapshot, runAutoBackup, saveAutoBackupSettings,
  selectSnapshotsToDelete, type AutoBackupMeta,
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

import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import test from 'node:test';
import { AUDIT_LOG_LIMIT, clearAuditLog, listAuditEvents, logAuditEvent, verifyAuditChain } from './audit-log';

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
  error: DOMException | null = null;
  onload: ((this: FileReader, event: ProgressEvent<FileReader>) => unknown) | null = null;
  onerror: ((this: FileReader, event: ProgressEvent<FileReader>) => unknown) | null = null;
  readAsDataURL(blob: Blob) {
    void blob.arrayBuffer().then((bytes) => {
      this.result = `data:${blob.type};base64,${Buffer.from(bytes).toString('base64')}`;
      this.onload?.call(this as unknown as FileReader, new Event('load') as ProgressEvent<FileReader>);
    }).catch((error: unknown) => {
      this.error = new DOMException(error instanceof Error ? error.message : 'read failed');
      this.onerror?.call(this as unknown as FileReader, new Event('error') as ProgressEvent<FileReader>);
    });
  }
}

Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: new MemoryStorage() });
Object.defineProperty(globalThis, 'FileReader', { configurable: true, value: TestFileReader });

const dbPromise = import('./db');
const loadDb = () => dbPromise;

test('audit events are listed newest first and can be cleared', async () => {
  await clearAuditLog();
  await logAuditEvent('backup.export', { docs: 1 });
  await new Promise((resolve) => setTimeout(resolve, 2));
  await logAuditEvent('document.delete', { docId: 'pdf-one', title: 'درس' });
  await new Promise((resolve) => setTimeout(resolve, 2));
  await logAuditEvent('sync.pairing.approved', { device: 'Laptop' });

  const events = await listAuditEvents(10);
  assert.deepEqual(events.map((event) => event.type), ['sync.pairing.approved', 'document.delete', 'backup.export']);
  assert.deepEqual(events[1].detail, { docId: 'pdf-one', title: 'درس' });
  assert.equal(await listAuditEvents(2).then((items) => items.length), 2);

  await clearAuditLog();
  assert.deepEqual(await listAuditEvents(10), []);
});

test('the audit log is capped and drops the oldest entries', async () => {
  await clearAuditLog();
  for (let index = 0; index < AUDIT_LOG_LIMIT + 5; index++) {
    await logAuditEvent('backup.export', { docs: index });
  }
  const events = await listAuditEvents(AUDIT_LOG_LIMIT + 20);
  assert.equal(events.length, AUDIT_LOG_LIMIT);
  assert.equal(events[0].detail?.docs, AUDIT_LOG_LIMIT + 4, 'newest entry stays');
  assert.equal(events.at(-1)?.detail?.docs, 5, 'oldest entries were pruned');
  await clearAuditLog();
});

test('the audit log lives outside the library data and survives erase and backup restore', async () => {
  await clearAuditLog();
  const db = await loadDb();
  await db.createDoc({
    id: 'audit-pdf', kind: 'pdf', title: 'ملف', createdAt: 1, updatedAt: 2, openedAt: null,
    favorite: false, folderId: null, pageCount: 1, size: 1, thumbnail: null, lastPage: 1,
  }, new Blob([new Uint8Array([1])], { type: 'application/pdf' }));

  const backup = await db.exportLocalBackup();
  await db.clearAllData();
  await db.importLocalBackup(new File([backup], 'restore.json', { type: 'application/json' }));

  const types = (await listAuditEvents(50)).map((event) => event.type);
  assert.ok(types.includes('backup.export'));
  assert.ok(types.includes('library.erase'));
  assert.ok(types.includes('backup.import'));
  await clearAuditLog();
});

test('backup, delete, and restore paths record audit events without breaking on failure', async () => {
  await clearAuditLog();
  const db = await loadDb();
  await db.createDoc({
    id: 'audit-pdf', kind: 'pdf', title: 'ملف', createdAt: 1, updatedAt: 2, openedAt: null,
    favorite: false, folderId: null, pageCount: 1, size: 1, thumbnail: null, lastPage: 1,
  }, new Blob([new Uint8Array([1])], { type: 'application/pdf' }));

  await db.exportLocalBackup({ passphrase: 'correct horse battery' });
  await db.deleteDoc('audit-pdf');
  await assert.rejects(
    db.importLocalBackup(new File([JSON.stringify({ format: 'not-a-backup' })], 'broken.json', { type: 'application/json' })),
    /غير صالح/,
  );

  const events = await listAuditEvents(20);
  assert.deepEqual(events.map((event) => event.type), [
    'backup.import.failed',
    'document.delete',
    'backup.export.encrypted',
  ]);
  assert.equal(events[1].detail?.docId, 'audit-pdf');
  assert.equal(events[1].detail?.title, 'ملف');
  assert.equal(typeof events[1].detail?.trash, 'boolean');
  await clearAuditLog();
});

async function tamperWithEvent(target: { id: string }, patch: Record<string, unknown> | null) {
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('abu-el-wafa-audit', 1);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction('events', 'readwrite');
      const store = tx.objectStore('events');
      if (patch) {
        const get = store.get(target.id);
        get.onsuccess = () => store.put({ ...(get.result as Record<string, unknown>), ...patch });
      } else {
        store.delete(target.id);
      }
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    };
    request.onerror = () => reject(request.error);
  });
}

test('the hash chain verifies a clean log and exposes an edited or removed entry', async () => {
  await clearAuditLog();
  await logAuditEvent('backup.export', { docs: 1 });
  await logAuditEvent('document.delete', { docId: 'a' });
  await logAuditEvent('library.erase', { docs: 0 });
  const clean = await verifyAuditChain();
  assert.equal(clean.ok, true);
  assert.equal(clean.checked, 2, 'both links between three entries are verified');

  const events = await listAuditEvents(10);
  const middle = events[1];
  await tamperWithEvent(middle, { type: 'backup.import' });
  const edited = await verifyAuditChain();
  assert.equal(edited.ok, false);
  assert.equal(edited.brokenId, middle.id, 'an edited entry breaks the chain at that entry');

  await clearAuditLog();
  await logAuditEvent('backup.export', { docs: 1 });
  await logAuditEvent('document.delete', { docId: 'a' });
  await logAuditEvent('library.erase', { docs: 0 });
  const again = await listAuditEvents(10);
  await tamperWithEvent(again[1], null);
  const removed = await verifyAuditChain();
  assert.equal(removed.ok, false, 'a deleted entry breaks the chain');
  await clearAuditLog();
});

test('no app UI path can clear or edit the audit log', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const root = new URL('../', import.meta.url).pathname;
  const offenders: string[] = [];
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) { walk(full); continue; }
      if (!/\.(ts|tsx|mjs|js)$/.test(entry.name) || /\.test\./.test(entry.name)) continue;
      if (full.endsWith(path.join('lib', 'audit-log.ts'))) continue;
      const source = fs.readFileSync(full, 'utf8');
      if (/clearAuditLog|button-clear-audit-log|verifyAuditChain\(\)\s*;?\s*(await)?\s*clear/.test(source)) offenders.push(full);
    }
  };
  walk(root);
  assert.deepEqual(offenders, [], 'only audit-log.ts may reference clearing the log');
});

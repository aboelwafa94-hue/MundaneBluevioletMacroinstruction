import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import test from 'node:test';
import type { AnnObj } from './annotations';
import { ENCRYPTED_BACKUP_FORMAT, encryptBackupText, decryptBackupText } from './backup-crypto';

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

const storage = new MemoryStorage();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
Object.defineProperty(globalThis, 'FileReader', { configurable: true, value: TestFileReader });

const dbPromise = import('./db');
const loadDb = () => dbPromise;

const pdfBytes = new Uint8Array([37, 80, 68, 70, 45, 49, 46, 55, 10, 37, 226, 227, 207, 211]);
const annotation = (id: string) => [{ id } as unknown as AnnObj];

const meta = (id: string, title: string) => ({
  id,
  kind: 'pdf' as const,
  title,
  createdAt: 100,
  updatedAt: 200,
  openedAt: 150,
  favorite: true,
  folderId: 'biology',
  pageCount: 3,
  size: pdfBytes.byteLength,
  thumbnail: null,
  lastPage: 2,
});

/** A backup exactly as older builds wrote it: plain `abu-el-wafa-local-backup` v1. */
function legacyPlainBackup() {
  return {
    format: 'abu-el-wafa-local-backup',
    version: 1,
    exportedAt: '2025-01-01T00:00:00.000Z',
    preferences: [['aew:toolbar', '{"size":0.8}']],
    docs: [{
      id: 'legacy-pdf', kind: 'pdf', title: 'Legacy PDF', createdAt: 1, updatedAt: 2, openedAt: 3,
      favorite: false, folderId: 'legacy-folder', pageCount: 2, size: 11, thumbnail: null, lastPage: 2,
    }],
    folders: [{ id: 'legacy-folder', name: 'قديم', createdAt: 1, parentId: null }],
    annotations: [{ key: 'legacy-pdf::page::1', value: { objects: [{ id: 'legacy-mark' }], updatedAt: 5 } }],
    blobs: [{ key: 'legacy-pdf', type: 'application/pdf', data: Buffer.from('legacy pdf bytes').toString('base64') }],
  };
}

async function resetLibrary() {
  const db = await loadDb();
  await db.clearAllData();
  for (let index = storage.length - 1; index >= 0; index--) {
    const key = storage.key(index);
    if (key) storage.removeItem(key);
  }
  return db;
}

test('plain backups keep the unchanged v1 format and restore without a passphrase', async () => {
  const db = await resetLibrary();
  await db.putFolder({ id: 'biology', name: 'أحياء', createdAt: 1, parentId: null });
  await db.createDoc(meta('pdf-one', 'درس الخلية'), new Blob([pdfBytes], { type: 'application/pdf' }), [
    [db.annKey('pdf-one', 'page', 1), annotation('cell-mark')],
  ]);
  storage.setItem('aew:toolbar', JSON.stringify({ size: 0.8 }));

  const blob = await db.exportLocalBackup();
  const parsed = JSON.parse(await blob.text()) as Record<string, unknown>;
  assert.equal(parsed.format, 'abu-el-wafa-local-backup');
  assert.equal(parsed.version, 1);
  assert.equal(parsed.ciphertext, undefined, 'a default export must stay an unencrypted v1 backup');
  assert.equal(await db.isEncryptedBackupFile(new File([blob], 'plain.json')), false);

  await resetLibrary();
  await db.importLocalBackup(new File([blob], 'plain.json', { type: 'application/json' }));
  assert.equal((await db.getDoc('pdf-one'))?.title, 'درس الخلية');
  assert.deepEqual(new Uint8Array(await (await db.getBlob('pdf-one'))!.arrayBuffer()), pdfBytes);
  assert.deepEqual((await db.getAnnotations(db.annKey('pdf-one', 'page', 1))).map((item) => item.id), ['cell-mark']);
  assert.equal(storage.getItem('aew:toolbar'), JSON.stringify({ size: 0.8 }));
});

test('a plain v1 backup written by an older build still imports unchanged', async () => {
  const db = await resetLibrary();
  await db.importLocalBackup(new File([JSON.stringify(legacyPlainBackup())], 'older.json', { type: 'application/json' }));
  assert.equal((await db.getDoc('legacy-pdf'))?.title, 'Legacy PDF');
  assert.equal((await db.getDoc('legacy-pdf'))?.kind, 'pdf');
  assert.deepEqual(new Uint8Array(await (await db.getBlob('legacy-pdf'))!.arrayBuffer()), new Uint8Array(Buffer.from('legacy pdf bytes')));
  assert.deepEqual((await db.getAnnotations('legacy-pdf::page::1')).map((item) => item.id), ['legacy-mark']);
  assert.deepEqual((await db.listFolders()).map((folder) => [folder.id, folder.parentId]), [['legacy-folder', null]]);
  assert.equal(storage.getItem('aew:toolbar'), JSON.stringify({ size: 0.8 }));
});

test('an encrypted backup round-trips with its passphrase and refuses the wrong one', async () => {
  const db = await resetLibrary();
  await db.putFolder({ id: 'biology', name: 'أحياء', createdAt: 1, parentId: null });
  await db.createDoc(meta('pdf-one', 'درس الخلية'), new Blob([pdfBytes], { type: 'application/pdf' }), [
    [db.annKey('pdf-one', 'page', 1), annotation('cell-mark')],
  ]);
  storage.setItem('aew:toolbar', JSON.stringify({ size: 0.8 }));

  const encrypted = await db.exportLocalBackup({ passphrase: 'correct horse battery' });
  const raw = await encrypted.text();
  const envelope = JSON.parse(raw) as Record<string, unknown>;
  assert.equal(envelope.format, ENCRYPTED_BACKUP_FORMAT);
  assert.equal(envelope.version, 1);
  assert.equal(envelope.cipher, 'AES-256-GCM');
  assert.equal(typeof envelope.ciphertext, 'string');
  assert.ok(!raw.includes('درس الخلية'), 'document titles must not be readable in an encrypted backup');
  assert.ok(!raw.includes('aew:toolbar'), 'preferences must not be readable in an encrypted backup');
  assert.equal(await db.isEncryptedBackupFile(new File([encrypted], 'enc.json')), true);

  await resetLibrary();
  await assert.rejects(
    db.importLocalBackup(new File([encrypted], 'enc.json', { type: 'application/json' })),
    /مشفرة/,
  );
  await assert.rejects(
    db.importLocalBackup(new File([encrypted], 'enc.json', { type: 'application/json' }), { passphrase: 'wrong passphrase' }),
    /كلمة المرور غير صحيحة/,
  );
  assert.equal(await db.getDoc('pdf-one'), undefined, 'a refused import must not write anything');

  await db.importLocalBackup(new File([encrypted], 'enc.json', { type: 'application/json' }), { passphrase: 'correct horse battery' });
  assert.equal((await db.getDoc('pdf-one'))?.title, 'درس الخلية');
  assert.deepEqual(new Uint8Array(await (await db.getBlob('pdf-one'))!.arrayBuffer()), pdfBytes);
  assert.deepEqual((await db.getAnnotations(db.annKey('pdf-one', 'page', 1))).map((item) => item.id), ['cell-mark']);
  assert.equal(storage.getItem('aew:toolbar'), JSON.stringify({ size: 0.8 }));
});

test('the encrypted envelope rejects short passphrases and tampered payloads', async () => {
  await assert.rejects(encryptBackupText('{"a":1}', 'short'), /قصيرة/);
  const envelope = JSON.parse(await encryptBackupText('{"a":1}', 'long enough passphrase')) as Record<string, string>;
  const tampered = { ...envelope } as unknown as Parameters<typeof decryptBackupText>[0];
  tampered.ciphertext = `${envelope.ciphertext.slice(0, -4)}AAAA`;
  await assert.rejects(decryptBackupText(tampered, 'long enough passphrase'), /كلمة المرور غير صحيحة أو الملف تالف/);
  assert.equal(await decryptBackupText(JSON.parse(await encryptBackupText('{"a":1}', 'long enough passphrase')), 'long enough passphrase'), '{"a":1}');
});

test('a wrong passphrase or a damaged file never touches the existing library', async () => {
  const db = await resetLibrary();
  await db.putFolder({ id: 'biology', name: 'أحياء', createdAt: 1, parentId: null });
  await db.createDoc(meta('keep-me', 'الملف الحالي'), new Blob([pdfBytes], { type: 'application/pdf' }), [
    [db.annKey('keep-me', 'page', 1), annotation('keep-mark')],
  ]);
  storage.setItem('aew:toolbar', JSON.stringify({ size: 0.8 }));

  // A backup of a different library, so a successful import would be visible.
  const other = await (async () => {
    const copy = JSON.parse(await (await db.exportLocalBackup({ passphrase: 'correct horse battery' })).text()) as Record<string, unknown>;
    return JSON.stringify(copy);
  })();
  const validEnvelope = JSON.parse(other) as { ciphertext: string };
  const truncated = JSON.stringify({ ...validEnvelope, ciphertext: validEnvelope.ciphertext.slice(0, Math.floor(validEnvelope.ciphertext.length / 2)) });
  const garbage = 'this is not a backup file at all \u0000\u0001';

  const attempts: Array<[string, File, { passphrase?: string } | undefined, RegExp]> = [
    ['wrong passphrase', new File([other], 'enc.json'), { passphrase: 'not the passphrase' }, /كلمة المرور غير صحيحة/],
    ['no passphrase', new File([other], 'enc.json'), undefined, /مشفرة/],
    ['truncated ciphertext', new File([truncated], 'truncated.json'), { passphrase: 'correct horse battery' }, /كلمة المرور غير صحيحة أو الملف تالف/],
    ['garbage file', new File([garbage], 'garbage.json'), undefined, /Unexpected|JSON|token/i],
    ['empty file', new File([''], 'empty.json'), undefined, /Unexpected|JSON|token/i],
  ];

  for (const [label, file, options, expected] of attempts) {
    await assert.rejects(db.importLocalBackup(file, options), expected, label);
    assert.equal((await db.getDoc('keep-me'))?.title, 'الملف الحالي', `${label} must not clear the library`);
    assert.deepEqual(new Uint8Array(await (await db.getBlob('keep-me'))!.arrayBuffer()), pdfBytes, `${label} must not touch stored bytes`);
    assert.deepEqual((await db.getAnnotations(db.annKey('keep-me', 'page', 1))).map((item) => item.id), ['keep-mark'], `${label} must not touch annotations`);
    assert.deepEqual((await db.listFolders()).map((folder) => folder.id), ['biology'], `${label} must not touch folders`);
    assert.equal(storage.getItem('aew:toolbar'), JSON.stringify({ size: 0.8 }), `${label} must not touch preferences`);
  }
});

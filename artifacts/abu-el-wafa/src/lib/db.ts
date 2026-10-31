/**
 * Local persistence layer (IndexedDB only). No network, no cloud.
 * Kept framework-free so it can later be swapped for a Tauri filesystem
 * adapter behind the same function signatures.
 */
import type { AnnObj } from './annotations';

export type DocKind = 'pdf' | 'note';
export type PaperStyle = 'plain' | 'lined' | 'grid';

export interface DocMeta {
  id: string;
  kind: DocKind;
  title: string;
  createdAt: number;
  updatedAt: number;
  openedAt: number | null;
  favorite: boolean;
  folderId: string | null;
  pageCount: number;
  size: number;
  thumbnail: string | null;
  lastPage: number;
  paper?: PaperStyle;
  sample?: boolean;
}

export interface Folder {
  id: string;
  name: string;
  createdAt: number;
}

export type Layer = 'page' | 'board';

const DB_NAME = 'abu-el-wafa-studio';
const VERSION = 1;

let dbPromise: Promise<IDBDatabase> | null = null;

export function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB غير متاح في هذا المتصفح'));
        return;
      }
      const req = indexedDB.open(DB_NAME, VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('docs')) db.createObjectStore('docs', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('folders')) db.createObjectStore('folders', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('blobs')) db.createObjectStore('blobs');
        if (!db.objectStoreNames.contains('annotations')) db.createObjectStore('annotations');
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => db.close();
        resolve(db);
      };
      req.onerror = () => {
        dbPromise = null;
        reject(req.error ?? new Error('تعذر فتح قاعدة البيانات المحلية'));
      };
      req.onblocked = () => reject(new Error('قاعدة البيانات مفتوحة في نافذة أخرى'));
    });
  }
  return dbPromise;
}

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

/** Run work in a single durable transaction; resolves only once committed. */
async function run<T>(
  stores: string[],
  mode: IDBTransactionMode,
  fn: (tx: IDBTransaction) => Promise<T> | T,
): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = mode === 'readwrite'
      ? db.transaction(stores, mode, { durability: 'strict' })
      : db.transaction(stores, mode);
    let result: T;
    let failed = false;
    Promise.resolve()
      .then(() => fn(tx))
      .then(
        (v) => { result = v; },
        (e) => {
          failed = true;
          try { tx.abort(); } catch { /* already finished */ }
          reject(e);
        },
      );
    tx.oncomplete = () => { if (!failed) resolve(result); };
    tx.onerror = () => { if (!failed) reject(tx.error ?? new Error('فشل حفظ البيانات')); };
    tx.onabort = () => { if (!failed) reject(tx.error ?? new Error('أُلغيت عملية الحفظ')); };
  });
}

/* ---------- change notification ---------- */
const listeners = new Set<() => void>();
export function onLibraryChange(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
function emit() { listeners.forEach((l) => l()); }

export const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

/* ---------- docs ---------- */
export async function listDocs(): Promise<DocMeta[]> {
  return run(['docs'], 'readonly', (tx) => req(tx.objectStore('docs').getAll() as IDBRequest<DocMeta[]>));
}
export async function getDoc(id: string): Promise<DocMeta | undefined> {
  return run(['docs'], 'readonly', (tx) => req(tx.objectStore('docs').get(id) as IDBRequest<DocMeta | undefined>));
}
export async function createDoc(meta: DocMeta, blob?: Blob, initial?: Array<[string, AnnObj[]]>) {
  await run(['docs', 'blobs', 'annotations'], 'readwrite', async (tx) => {
    await req(tx.objectStore('docs').put(meta));
    if (blob) await req(tx.objectStore('blobs').put(blob, meta.id));
    for (const [k, objs] of initial ?? []) {
      await req(tx.objectStore('annotations').put({ objects: objs, updatedAt: Date.now() }, k));
    }
  });
  emit();
}
export async function updateDoc(id: string, patch: Partial<DocMeta>, silent = false) {
  await run(['docs'], 'readwrite', async (tx) => {
    const store = tx.objectStore('docs');
    const cur = (await req(store.get(id))) as DocMeta | undefined;
    if (!cur) throw new Error('الملف غير موجود');
    await req(store.put({ ...cur, ...patch }));
  });
  if (!silent) emit();
}
export async function deleteDoc(id: string) {
  await run(['docs', 'blobs', 'annotations'], 'readwrite', async (tx) => {
    await req(tx.objectStore('docs').delete(id));
    await req(tx.objectStore('blobs').delete(id));
    await req(tx.objectStore('annotations').delete(IDBKeyRange.bound(`${id}::`, `${id}::\uffff`)));
  });
  emit();
}
export async function getBlob(id: string): Promise<Blob | undefined> {
  return run(['blobs'], 'readonly', (tx) => req(tx.objectStore('blobs').get(id) as IDBRequest<Blob | undefined>));
}

/* ---------- folders ---------- */
export async function listFolders(): Promise<Folder[]> {
  return run(['folders'], 'readonly', (tx) => req(tx.objectStore('folders').getAll() as IDBRequest<Folder[]>));
}
export async function putFolder(f: Folder) {
  await run(['folders'], 'readwrite', (tx) => req(tx.objectStore('folders').put(f)));
  emit();
}
/** Removes the folder; its files return to the library root (never deleted). */
export async function deleteFolder(id: string) {
  await run(['folders', 'docs'], 'readwrite', async (tx) => {
    await req(tx.objectStore('folders').delete(id));
    const docs = tx.objectStore('docs');
    const all = (await req(docs.getAll())) as DocMeta[];
    for (const d of all) if (d.folderId === id) await req(docs.put({ ...d, folderId: null }));
  });
  emit();
}

/* ---------- annotations ---------- */
export const annKey = (docId: string, layer: Layer, page: number) => `${docId}::${layer}::${page}`;

export async function getAnnotations(key: string): Promise<AnnObj[]> {
  const v = await run(['annotations'], 'readonly', (tx) =>
    req(tx.objectStore('annotations').get(key) as IDBRequest<{ objects: AnnObj[] } | undefined>));
  return v?.objects ?? [];
}

/** Writes several page layers + touches doc.updatedAt atomically. */
export async function saveAnnotationBatch(docId: string, entries: Array<[string, AnnObj[]]>) {
  const now = Date.now();
  await run(['annotations', 'docs'], 'readwrite', async (tx) => {
    const store = tx.objectStore('annotations');
    for (const [k, objs] of entries) {
      if (!k.startsWith(`${docId}::`)) throw new Error('مفتاح تعليقات غير صالح');
      if (objs.length === 0) await req(store.delete(k));
      else await req(store.put({ objects: objs, updatedAt: now }, k));
    }
    const docs = tx.objectStore('docs');
    const cur = (await req(docs.get(docId))) as DocMeta | undefined;
    if (cur) await req(docs.put({ ...cur, updatedAt: now }));
  });
}

export async function clearAllData() {
  await run(['docs', 'blobs', 'annotations', 'folders'], 'readwrite', async (tx) => {
    for (const s of ['docs', 'blobs', 'annotations', 'folders']) await req(tx.objectStore(s).clear());
  });
  emit();
}

export async function storageEstimate(): Promise<{ usage: number; quota: number; persisted: boolean } | null> {
  if (!navigator.storage?.estimate) return null;
  const e = await navigator.storage.estimate();
  const persisted = navigator.storage.persisted ? await navigator.storage.persisted() : false;
  return { usage: e.usage ?? 0, quota: e.quota ?? 0, persisted };
}
export async function requestPersistence(): Promise<boolean> {
  if (!navigator.storage?.persist) return false;
  return navigator.storage.persist();
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

/**
 * Deleted-document recovery ("trash").
 *
 * Everything here lives in its own IndexedDB database. The library schema is
 * untouched, no migration runs, and nothing is removed from the library until
 * the snapshot has been written. Restoring puts the same record, bytes and
 * annotations back through the normal db.ts paths.
 */

export interface TrashBlob {
  type: string;
  /** base64 of the original file bytes. */
  data: string;
}

export interface TrashEntry {
  id: string;
  docId: string;
  title: string;
  kind: string;
  deletedAt: number;
  byteSize: number;
  /** The DocMeta record exactly as it was stored. */
  doc: unknown;
  blob?: TrashBlob;
  annotations: Array<{ key: string; value: unknown }>;
}

export interface DeletedDocumentInput {
  doc: { id: string; title?: string; kind?: string };
  blob?: { type: string; data: string };
  annotations: Array<{ key: string; value: unknown }>;
}

const TRASH_DB_NAME = 'abu-el-wafa-trash';
const TRASH_STORE = 'items';
/** Newest entries kept; older ones are dropped once the caps are exceeded. */
export const TRASH_ENTRY_LIMIT = 20;
export const TRASH_BYTE_LIMIT = 250 * 1024 * 1024;

let trashDbPromise: Promise<IDBDatabase | null> | null = null;

function openTrashDb(): Promise<IDBDatabase | null> {
  if (!trashDbPromise) {
    trashDbPromise = new Promise<IDBDatabase | null>((resolve) => {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      const request = indexedDB.open(TRASH_DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(TRASH_STORE)) {
          const store = db.createObjectStore(TRASH_STORE, { keyPath: 'id' });
          store.createIndex('deletedAt', 'deletedAt');
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => db.close();
        resolve(db);
      };
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    });
  }
  return trashDbPromise;
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('تعذر حفظ سلة المحذوفات'));
    tx.onabort = () => reject(tx.error ?? new Error('أُلغيت عملية سلة المحذوفات'));
  });
}

function newEntryId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Keeps the newest entries within the count and size caps. */
async function pruneTrash(db: IDBDatabase) {
  const tx = db.transaction(TRASH_STORE, 'readwrite');
  const store = tx.objectStore(TRASH_STORE);
  const all = await requestToPromise(store.getAll() as IDBRequest<TrashEntry[]>);
  const ordered = [...all].sort((a, b) => b.deletedAt - a.deletedAt);
  let bytes = 0;
  const keep: string[] = [];
  ordered.forEach((entry, index) => {
    bytes += entry.byteSize || 0;
    if (index === 0 || (keep.length < TRASH_ENTRY_LIMIT && bytes <= TRASH_BYTE_LIMIT)) keep.push(entry.id);
  });
  const keepSet = new Set(keep);
  for (const entry of ordered) {
    if (!keepSet.has(entry.id)) store.delete(entry.id);
  }
  await transactionDone(tx);
}

/**
 * Stores a copy of a document that is about to be deleted.
 * Returns null when trash storage is unavailable; the caller still deletes.
 */
export async function saveDeletedDocument(input: DeletedDocumentInput): Promise<TrashEntry | null> {
  const db = await openTrashDb();
  if (!db) return null;
  const entry: TrashEntry = {
    id: newEntryId(),
    docId: input.doc.id,
    title: input.doc.title ?? input.doc.id,
    kind: input.doc.kind ?? 'pdf',
    deletedAt: Date.now(),
    byteSize: input.blob ? Math.floor((input.blob.data.length * 3) / 4) : 0,
    doc: input.doc,
    ...(input.blob ? { blob: input.blob } : {}),
    annotations: input.annotations,
  };
  const tx = db.transaction(TRASH_STORE, 'readwrite');
  tx.objectStore(TRASH_STORE).put(entry);
  await transactionDone(tx);
  await pruneTrash(db).catch(() => {});
  return entry;
}

/** Newest first. */
export async function listTrashEntries(): Promise<TrashEntry[]> {
  const db = await openTrashDb();
  if (!db) return [];
  const tx = db.transaction(TRASH_STORE, 'readonly');
  const all = await requestToPromise(tx.objectStore(TRASH_STORE).getAll() as IDBRequest<TrashEntry[]>);
  return all.sort((a, b) => b.deletedAt - a.deletedAt);
}

export async function getTrashEntry(id: string): Promise<TrashEntry | undefined> {
  const db = await openTrashDb();
  if (!db) return undefined;
  const tx = db.transaction(TRASH_STORE, 'readonly');
  return requestToPromise(tx.objectStore(TRASH_STORE).get(id) as IDBRequest<TrashEntry | undefined>);
}

export async function removeTrashEntry(id: string): Promise<void> {
  const db = await openTrashDb();
  if (!db) return;
  const tx = db.transaction(TRASH_STORE, 'readwrite');
  tx.objectStore(TRASH_STORE).delete(id);
  await transactionDone(tx);
}

export async function clearTrash(): Promise<void> {
  const db = await openTrashDb();
  if (!db) return;
  const tx = db.transaction(TRASH_STORE, 'readwrite');
  tx.objectStore(TRASH_STORE).clear();
  await transactionDone(tx);
}

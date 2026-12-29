/**
 * Local persistence layer (IndexedDB only). No network, no cloud.
 * Kept framework-free so it can later be swapped for a Tauri filesystem
 * adapter behind the same function signatures.
 */
import type { AnnObj } from './annotations';
import { logAuditEvent } from './audit-log';
import { clearTrash, getTrashEntry, removeTrashEntry, saveDeletedDocument } from './trash';
import { decryptBackupText, encryptBackupText, isEncryptedBackupEnvelope } from './backup-crypto';
import { invalidatePdfCaches } from './pdf-cache-events';
import { normalizeDictionaryTerm } from './dictionary-text';

export type DocKind = 'pdf' | 'note' | 'pptx';
export type PaperStyle = 'plain' | 'lined' | 'grid';

export interface DocMeta {
  id: string;
  /** Stable identity for the current source bytes; changes only when a PDF blob is replaced. */
  contentVersion?: string;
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
  /** A local image imported as a single-page annotation workspace. */
  imageNote?: boolean;
  /** Marks a local copy opened from the scientific library, without changing its source entry. */
  scientificDiagramEditor?: 'raster' | 'vector';
  /** Stored PPTX page geometry in the viewer's logical coordinate space. */
  pageWidth?: number;
  pageHeight?: number;
}

export interface Folder {
  id: string;
  name: string;
  createdAt: number;
  /** Missing on older records; normalized to null when loaded. */
  parentId?: string | null;
}

export type Layer = 'page' | 'board';

export interface LocalDictionaryEntry {
  id: string;
  source: string;
  sourceLanguage: 'ar' | 'en';
  meanings: string[];
  favorite: boolean;
  updatedAt: number;
}

export interface TranslatorHistoryItem {
  id: string;
  query: string;
  createdAt: number;
  source: 'pdf-text' | 'ocr' | 'manual';
}

interface StoredLocalDictionaryEntry extends LocalDictionaryEntry {
  sourceNormalized: string;
  meaningsNormalized: string[];
}

const DB_NAME = 'abu-el-wafa-studio';
const THEME_WALLPAPER_KEY = 'aew:theme-wallpaper:';
const STARTUP_PORTRAIT_KEY = 'aew:startup-splash:portrait';
const STARTUP_BACKGROUND_KEY = 'aew:startup-splash:background';
const ADVICE_IMAGE_BLOB_PREFIX = 'aew:advice-image:';
const STICKER_IMAGE_BLOB_PREFIX = 'aew:sticker-image:';
export type ThemeWallpaper = 'dark' | 'light';
let dbPromise: Promise<IDBDatabase> | null = null;
let cachedDb: IDBDatabase | null = null;

/**
 * Drop the cached connection so the next request opens a fresh one.
 * Never deletes, recreates or clears stored data; only forgets the handle.
 */
export function resetDbConnection() {
  dbPromise = null;
  cachedDb = null;
}

/** Forget a connection once the browser has closed it, so later work reopens. */
function dropConnection(db: IDBDatabase) {
  if (cachedDb !== db) return;
  resetDbConnection();
}

/** Raised when the cached connection was closed before a transaction could start. */
class ClosedConnectionError extends Error {
  constructor() {
    super('قاعدة البيانات المحلية أُعيد فتحها');
    this.name = 'ClosedConnectionError';
  }
}

export function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    let pending: Promise<IDBDatabase>;
    pending = openLatestDatabaseWithRequiredStores().catch((error: unknown) => {
      if (dbPromise === pending) dbPromise = null;
      throw error;
    });
    dbPromise = pending;
  }
  return dbPromise;
}

const REQUIRED_STORES = ['docs', 'folders', 'blobs', 'annotations', 'dictionaryEntries', 'dictionaryHistory'] as const;

function ensureDatabaseStores(db: IDBDatabase, transaction: IDBTransaction) {
  if (!db.objectStoreNames.contains('docs')) db.createObjectStore('docs', { keyPath: 'id' });
  if (!db.objectStoreNames.contains('folders')) db.createObjectStore('folders', { keyPath: 'id' });
  if (!db.objectStoreNames.contains('blobs')) db.createObjectStore('blobs');
  if (!db.objectStoreNames.contains('annotations')) db.createObjectStore('annotations');
  const entries = db.objectStoreNames.contains('dictionaryEntries')
    ? transaction.objectStore('dictionaryEntries')
    : db.createObjectStore('dictionaryEntries', { keyPath: 'id' });
  if (!entries.indexNames.contains('sourceNormalized')) entries.createIndex('sourceNormalized', 'sourceNormalized');
  if (!entries.indexNames.contains('meaningsNormalized')) entries.createIndex('meaningsNormalized', 'meaningsNormalized', { multiEntry: true });
  if (!entries.indexNames.contains('favorite')) entries.createIndex('favorite', 'favorite');
  if (!entries.indexNames.contains('updatedAt')) entries.createIndex('updatedAt', 'updatedAt');
  const history = db.objectStoreNames.contains('dictionaryHistory')
    ? transaction.objectStore('dictionaryHistory')
    : db.createObjectStore('dictionaryHistory', { keyPath: 'id' });
  if (!history.indexNames.contains('createdAt')) history.createIndex('createdAt', 'createdAt');
}

function attachDatabaseLifecycle(db: IDBDatabase): IDBDatabase {
  cachedDb = db;
  db.onversionchange = () => {
    db.close();
    dropConnection(db);
  };
  db.onclose = () => dropConnection(db);
  return db;
}

function requestDatabase(version?: number): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = version === undefined ? indexedDB.open(DB_NAME) : indexedDB.open(DB_NAME, version);
    let settled = false;
    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      reject(error);
    };
    request.onupgradeneeded = () => ensureDatabaseStores(request.result, request.transaction!);
    request.onsuccess = () => {
      const db = request.result;
      if (settled) {
        db.close();
        return;
      }
      settled = true;
      resolve(db);
    };
    request.onerror = () => fail(request.error ?? new Error('تعذر فتح قاعدة البيانات المحلية'));
    request.onblocked = () => fail(new Error('قاعدة البيانات مفتوحة في نافذة أخرى'));
  });
}

async function openLatestDatabaseWithRequiredStores(retry = 0): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') throw new Error('IndexedDB غير متاح في هذا المتصفح');
  const current = await requestDatabase();
  const missingStore = REQUIRED_STORES.some((name) => !current.objectStoreNames.contains(name));
  let missingIndex = false;
  if (!missingStore) {
    const entries = current.transaction('dictionaryEntries', 'readonly').objectStore('dictionaryEntries');
    const history = current.transaction('dictionaryHistory', 'readonly').objectStore('dictionaryHistory');
    missingIndex = ['sourceNormalized', 'meaningsNormalized', 'favorite', 'updatedAt']
      .some((name) => !entries.indexNames.contains(name))
      || !history.indexNames.contains('createdAt');
  }
  if (!missingStore && !missingIndex) return attachDatabaseLifecycle(current);

  // Preserve the rollback-safe no-version open. If a new store is needed,
  // upgrade from the database's actual version rather than assuming a fixed
  // version that could be older than a database left by a newer app build.
  const nextVersion = current.version + 1;
  current.close();
  try {
    return attachDatabaseLifecycle(await requestDatabase(nextVersion));
  } catch (error) {
    if ((error as { name?: string })?.name === 'VersionError' && retry < 3) {
      return openLatestDatabaseWithRequiredStores(retry + 1);
    }
    throw error;
  }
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
  try {
    return await runOnce(stores, mode, fn);
  } catch (error) {
    // The connection was closed under us (see dropConnection). Nothing ran yet,
    // so reopening once and retrying cannot duplicate a write.
    if (!(error instanceof ClosedConnectionError)) throw error;
    resetDbConnection();
    return runOnce(stores, mode, fn);
  }
}

async function runOnce<T>(
  stores: string[],
  mode: IDBTransactionMode,
  fn: (tx: IDBTransaction) => Promise<T> | T,
): Promise<T> {
  const db = await openDb();
  let tx: IDBTransaction;
  try {
    tx = mode === 'readwrite'
      ? db.transaction(stores, mode, { durability: 'strict' })
      : db.transaction(stores, mode);
  } catch (error) {
    // "The database connection is closing": the handle was closed while the
    // request waited. Forget it so the caller can reopen and retry.
    dropConnection(db);
    throw new ClosedConnectionError();
  }
  return new Promise<T>((resolve, reject) => {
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
    tx.oncomplete = () => {
      if (mode === 'readwrite') ensurePersistentStorage();
      if (!failed) resolve(result);
    };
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

function unpackStoredDictionaryEntry(value: StoredLocalDictionaryEntry): LocalDictionaryEntry {
  return {
    id: value.id,
    source: value.source,
    sourceLanguage: value.sourceLanguage,
    meanings: Array.isArray(value.meanings) ? value.meanings : [],
    favorite: value.favorite === true,
    updatedAt: Number.isFinite(value.updatedAt) ? value.updatedAt : 0,
  };
}

export async function listDictionaryEntries(): Promise<LocalDictionaryEntry[]> {
  const stored = await run(['dictionaryEntries'], 'readonly', (tx) =>
    req(tx.objectStore('dictionaryEntries').getAll() as IDBRequest<StoredLocalDictionaryEntry[]>),
  );
  return stored.map(unpackStoredDictionaryEntry)
    .sort((a, b) => b.updatedAt - a.updatedAt || a.source.localeCompare(b.source));
}

export async function searchLocalDictionaryEntries(query: string): Promise<LocalDictionaryEntry[]> {
  const normalizedQuery = normalizeDictionaryTerm(query);
  if (!normalizedQuery) return [];
  return run(['dictionaryEntries'], 'readonly', async (tx) => {
    const store = tx.objectStore('dictionaryEntries');
    const allRequest = req(store.getAll() as IDBRequest<StoredLocalDictionaryEntry[]>);
    const exactSourceRequest = req(
      store.index('sourceNormalized').getAll(normalizedQuery) as IDBRequest<StoredLocalDictionaryEntry[]>,
    );
    const exactMeaningRequest = req(
      store.index('meaningsNormalized').getAll(normalizedQuery) as IDBRequest<StoredLocalDictionaryEntry[]>,
    );
    const [all, exactSource, exactMeaning] = await Promise.all([allRequest, exactSourceRequest, exactMeaningRequest]);
    const indexedIds = new Set([...exactSource, ...exactMeaning].map((entry) => entry.id));
    const matches = new Map<string, LocalDictionaryEntry>();
    for (const raw of all) {
      const entry = unpackStoredDictionaryEntry(raw);
      const sourceMatch = normalizeDictionaryTerm(entry.source).includes(normalizedQuery);
      const meaningMatch = entry.meanings.some((meaning) => normalizeDictionaryTerm(meaning).includes(normalizedQuery));
      if (sourceMatch) {
        matches.set(entry.id, entry);
      } else if (meaningMatch) {
        const target = entry.meanings.find((meaning) => normalizeDictionaryTerm(meaning).includes(normalizedQuery))!;
        const reverse: LocalDictionaryEntry = {
          ...entry,
          source: target,
          sourceLanguage: /[\u0600-\u06ff]/u.test(target) ? 'ar' : 'en',
          meanings: [entry.source],
        };
        matches.set(entry.id, reverse);
      }
      // Exact-index hits remain included even if older rows lack a normalized
      // index value from a prior schema.
      if (!matches.has(entry.id) && indexedIds.has(entry.id)) matches.set(entry.id, entry);
    }
    return [...matches.values()].sort((a, b) => b.updatedAt - a.updatedAt);
  });
}

export async function putDictionaryEntry(entry: LocalDictionaryEntry): Promise<void> {
  const source = entry.source.trim();
  const meanings = entry.meanings.map((meaning) => meaning.trim()).filter(Boolean);
  if (!source || meanings.length === 0 || (entry.sourceLanguage !== 'ar' && entry.sourceLanguage !== 'en')) {
    throw new Error('أدخل كلمة أو عبارة ومعنى واحدًا على الأقل');
  }
  const normalized: StoredLocalDictionaryEntry = {
    ...entry,
    source,
    meanings,
    favorite: entry.favorite === true,
    updatedAt: Number.isFinite(entry.updatedAt) && entry.updatedAt > 0 ? entry.updatedAt : Date.now(),
    sourceNormalized: normalizeDictionaryTerm(source),
    meaningsNormalized: meanings.map(normalizeDictionaryTerm).filter(Boolean),
  };
  await run(['dictionaryEntries'], 'readwrite', (tx) =>
    req(tx.objectStore('dictionaryEntries').put(normalized)),
  );
}

export async function deleteDictionaryEntry(id: string): Promise<void> {
  await run(['dictionaryEntries'], 'readwrite', (tx) => req(tx.objectStore('dictionaryEntries').delete(id)));
}

export async function listTranslatorHistory(): Promise<TranslatorHistoryItem[]> {
  const history = await run(['dictionaryHistory'], 'readonly', (tx) =>
    req(tx.objectStore('dictionaryHistory').getAll() as IDBRequest<TranslatorHistoryItem[]>),
  );
  return history.sort((a, b) => b.createdAt - a.createdAt).slice(0, 100);
}

export async function addTranslatorHistory(query: string, source: TranslatorHistoryItem['source']): Promise<void> {
  const cleaned = query.trim();
  const normalized = normalizeDictionaryTerm(cleaned);
  if (!cleaned || !normalized) return;
  const item: TranslatorHistoryItem = {
    id: `lookup:${source}:${encodeURIComponent(normalized)}`,
    query: cleaned,
    createdAt: Date.now(),
    source,
  };
  await run(['dictionaryHistory'], 'readwrite', async (tx) => {
    const store = tx.objectStore('dictionaryHistory');
    const existing = await req(store.getAll() as IDBRequest<TranslatorHistoryItem[]>);
    await req(store.put(item));
    const stale = [...existing, item]
      .filter((entry) => entry.id !== item.id)
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(99);
    for (const oldItem of stale) await req(store.delete(oldItem.id));
  });
}

/* ---------- docs ---------- */
export async function listDocs(): Promise<DocMeta[]> {
  const docs = await run(['docs'], 'readonly', (tx) =>
    req(tx.objectStore('docs').getAll() as IDBRequest<DocMeta[]>));
  if (!docs.some((doc) => doc.kind === 'pdf'
    && !(typeof doc.contentVersion === 'string' && doc.contentVersion.trim()))) return docs;
  return run(['docs'], 'readwrite', async (tx) => {
    const store = tx.objectStore('docs');
    const latestDocs = await req(store.getAll() as IDBRequest<DocMeta[]>);
    return Promise.all(latestDocs.map(async (doc) => {
      if (doc.kind !== 'pdf' || (typeof doc.contentVersion === 'string' && doc.contentVersion.trim())) return doc;
      const versioned = { ...doc, contentVersion: uid() };
      await req(store.put(versioned));
      return versioned;
    }));
  });
}
export async function getDoc(id: string): Promise<DocMeta | undefined> {
  const doc = await run(['docs'], 'readonly', (tx) =>
    req(tx.objectStore('docs').get(id) as IDBRequest<DocMeta | undefined>));
  if (!doc || doc.kind !== 'pdf' || (typeof doc.contentVersion === 'string' && doc.contentVersion.trim())) return doc;
  return run(['docs'], 'readwrite', async (tx) => {
    const store = tx.objectStore('docs');
    const latest = await req(store.get(id) as IDBRequest<DocMeta | undefined>);
    if (!latest || latest.kind !== 'pdf'
      || (typeof latest.contentVersion === 'string' && latest.contentVersion.trim())) return latest;
    const versioned = { ...latest, contentVersion: uid() };
    await req(store.put(versioned));
    return versioned;
  });
}
export async function createDoc(meta: DocMeta, blob?: Blob, initial?: Array<[string, AnnObj[]]>) {
  await run(['docs', 'blobs', 'annotations'], 'readwrite', async (tx) => {
    const docs = tx.objectStore('docs');
    const previousMeta = meta.kind === 'pdf' && !blob
      ? await req(docs.get(meta.id) as IDBRequest<DocMeta | undefined>)
      : undefined;
    const storedMeta = meta.kind === 'pdf'
      ? { ...meta, contentVersion: blob ? uid() : meta.contentVersion || previousMeta?.contentVersion || uid() }
      : meta;
    await req(docs.put(storedMeta));
    if (blob) await req(tx.objectStore('blobs').put(blob, meta.id));
    for (const [k, objs] of initial ?? []) {
      await req(tx.objectStore('annotations').put({ objects: objs, updatedAt: Date.now() }, k));
    }
  });
  if (blob) invalidatePdfCaches(meta.id);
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
/**
 * Deletes a document after snapshotting it into the separate trash database.
 * The snapshot is best-effort: if trash storage is unavailable the delete still
 * happens, exactly as before this feature existed.
 */
export async function deleteDoc(id: string) {
  const snapshot = await run(['docs', 'blobs', 'annotations'], 'readonly', async (tx) => {
    const doc = (await req(tx.objectStore('docs').get(id))) as DocMeta | undefined;
    const blob = (await req(tx.objectStore('blobs').get(id))) as Blob | undefined;
    const keys = await req(tx.objectStore('annotations').getAllKeys(IDBKeyRange.bound(`${id}::`, `${id}::\uffff`)));
    const values = await Promise.all(keys.map((key) => req(tx.objectStore('annotations').get(key))));
    return { doc, blob, annotations: keys.map((key, index) => ({ key: String(key), value: values[index] })) };
  });
  let trashed = false;
  if (snapshot.doc) {
    try {
      const payload = snapshot.blob
        ? { type: snapshot.blob.type, data: await blobToBase64(snapshot.blob) }
        : undefined;
      trashed = (await saveDeletedDocument({ doc: snapshot.doc, blob: payload, annotations: snapshot.annotations })) !== null;
    } catch {
      trashed = false;
    }
  }
  await run(['docs', 'blobs', 'annotations'], 'readwrite', async (tx) => {
    await req(tx.objectStore('docs').delete(id));
    await req(tx.objectStore('blobs').delete(id));
    await req(tx.objectStore('annotations').delete(IDBKeyRange.bound(`${id}::`, `${id}::\uffff`)));
  });
  invalidatePdfCaches(id);
  emit();
  await logAuditEvent('document.delete', snapshot.doc
    ? { docId: id, title: snapshot.doc.title, trash: trashed }
    : { docId: id, trash: false });
}

/** Puts a trashed document back with its original record, bytes and annotations. */
export async function restoreDeletedDocument(trashId: string): Promise<void> {
  const entry = await getTrashEntry(trashId);
  if (!entry) throw new Error('العنصر غير موجود في سلة المحذوفات');
  if (await getDoc(entry.docId)) throw new Error('يوجد مستند بالمعرّف نفسه في المكتبة');
  const meta = entry.doc as DocMeta;
  const blob = entry.blob
    ? new Blob([Uint8Array.from(atob(entry.blob.data), (char) => char.charCodeAt(0))], { type: entry.blob.type })
    : undefined;
  await createDoc(meta, blob);
  // Restore the annotation records verbatim so ink strokes, page/board layers and
  // any recovery records come back exactly as they were stored.
  if (entry.annotations.length) {
    await run(['annotations'], 'readwrite', async (tx) => {
      const store = tx.objectStore('annotations');
      for (const { key, value } of entry.annotations) await req(store.put(value, key));
    });
  }
  await removeTrashEntry(trashId);
  await logAuditEvent('document.restore', { docId: entry.docId, title: entry.title });
}
export async function getBlob(id: string): Promise<Blob | undefined> {
  return run(['blobs'], 'readonly', (tx) => req(tx.objectStore('blobs').get(id) as IDBRequest<Blob | undefined>));
}
export async function putBlob(id: string, blob: Blob): Promise<void> {
  await run(['blobs'], 'readwrite', (tx) => req(tx.objectStore('blobs').put(blob, id)));
}
export async function deleteBlob(id: string): Promise<void> {
  await run(['blobs'], 'readwrite', (tx) => req(tx.objectStore('blobs').delete(id)));
}
export async function getThemeWallpaper(theme: ThemeWallpaper): Promise<Blob | undefined> {
  return getBlob(`${THEME_WALLPAPER_KEY}${theme}`);
}
export async function saveThemeWallpaper(theme: ThemeWallpaper, blob: Blob): Promise<void> {
  await run(['blobs'], 'readwrite', (tx) => req(tx.objectStore('blobs').put(blob, `${THEME_WALLPAPER_KEY}${theme}`)));
}
export async function deleteThemeWallpaper(theme: ThemeWallpaper): Promise<void> {
  await run(['blobs'], 'readwrite', (tx) => req(tx.objectStore('blobs').delete(`${THEME_WALLPAPER_KEY}${theme}`)));
}
export async function getStartupPortrait(): Promise<Blob | undefined> {
  return getBlob(STARTUP_PORTRAIT_KEY);
}
export async function saveStartupPortrait(blob: Blob): Promise<void> {
  await run(['blobs'], 'readwrite', (tx) => req(tx.objectStore('blobs').put(blob, STARTUP_PORTRAIT_KEY)));
}
export async function deleteStartupPortrait(): Promise<void> {
  await run(['blobs'], 'readwrite', (tx) => req(tx.objectStore('blobs').delete(STARTUP_PORTRAIT_KEY)));
}
export async function getStartupBackground(): Promise<Blob | undefined> {
  return getBlob(STARTUP_BACKGROUND_KEY);
}
export async function saveStartupBackground(blob: Blob): Promise<void> {
  await run(['blobs'], 'readwrite', (tx) => req(tx.objectStore('blobs').put(blob, STARTUP_BACKGROUND_KEY)));
}
export async function deleteStartupBackground(): Promise<void> {
  await run(['blobs'], 'readwrite', (tx) => req(tx.objectStore('blobs').delete(STARTUP_BACKGROUND_KEY)));
}

/* ---------- folders ---------- */
function normalizeFolder(folder: Folder): Folder {
  const normalized = { ...folder, name: folder.name.trim(), parentId: folder.parentId ?? null };
  if (!normalized.name) throw new Error('اسم المجلد مطلوب');
  return normalized;
}

async function validateFolderParent(store: IDBObjectStore, folder: Folder) {
  const all = (await req(store.getAll())) as Folder[];
  if (folder.parentId === folder.id) throw new Error('لا يمكن وضع المجلد داخل نفسه');
  let parentId = folder.parentId ?? null;
  const visited = new Set([folder.id]);
  while (parentId) {
    if (visited.has(parentId)) throw new Error('لا يمكن إنشاء حلقة في ترتيب المجلدات');
    visited.add(parentId);
    const parent = all.find((entry) => entry.id === parentId);
    if (!parent) throw new Error('المجلد الأب غير موجود');
    parentId = parent.parentId ?? null;
  }
}

export async function listFolders(): Promise<Folder[]> {
  const folders = await run(['folders'], 'readonly', (tx) => req(tx.objectStore('folders').getAll() as IDBRequest<Folder[]>));
  return folders.map((folder) => ({ ...folder, parentId: folder.parentId ?? null }));
}
export async function putFolder(f: Folder) {
  const folder = normalizeFolder(f);
  await run(['folders'], 'readwrite', async (tx) => {
    const store = tx.objectStore('folders');
    await validateFolderParent(store, folder);
    await req(store.put(folder));
  });
  emit();
}

/** Creates a virtual folder and assigns documents atomically; blobs and annotations are untouched. */
export async function createFolderWithDocs(folderInput: Folder, docIds: string[]) {
  const folder = normalizeFolder(folderInput);
  await run(['folders', 'docs'], 'readwrite', async (tx) => {
    const folders = tx.objectStore('folders');
    const docs = tx.objectStore('docs');
    await validateFolderParent(folders, folder);
    const ids = [...new Set(docIds)];
    const records = await Promise.all(ids.map((id) => req(docs.get(id) as IDBRequest<DocMeta | undefined>)));
    if (records.some((doc) => !doc)) throw new Error('أحد الملفات لم يعد موجوداً في المكتبة');
    await req(folders.put(folder));
    for (const doc of records) {
      if (doc) await req(docs.put({ ...doc, folderId: folder.id }));
    }
  });
  emit();
  return folder;
}
/** Removes only the folder and reparents its contents one level up. */
export async function deleteFolder(id: string) {
  await run(['folders', 'docs'], 'readwrite', async (tx) => {
    const folders = tx.objectStore('folders');
    const current = (await req(folders.get(id))) as Folder | undefined;
    const parentId = current?.parentId ?? null;
    await req(folders.delete(id));
    const allFolders = (await req(folders.getAll())) as Folder[];
    for (const folder of allFolders) {
      if (folder.parentId === id) await req(folders.put({ ...folder, parentId }));
    }
    const docs = tx.objectStore('docs');
    const all = (await req(docs.getAll())) as DocMeta[];
    for (const d of all) if (d.folderId === id) await req(docs.put({ ...d, folderId: parentId }));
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

/** Returns only stored annotation page numbers, without loading annotation payloads. */
export async function listAnnotationPageNumbers(docId: string, layer: Layer): Promise<number[]> {
  const prefix = `${docId}::${layer}::`;
  const keys = await run(['annotations'], 'readonly', (tx) =>
    req(tx.objectStore('annotations').getAllKeys(IDBKeyRange.bound(prefix, `${prefix}\uffff`))));
  return keys.flatMap((key) => {
    const suffix = String(key).slice(prefix.length);
    return /^\d+$/.test(suffix) && Number(suffix) > 0 ? [Number(suffix)] : [];
  }).sort((a, b) => a - b);
}

/** Everything an automatic local snapshot needs, without stored file bytes. */
export async function readAutoBackupSource(): Promise<{
  docs: DocMeta[];
  folders: Folder[];
  annotations: Array<{ key: string; value: { objects: AnnObj[]; updatedAt: number } }>;
}> {
  return await run(['docs', 'folders', 'annotations'], 'readonly', async (tx) => {
    const docs = await req(tx.objectStore('docs').getAll() as IDBRequest<DocMeta[]>);
    const folders = await req(tx.objectStore('folders').getAll() as IDBRequest<Folder[]>);
    const annStore = tx.objectStore('annotations');
    const annKeys = await req(annStore.getAllKeys());
    const annValues = await req(annStore.getAll() as IDBRequest<Array<{ objects: AnnObj[]; updatedAt: number }>>);
    return {
      docs,
      folders,
      annotations: annKeys.map((key, index) => ({ key: String(key), value: annValues[index] })),
    };
  });
}

/** One document with its bytes and every stored annotation or board page key. */
export async function readLessonSource(docId: string): Promise<{
  doc: DocMeta;
  blob: Blob | undefined;
  annotations: Array<{ key: string; value: { objects: AnnObj[]; updatedAt: number } }>;
} | null> {
  return await run(['docs', 'blobs', 'annotations'], 'readonly', async (tx) => {
    const doc = (await req(tx.objectStore('docs').get(docId))) as DocMeta | undefined;
    if (!doc) return null;
    const blob = (await req(tx.objectStore('blobs').get(docId))) as Blob | undefined;
    const store = tx.objectStore('annotations');
    const range = IDBKeyRange.bound(`${docId}::`, `${docId}::\uffff`);
    const keys = await req(store.getAllKeys(range));
    const values = await req(store.getAll(range) as IDBRequest<Array<{ objects: AnnObj[]; updatedAt: number }>>);
    return {
      doc,
      blob: blob instanceof Blob ? blob : undefined,
      annotations: keys.map((key, index) => ({ key: String(key), value: values[index] })),
    };
  });
}

/**
 * Adds one lesson. With `replaceExisting` the lesson's own annotation keys are cleared first;
 * nothing outside this document id is ever touched.
 */
export async function writeLessonRecords(input: {
  meta: DocMeta;
  blob?: Blob;
  annotations: Array<{ key: string; value: { objects: AnnObj[]; updatedAt: number } }>;
  replaceExisting: boolean;
}): Promise<void> {
  const { meta } = input;
  await run(['docs', 'blobs', 'annotations'], 'readwrite', async (tx) => {
    const docs = tx.objectStore('docs');
    const previousMeta = await req(docs.get(meta.id) as IDBRequest<DocMeta | undefined>);
    const storedMeta = meta.kind === 'pdf'
      ? {
        ...meta,
        contentVersion: input.blob
          ? uid()
          : meta.contentVersion || previousMeta?.contentVersion || uid(),
      }
      : meta;
    const annStore = tx.objectStore('annotations');
    if (input.replaceExisting) {
      const range = IDBKeyRange.bound(`${meta.id}::`, `${meta.id}::\uffff`);
      const old = await req(annStore.getAllKeys(range));
      for (const key of old) {
        if (String(key).includes('::recycle::')) continue;
        await req(annStore.delete(key));
      }
    }
    await req(docs.put(storedMeta));
    if (input.blob) await req(tx.objectStore('blobs').put(input.blob, meta.id));
    for (const entry of input.annotations) {
      if (!entry.key.startsWith(`${meta.id}::`)) throw new Error('مفتاح تعليقات غير صالح');
      await req(annStore.put(entry.value, entry.key));
    }
  });
  if (input.blob) invalidatePdfCaches(meta.id);
  emit();
}

export const lessonBlobToBase64 = (blob: Blob) => blobToBase64(blob);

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

/** Atomically appends annotation objects by ID without replacing page records or unknown fields. */
export async function mergeAnnotationBatch(docId: string, entries: Array<[string, AnnObj[]]>): Promise<Array<[string, AnnObj[]]>> {
  const now = Date.now();
  const saved: Array<[string, AnnObj[]]> = [];
  await run(['annotations', 'docs'], 'readwrite', async (tx) => {
    const store = tx.objectStore('annotations');
    for (const [key, additions] of entries) {
      if (!key.startsWith(`${docId}::`)) throw new Error('مفتاح تعليقات غير صالح');
      const record = await req(store.get(key) as IDBRequest<({ objects?: AnnObj[]; updatedAt?: number } & Record<string, unknown>) | undefined>);
      if (record && !Array.isArray(record.objects)) throw new Error('سجل التعليقات المحفوظ غير صالح');
      if (!Array.isArray(additions)) throw new Error('دفعة التعليقات غير صالحة');
      const existing = record?.objects ?? [];
      const knownIds = new Set(existing.map((object) => object.id));
      const merged = [...existing];
      for (const object of additions) {
        if (!object || typeof object.id !== 'string' || !object.id) throw new Error('تعليق جديد بلا معرّف صالح');
        if (knownIds.has(object.id)) continue;
        merged.push(object);
        knownIds.add(object.id);
      }
      await req(store.put({ ...record, objects: merged, updatedAt: now }, key));
      saved.push([key, merged]);
    }
    const docs = tx.objectStore('docs');
    const current = (await req(docs.get(docId))) as DocMeta | undefined;
    if (current) await req(docs.put({ ...current, updatedAt: now }));
  });
  emit();
  return saved;
}

export type NativeAnnotationOperation =
  | { operationId: string; kind: 'upsert'; objectId: string; object: AnnObj }
  | { operationId: string; kind: 'delete'; objectId: string };

/** Applies native edits atomically while retaining unrelated objects and unknown record fields. */
export async function applyNativeAnnotationOperations(
  docId: string,
  entries: Array<{ key: string; operations: NativeAnnotationOperation[] }>,
): Promise<Array<[string, AnnObj[]]>> {
  const now = Date.now();
  const saved: Array<[string, AnnObj[]]> = [];
  await run(['annotations', 'docs'], 'readwrite', async (tx) => {
    const store = tx.objectStore('annotations');
    for (const { key, operations } of entries) {
      if (!key.startsWith(`${docId}::`)) throw new Error('مفتاح تعليقات غير صالح');
      if (!Array.isArray(operations)) throw new Error('دفعة تعديل التعليقات غير صالحة');
      const record = await req(store.get(key) as IDBRequest<({ objects?: AnnObj[]; updatedAt?: number } & Record<string, unknown>) | undefined>);
      if (record && !Array.isArray(record.objects)) throw new Error('سجل التعليقات المحفوظ غير صالح');
      const objects = [...(record?.objects ?? [])];
      for (const operation of operations) {
        if (!operation || typeof operation.operationId !== 'string' || !operation.operationId
          || typeof operation.objectId !== 'string' || !operation.objectId) {
          throw new Error('عملية تعديل بلا معرّف صالح');
        }
        const index = objects.findIndex((object) => object.id === operation.objectId);
        if (operation.kind === 'delete') {
          if (index >= 0) {
            const [removed] = objects.splice(index, 1);
            if (removed?.type === 'text' && Array.isArray(removed.handwritingSourceIds)) {
              const restored = new Set(removed.handwritingSourceIds);
              for (let objectIndex = 0; objectIndex < objects.length; objectIndex++) {
                const object = objects[objectIndex];
                if (restored.has(object.id) && object.hidden) objects[objectIndex] = { ...object, hidden: false } as AnnObj;
              }
            }
          }
        } else {
          if (!operation.object || operation.object.id !== operation.objectId) {
            throw new Error('التعليق المعدّل لا يطابق معرّفه');
          }
          if (index >= 0) objects[index] = { ...objects[index], ...operation.object } as AnnObj;
          else objects.push(operation.object);
        }
      }
      await req(store.put({ ...record, objects, updatedAt: now }, key));
      saved.push([key, objects]);
    }
    const docs = tx.objectStore('docs');
    const current = (await req(docs.get(docId))) as DocMeta | undefined;
    if (current) await req(docs.put({ ...current, updatedAt: now }));
  });
  emit();
  return saved;
}

const miniWhiteboardRecordKey = (docId: string) => `${docId}::mini-whiteboard::state`;

/** Mini whiteboard metadata shares the existing local annotation store; no store/version migration is needed. */
export async function readMiniWhiteboardLocalState(docId: string): Promise<unknown> {
  const record = await run(['annotations'], 'readonly', (tx) =>
    req(tx.objectStore('annotations').get(miniWhiteboardRecordKey(docId)) as IDBRequest<{
      kind?: string;
      state?: unknown;
    } | undefined>));
  return record?.kind === 'mini-whiteboard-state' ? record.state : undefined;
}

/** Stores per-document extension metadata under its document prefix so backup and trash restore include it. */
export async function saveMiniWhiteboardLocalState(docId: string, state: unknown): Promise<void> {
  const now = Date.now();
  await run(['annotations', 'docs'], 'readwrite', async (tx) => {
    const docs = tx.objectStore('docs');
    const doc = (await req(docs.get(docId))) as DocMeta | undefined;
    if (!doc) throw new Error('الملف غير موجود');
    await req(tx.objectStore('annotations').put({
      kind: 'mini-whiteboard-state',
      state,
      objects: [],
      updatedAt: now,
    }, miniWhiteboardRecordKey(docId)));
    await req(docs.put({ ...doc, updatedAt: now }));
  });
}

const pptxRecoveryKey = (docId: string) => `${docId}::recycle::pptx-annotations`;
type StoredAnnotation = { objects: AnnObj[]; updatedAt: number };
type RecoverySnapshot = {
  createdAt: number;
  entries: Array<[string, StoredAnnotation]>;
};
type PptxAnnotationRecovery = {
  kind: 'pptx-annotation-recovery';
  snapshots: RecoverySnapshot[];
};
const PRESENTATION_RECOVERY_LIMIT = 3;

export async function hasPresentationAnnotationRecovery(docId: string): Promise<boolean> {
  const record = await run(['annotations'], 'readonly', (tx) =>
    req(tx.objectStore('annotations').get(pptxRecoveryKey(docId)) as IDBRequest<PptxAnnotationRecovery | undefined>));
  return Array.isArray(record?.snapshots) && record.snapshots.length > 0;
}

/**
 * Move all document page and whiteboard annotation layers into a bounded local
 * recovery record before clearing them. The original document blob is untouched.
 */
export async function clearPresentationAnnotations(docId: string): Promise<{
  clearedCount: number;
  recoveryCount: number;
  clearedKeys: string[];
  entries: Array<[string, AnnObj[]]>;
}> {
  const result = await run(['annotations', 'docs'], 'readwrite', async (tx) => {
    const store = tx.objectStore('annotations');
    const range = IDBKeyRange.bound(`${docId}::`, `${docId}::\uffff`);
    const [keys, values] = await Promise.all([
      req(store.getAllKeys(range)),
      req(store.getAll(range)),
    ]);
    const entries = keys.flatMap((key, index) => {
      if (typeof key !== 'string' || !(key.startsWith(`${docId}::page::`) || key.startsWith(`${docId}::board::`))) return [];
      const value = values[index] as StoredAnnotation | undefined;
      return value && Array.isArray(value.objects) ? [[key, value] as [string, StoredAnnotation]] : [];
    });
    if (!entries.length) {
      const current = await req(store.get(pptxRecoveryKey(docId)) as IDBRequest<PptxAnnotationRecovery | undefined>);
      return { clearedCount: 0, recoveryCount: current?.snapshots?.length ?? 0, clearedKeys: [], entries: [] };
    }

    const current = await req(store.get(pptxRecoveryKey(docId)) as IDBRequest<PptxAnnotationRecovery | undefined>);
    const snapshots = [
      ...(Array.isArray(current?.snapshots) ? current.snapshots : []),
      { createdAt: Date.now(), entries },
    ].slice(-PRESENTATION_RECOVERY_LIMIT);
    await req(store.put({ kind: 'pptx-annotation-recovery', snapshots } satisfies PptxAnnotationRecovery, pptxRecoveryKey(docId)));
    for (const [key] of entries) await req(store.delete(key));

    const docs = tx.objectStore('docs');
    const meta = await req(docs.get(docId) as IDBRequest<DocMeta | undefined>);
    if (meta) await req(docs.put({ ...meta, updatedAt: Date.now() }));
    return {
      clearedCount: entries.length,
      recoveryCount: snapshots.length,
      clearedKeys: entries.map(([key]) => key),
      entries: entries.map(([key, value]): [string, AnnObj[]] => [key, value.objects]),
    };
  });
  return result;
}

export async function restorePresentationAnnotations(docId: string): Promise<{
  restoredCount: number;
  recoveryCount: number;
  entries: Array<[string, AnnObj[]]>;
}> {
  const result = await run(['annotations', 'docs'], 'readwrite', async (tx) => {
    const store = tx.objectStore('annotations');
    const key = pptxRecoveryKey(docId);
    const record = await req(store.get(key) as IDBRequest<PptxAnnotationRecovery | undefined>);
    const snapshots = Array.isArray(record?.snapshots) ? record.snapshots.slice() : [];
    const latest = snapshots.pop();
    if (!latest) return { restoredCount: 0, recoveryCount: 0, entries: [] as Array<[string, AnnObj[]]> };

    const restoredEntries: Array<[string, AnnObj[]]> = [];
    for (const [annotationKey, value] of latest.entries) {
      if (
        typeof annotationKey === 'string' &&
        (annotationKey.startsWith(`${docId}::page::`) || annotationKey.startsWith(`${docId}::board::`)) &&
        value && Array.isArray(value.objects)
      ) {
        const current = await req(store.get(annotationKey) as IDBRequest<StoredAnnotation | undefined>);
        const currentObjects = Array.isArray(current?.objects) ? current.objects : [];
        const currentIds = new Set(currentObjects.map((item) => item.id));
        const restoredObjects = value.objects.filter((item) => !currentIds.has(item.id));
        const merged = [...currentObjects, ...restoredObjects];
        await req(store.put({
          objects: merged,
          updatedAt: Date.now(),
        } satisfies StoredAnnotation, annotationKey));
        restoredEntries.push([annotationKey, merged]);
      }
    }
    if (snapshots.length) await req(store.put({ kind: 'pptx-annotation-recovery', snapshots } satisfies PptxAnnotationRecovery, key));
    else await req(store.delete(key));
    const docs = tx.objectStore('docs');
    const meta = await req(docs.get(docId) as IDBRequest<DocMeta | undefined>);
    if (meta) await req(docs.put({ ...meta, updatedAt: Date.now() }));
    return { restoredCount: restoredEntries.length, recoveryCount: snapshots.length, entries: restoredEntries };
  });
  return result;
}

const pdfRecoveryKey = (docId: string) => `${docId}::recycle::pdf-annotations`;
type PdfAnnotationRecovery = {
  kind: 'pdf-annotation-recovery';
  snapshots: RecoverySnapshot[];
};

export async function hasPdfAnnotationRecovery(docId: string): Promise<boolean> {
  const record = await run(['annotations'], 'readonly', (tx) =>
    req(tx.objectStore('annotations').get(pdfRecoveryKey(docId)) as IDBRequest<PdfAnnotationRecovery | undefined>));
  return Array.isArray(record?.snapshots) && record.snapshots.length > 0;
}

/** Saves a bounded recovery snapshot, then clears only this PDF's page annotations. */
export async function clearPdfAnnotations(docId: string): Promise<{
  clearedCount: number;
  recoveryCount: number;
  entries: Array<[string, AnnObj[]]>;
}> {
  return run(['annotations', 'docs'], 'readwrite', async (tx) => {
    const store = tx.objectStore('annotations');
    const range = IDBKeyRange.bound(`${docId}::`, `${docId}::\uffff`);
    const [keys, values] = await Promise.all([req(store.getAllKeys(range)), req(store.getAll(range))]);
    const entries = keys.flatMap((key, index) => {
      if (typeof key !== 'string' || !key.startsWith(`${docId}::page::`)) return [];
      const value = values[index] as StoredAnnotation | undefined;
      return value && Array.isArray(value.objects) ? [[key, value] as [string, StoredAnnotation]] : [];
    });
    if (!entries.length) {
      const current = await req(store.get(pdfRecoveryKey(docId)) as IDBRequest<PdfAnnotationRecovery | undefined>);
      return { clearedCount: 0, recoveryCount: current?.snapshots?.length ?? 0, entries: [] };
    }

    const recoveryId = pdfRecoveryKey(docId);
    const current = await req(store.get(recoveryId) as IDBRequest<PdfAnnotationRecovery | undefined>);
    const snapshots = [
      ...(Array.isArray(current?.snapshots) ? current.snapshots : []),
      { createdAt: Date.now(), entries },
    ].slice(-PRESENTATION_RECOVERY_LIMIT);
    await req(store.put({ kind: 'pdf-annotation-recovery', snapshots } satisfies PdfAnnotationRecovery, recoveryId));
    for (const [key] of entries) await req(store.delete(key));

    const docs = tx.objectStore('docs');
    const meta = await req(docs.get(docId) as IDBRequest<DocMeta | undefined>);
    if (meta) await req(docs.put({ ...meta, updatedAt: Date.now() }));
    return {
      clearedCount: entries.length,
      recoveryCount: snapshots.length,
      entries: entries.map(([key, value]) => [key, value.objects]),
    };
  });
}

/** Restores the latest local PDF annotation snapshot without overwriting newer annotations. */
export async function restorePdfAnnotations(docId: string): Promise<{
  restoredCount: number;
  recoveryCount: number;
  entries: Array<[string, AnnObj[]]>;
  beforeEntries: Array<[string, AnnObj[]]>;
}> {
  return run(['annotations', 'docs'], 'readwrite', async (tx) => {
    const store = tx.objectStore('annotations');
    const recoveryId = pdfRecoveryKey(docId);
    const record = await req(store.get(recoveryId) as IDBRequest<PdfAnnotationRecovery | undefined>);
    const snapshots = Array.isArray(record?.snapshots) ? record.snapshots.slice() : [];
    const latest = snapshots.pop();
    if (!latest) return { restoredCount: 0, recoveryCount: 0, entries: [], beforeEntries: [] };

    const restoredEntries: Array<[string, AnnObj[]]> = [];
    const beforeEntries: Array<[string, AnnObj[]]> = [];
    for (const [annotationKey, value] of latest.entries) {
      if (typeof annotationKey !== 'string' || !annotationKey.startsWith(`${docId}::page::`) || !value || !Array.isArray(value.objects)) continue;
      const current = await req(store.get(annotationKey) as IDBRequest<StoredAnnotation | undefined>);
      const currentObjects = Array.isArray(current?.objects) ? current.objects : [];
      beforeEntries.push([annotationKey, currentObjects]);
      const currentIds = new Set(currentObjects.map((item) => item.id));
      const merged = [...currentObjects, ...value.objects.filter((item) => !currentIds.has(item.id))];
      await req(store.put({ objects: merged, updatedAt: Date.now() } satisfies StoredAnnotation, annotationKey));
      restoredEntries.push([annotationKey, merged]);
    }
    if (snapshots.length) await req(store.put({ kind: 'pdf-annotation-recovery', snapshots } satisfies PdfAnnotationRecovery, recoveryId));
    else await req(store.delete(recoveryId));
    const docs = tx.objectStore('docs');
    const meta = await req(docs.get(docId) as IDBRequest<DocMeta | undefined>);
    if (meta) await req(docs.put({ ...meta, updatedAt: Date.now() }));
    return { restoredCount: restoredEntries.length, recoveryCount: snapshots.length, entries: restoredEntries, beforeEntries };
  });
}

export async function clearAllData() {
  const counts = await run(['docs', 'folders'], 'readonly', async (tx) => ({
    docs: await req(tx.objectStore('docs').count()),
    folders: await req(tx.objectStore('folders').count()),
  }));
  await run(['docs', 'blobs', 'annotations', 'folders'], 'readwrite', async (tx) => {
    for (const s of ['docs', 'annotations', 'folders']) await req(tx.objectStore(s).clear());
    const blobs = tx.objectStore('blobs');
    const keys = await req(blobs.getAllKeys());
    for (const key of keys) {
      if (typeof key !== 'string' || (
        !key.startsWith(THEME_WALLPAPER_KEY)
        && key !== STARTUP_PORTRAIT_KEY
        && key !== STARTUP_BACKGROUND_KEY
        && !key.startsWith(ADVICE_IMAGE_BLOB_PREFIX)
        && !key.startsWith(STICKER_IMAGE_BLOB_PREFIX)
      )) {
        await req(blobs.delete(key));
      }
    }
  });
  invalidatePdfCaches();
  emit();
  await clearTrash().catch(() => {});
  await logAuditEvent('library.erase', counts);
}

export interface LocalBackup {
  format: 'abu-el-wafa-local-backup';
  version: 1;
  exportedAt: string;
  preferences: Array<[string, string]>;
  docs: DocMeta[];
  folders: Folder[];
  annotations: Array<{ key: IDBValidKey; value: unknown }>;
  blobs: Array<{ key: IDBValidKey; type: string; data: string }>;
  /** Optional so backups created before the local dictionary remain restorable. */
  dictionaryEntries?: LocalDictionaryEntry[];
  dictionaryHistory?: TranslatorHistoryItem[];
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const comma = result.indexOf(',');
      resolve(comma < 0 ? '' : result.slice(comma + 1));
    };
    reader.onerror = () => reject(reader.error ?? new Error('تعذر قراءة ملف PDF للنسخ الاحتياطي'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Creates an offline JSON backup, including original PDF bytes and all local preferences.
 * Pass `passphrase` to write an encrypted envelope instead of the plain v1 file; the
 * default output stays the unchanged plain `abu-el-wafa-local-backup` v1 format.
 */
export async function exportLocalBackup(options?: { passphrase?: string }): Promise<Blob> {
  const snapshot = await run(['docs', 'folders', 'blobs', 'annotations', 'dictionaryEntries', 'dictionaryHistory'], 'readonly', async (tx) => {
    const docs = await req(tx.objectStore('docs').getAll() as IDBRequest<DocMeta[]>);
    const folders = await req(tx.objectStore('folders').getAll() as IDBRequest<Folder[]>);
    const blobStore = tx.objectStore('blobs');
    const blobKeys = await req(blobStore.getAllKeys());
    const blobValues = await req(blobStore.getAll() as IDBRequest<Blob[]>);
    const annStore = tx.objectStore('annotations');
    const annKeys = await req(annStore.getAllKeys());
    const annValues = await req(annStore.getAll());
    const dictionaryEntries = await req(
      tx.objectStore('dictionaryEntries').getAll() as IDBRequest<StoredLocalDictionaryEntry[]>,
    );
    const dictionaryHistory = await req(
      tx.objectStore('dictionaryHistory').getAll() as IDBRequest<TranslatorHistoryItem[]>,
    );
    return {
      docs,
      folders,
      blobs: blobKeys.map((key, index) => ({ key, value: blobValues[index] })),
      annotations: annKeys.map((key, index) => ({ key, value: annValues[index] })),
      dictionaryEntries: dictionaryEntries.map(unpackStoredDictionaryEntry),
      dictionaryHistory,
    };
  });
  const blobs: LocalBackup['blobs'] = [];
  for (const entry of snapshot.blobs) {
    if (!(entry.value instanceof Blob)) continue;
    blobs.push({ key: entry.key, type: entry.value.type, data: await blobToBase64(entry.value) });
  }
  const preferences: Array<[string, string]> = [];
  for (let index = 0; index < localStorage.length; index++) {
    const key = localStorage.key(index);
    if (key?.startsWith('aew:')) {
      const value = localStorage.getItem(key);
      if (value !== null) preferences.push([key, value]);
    }
  }
  const backup: LocalBackup = {
    format: 'abu-el-wafa-local-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    preferences,
    docs: snapshot.docs,
    folders: snapshot.folders,
    annotations: snapshot.annotations,
    blobs,
    dictionaryEntries: snapshot.dictionaryEntries,
    dictionaryHistory: snapshot.dictionaryHistory,
  };
  const plainText = JSON.stringify(backup);
  if (options?.passphrase) {
    const encryptedBlob = new Blob([await encryptBackupText(plainText, options.passphrase)], { type: 'application/json' });
    await logAuditEvent('backup.export.encrypted', { docs: backup.docs.length, blobs: backup.blobs.length, bytes: encryptedBlob.size });
    return encryptedBlob;
  }
  const plainBlob = new Blob([plainText], { type: 'application/json' });
  await logAuditEvent('backup.export', { docs: backup.docs.length, blobs: backup.blobs.length, bytes: plainBlob.size });
  return plainBlob;
}

/** True when the selected file is an encrypted envelope that needs a passphrase. */
export async function isEncryptedBackupFile(file: File): Promise<boolean> {
  try {
    const parsed: unknown = JSON.parse(await file.text());
    return isEncryptedBackupEnvelope(parsed);
  } catch {
    return false;
  }
}

function isLocalBackup(value: unknown): value is LocalBackup {
  if (!value || typeof value !== 'object') return false;
  const backup = value as Partial<LocalBackup>;
  return backup.format === 'abu-el-wafa-local-backup'
    && backup.version === 1
    && Array.isArray(backup.preferences)
    && Array.isArray(backup.docs)
    && Array.isArray(backup.folders)
    && Array.isArray(backup.annotations)
    && Array.isArray(backup.blobs)
    && (backup.dictionaryEntries === undefined || Array.isArray(backup.dictionaryEntries))
    && (backup.dictionaryHistory === undefined || Array.isArray(backup.dictionaryHistory));
}

function isBase64Data(value: string) {
  if (value.length % 4 !== 0) return false;

  const padding = value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0;
  const contentEnd = value.length - padding;
  for (let index = 0; index < contentEnd; index++) {
    const code = value.charCodeAt(index);
    const isLetter = (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
    const isDigit = code >= 48 && code <= 57;
    if (!isLetter && !isDigit && code !== 43 && code !== 47) return false;
  }
  return true;
}

function validateLocalBackup(value: unknown): asserts value is LocalBackup {
  if (!isLocalBackup(value)) throw new Error('ملف النسخة الاحتياطية غير صالح أو غير مدعوم');

  const documentIds = new Set<string>();
  for (const doc of value.docs) {
    if (!doc || typeof doc.id !== 'string' || !doc.id || typeof doc.title !== 'string'
      || (doc.kind !== undefined && !['pdf', 'pptx', 'note'].includes(doc.kind))) {
      throw new Error('بيانات مستند غير صالحة في النسخة الاحتياطية');
    }
    if (documentIds.has(doc.id)) throw new Error('تحتوي النسخة الاحتياطية على معرّف مستند مكرر');
    documentIds.add(doc.id);
  }

  const foldersById = new Map<string, Folder>();
  for (const folder of value.folders) {
    if (!folder || typeof folder.id !== 'string' || !folder.id || typeof folder.name !== 'string' || !folder.name.trim()) {
      throw new Error('بيانات مجلد غير صالحة في النسخة الاحتياطية');
    }
    if (foldersById.has(folder.id)) throw new Error('تحتوي النسخة الاحتياطية على معرّف مجلد مكرر');
    foldersById.set(folder.id, folder);
  }
  for (const folder of foldersById.values()) {
    if (folder.parentId != null && !foldersById.has(folder.parentId)) {
      throw new Error('مسار مجلد غير صالح في النسخة الاحتياطية');
    }
    const visited = new Set([folder.id]);
    let parentId = folder.parentId ?? null;
    while (parentId) {
      if (visited.has(parentId)) throw new Error('تحتوي النسخة الاحتياطية على دورة بين المجلدات');
      visited.add(parentId);
      parentId = foldersById.get(parentId)?.parentId ?? null;
    }
  }
  for (const doc of value.docs) {
    if (doc.folderId != null && !foldersById.has(doc.folderId)) {
      throw new Error('يشير مستند إلى مجلد غير موجود في النسخة الاحتياطية');
    }
  }

  const preferenceKeys = new Set<string>();
  for (const pair of value.preferences) {
    if (!Array.isArray(pair) || pair.length !== 2 || typeof pair[0] !== 'string'
      || !pair[0].startsWith('aew:') || typeof pair[1] !== 'string') {
      throw new Error('تفضيل غير صالح في النسخة الاحتياطية');
    }
    if (preferenceKeys.has(pair[0])) throw new Error('تحتوي النسخة الاحتياطية على تفضيل مكرر');
    preferenceKeys.add(pair[0]);
  }

  const dictionaryEntryIds = new Set<string>();
  for (const entry of value.dictionaryEntries ?? []) {
    if (!entry || typeof entry.id !== 'string' || !entry.id || typeof entry.source !== 'string'
      || !entry.source.trim() || (entry.sourceLanguage !== 'ar' && entry.sourceLanguage !== 'en')
      || !Array.isArray(entry.meanings) || entry.meanings.some((meaning) => typeof meaning !== 'string')
      || typeof entry.favorite !== 'boolean' || !Number.isFinite(entry.updatedAt)) {
      throw new Error('مدخل قاموس غير صالح في النسخة الاحتياطية');
    }
    if (dictionaryEntryIds.has(entry.id)) throw new Error('تحتوي النسخة الاحتياطية على مدخل قاموس مكرر');
    dictionaryEntryIds.add(entry.id);
  }
  const historyIds = new Set<string>();
  for (const item of value.dictionaryHistory ?? []) {
    if (!item || typeof item.id !== 'string' || !item.id || typeof item.query !== 'string'
      || !item.query.trim() || !Number.isFinite(item.createdAt)
      || !['pdf-text', 'ocr', 'manual'].includes(item.source)) {
      throw new Error('سجل بحث غير صالح في النسخة الاحتياطية');
    }
    if (historyIds.has(item.id)) throw new Error('تحتوي النسخة الاحتياطية على سجل بحث مكرر');
    historyIds.add(item.id);
  }

  const blobKeys = new Set<string>();
  for (const blob of value.blobs) {
    if (!blob || typeof blob.key !== 'string' || typeof blob.type !== 'string'
      || typeof blob.data !== 'string' || !isBase64Data(blob.data)) {
      throw new Error('بيانات ملف داخل النسخة الاحتياطية غير صالحة');
    }
    if (blobKeys.has(blob.key)) throw new Error('تحتوي النسخة الاحتياطية على ملف مكرر');
    blobKeys.add(blob.key);
  }

  const annotationKeys = new Set<string>();
  for (const annotation of value.annotations) {
    const key = annotation?.key;
    if (typeof key !== 'string' || !key.includes('::')) {
      throw new Error('بيانات تعليق غير صالحة في النسخة الاحتياطية');
    }
    if (annotationKeys.has(key)) throw new Error('تحتوي النسخة الاحتياطية على تعليق مكرر');
    annotationKeys.add(key);
    const separator = key.indexOf('::');
    const ownerId = key.slice(0, separator);
    if (documentIds.has(ownerId)) continue;
    const sharedBoardPrefix = 'workspace-whiteboard:';
    const linkedDocuments = ownerId.startsWith(sharedBoardPrefix)
      ? ownerId.slice(sharedBoardPrefix.length).split(':').map((part) => {
        try { return decodeURIComponent(part); } catch { return ''; }
      })
      : [];
    const isValidSharedBoard = linkedDocuments.length === 2
      && linkedDocuments[0] !== linkedDocuments[1]
      && linkedDocuments.every((id) => documentIds.has(id))
      && /^::board::[1-9]\d*$/.test(key.slice(ownerId.length));
    if (!isValidSharedBoard) throw new Error('تعليق مرتبط بمستند غير موجود في النسخة الاحتياطية');
  }
}

function readLocalPreferences(): Array<[string, string]> {
  const values: Array<[string, string]> = [];
  for (let index = 0; index < localStorage.length; index++) {
    const key = localStorage.key(index);
    if (!key?.startsWith('aew:')) continue;
    const value = localStorage.getItem(key);
    if (value !== null) values.push([key, value]);
  }
  return values;
}

function replaceLocalPreferences(preferences: Array<[string, string]>) {
  for (let index = localStorage.length - 1; index >= 0; index--) {
    const key = localStorage.key(index);
    if (key?.startsWith('aew:')) localStorage.removeItem(key);
  }
  for (const [key, value] of preferences) localStorage.setItem(key, value);
}

/**
 * Restores a validated local backup. The caller must get explicit user confirmation first.
 * Plain v1 backups import exactly as before; encrypted envelopes need their passphrase.
 */
export async function importLocalBackup(file: File, options?: { passphrase?: string }): Promise<void> {
  try {
    const restored = await applyLocalBackup(file, options);
    await logAuditEvent('backup.import', { docs: restored.docs, folders: restored.folders, encrypted: restored.encrypted });
  } catch (error) {
    await logAuditEvent('backup.import.failed', {
      fileName: file.name,
      reason: error instanceof Error ? error.name : 'unknown',
    });
    throw error;
  }
}

async function applyLocalBackup(file: File, options?: { passphrase?: string }): Promise<{ docs: number; folders: number; encrypted: boolean }> {
  let parsed: unknown = JSON.parse(await file.text());
  const encrypted = isEncryptedBackupEnvelope(parsed);
  if (encrypted) {
    parsed = JSON.parse(await decryptBackupText(parsed as Parameters<typeof decryptBackupText>[0], options?.passphrase ?? ''));
  }
  validateLocalBackup(parsed);
  const backup = parsed;
  // Backups from before document kinds were added contained PDFs only.
  const documents = backup.docs.map((item) => ({ ...item, kind: item.kind ?? 'pdf' }));
  const blobs = backup.blobs.map((entry) => {
    const binary = atob(entry.data);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
    return { key: entry.key, value: new Blob([bytes], { type: entry.type }) };
  });
  const previousPreferences = readLocalPreferences();
  try {
    replaceLocalPreferences(backup.preferences);
    await run(['docs', 'folders', 'blobs', 'annotations', 'dictionaryEntries', 'dictionaryHistory'], 'readwrite', async (tx) => {
      for (const name of ['docs', 'folders', 'blobs', 'annotations']) await req(tx.objectStore(name).clear());
      const docs = tx.objectStore('docs');
      for (const item of documents) await req(docs.put(item));
      const folders = tx.objectStore('folders');
      for (const item of backup.folders) await req(folders.put(item));
      const blobStore = tx.objectStore('blobs');
      for (const item of blobs) await req(blobStore.put(item.value, item.key));
      const annotationStore = tx.objectStore('annotations');
      for (const item of backup.annotations) await req(annotationStore.put(item.value, item.key));
      // Pre-dictionary v1 backups stay valid and do not silently erase newer
      // personal vocabulary when restored.
      if (backup.dictionaryEntries) {
        const dictionaryStore = tx.objectStore('dictionaryEntries');
        await req(dictionaryStore.clear());
        for (const entry of backup.dictionaryEntries) {
          const meanings = entry.meanings.map((meaning) => meaning.trim()).filter(Boolean);
          const stored: StoredLocalDictionaryEntry = {
            ...entry,
            source: entry.source.trim(),
            meanings,
            sourceNormalized: normalizeDictionaryTerm(entry.source),
            meaningsNormalized: meanings.map(normalizeDictionaryTerm).filter(Boolean),
          };
          await req(dictionaryStore.put(stored));
        }
      }
      if (backup.dictionaryHistory) {
        const historyStore = tx.objectStore('dictionaryHistory');
        await req(historyStore.clear());
        for (const item of backup.dictionaryHistory.slice(-100)) await req(historyStore.put(item));
      }
    });
  } catch (error) {
    try { replaceLocalPreferences(previousPreferences); } catch { /* Existing preferences were captured before restore. */ }
    throw error;
  }
  invalidatePdfCaches();
  emit();
  return { docs: documents.length, folders: backup.folders.length, encrypted };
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

let persistenceRequested = false;

/**
 * Ask the browser to keep this origin's storage out of eviction. Runs once,
 * after the first committed write, so it lands on a real save and never on a
 * page that is only being read. Granted or denied is silent by design.
 */
export function ensurePersistentStorage() {
  if (persistenceRequested) return;
  persistenceRequested = true;
  try {
    void requestPersistence().catch(() => undefined);
  } catch { /* storage API unavailable */ }
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

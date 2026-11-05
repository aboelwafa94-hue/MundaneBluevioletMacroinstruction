/**
 * Local persistence layer (IndexedDB only). No network, no cloud.
 * Kept framework-free so it can later be swapped for a Tauri filesystem
 * adapter behind the same function signatures.
 */
import type { AnnObj } from './annotations';
import { invalidatePdfCaches } from './pdf-cache-events';
import type { WhiteboardPage, WhiteboardProject } from './whiteboard-model';

export type DocKind = 'pdf' | 'note' | 'pptx';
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
  /** A local image imported as a single-page annotation workspace. */
  imageNote?: boolean;
  /** A library note whose pages are rendered by the independent whiteboard workspace. */
  whiteboard?: boolean;
  /** Source document associated with a whiteboard created from its viewer. */
  whiteboardSourceDocId?: string | null;
  /** Stable link from a source document to its independent lesson board. */
  whiteboardProjectId?: string;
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

const DB_NAME = 'abu-el-wafa-studio';
const VERSION = 2;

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
        if (!db.objectStoreNames.contains('whiteboardProjects')) db.createObjectStore('whiteboardProjects', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('whiteboardPages')) db.createObjectStore('whiteboardPages', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('whiteboardAssets')) db.createObjectStore('whiteboardAssets');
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
export async function deleteDoc(id: string) {
  await run(['docs', 'blobs', 'annotations', 'whiteboardProjects', 'whiteboardPages', 'whiteboardAssets'], 'readwrite', async (tx) => {
    await req(tx.objectStore('docs').delete(id));
    await req(tx.objectStore('blobs').delete(id));
    await req(tx.objectStore('annotations').delete(IDBKeyRange.bound(`${id}::`, `${id}::\uffff`)));
    await req(tx.objectStore('whiteboardProjects').delete(id));
    const pages = tx.objectStore('whiteboardPages');
    const allPages = await req(pages.getAll() as IDBRequest<WhiteboardPage[]>);
    for (const page of allPages) if (page.projectId === id) await req(pages.delete(page.id));
    const assets = tx.objectStore('whiteboardAssets');
    const assetKeys = await req(assets.getAllKeys());
    for (const key of assetKeys) if (typeof key === 'string' && key.startsWith(`${id}::`)) await req(assets.delete(key));
  });
  invalidatePdfCaches(id);
  emit();
}
export async function getBlob(id: string): Promise<Blob | undefined> {
  return run(['blobs'], 'readonly', (tx) => req(tx.objectStore('blobs').get(id) as IDBRequest<Blob | undefined>));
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
 * Move all slide and whiteboard annotation pages into a bounded local recycle
 * record before clearing them. The original presentation blob is never changed.
 */
export async function clearPresentationAnnotations(docId: string): Promise<{ clearedCount: number; recoveryCount: number; clearedKeys: string[] }> {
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
      return { clearedCount: 0, recoveryCount: current?.snapshots?.length ?? 0, clearedKeys: [] };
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
    return { clearedCount: entries.length, recoveryCount: snapshots.length, clearedKeys: entries.map(([key]) => key) };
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

export async function clearAllData() {
  await run(['docs', 'blobs', 'annotations', 'folders'], 'readwrite', async (tx) => {
    for (const s of ['docs', 'blobs', 'annotations', 'folders']) await req(tx.objectStore(s).clear());
  });
  invalidatePdfCaches();
  emit();
}

export interface LocalBackup {
  format: 'abu-el-wafa-local-backup';
  version: 1 | 2;
  exportedAt: string;
  preferences: Array<[string, string]>;
  docs: DocMeta[];
  folders: Folder[];
  annotations: Array<{ key: IDBValidKey; value: unknown }>;
  blobs: Array<{ key: IDBValidKey; type: string; data: string }>;
  whiteboardProjects?: WhiteboardProject[];
  whiteboardPages?: WhiteboardPage[];
  whiteboardAssets?: Array<{ key: IDBValidKey; type: string; data: string }>;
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

/** Creates an offline JSON backup, including original PDF bytes and all local preferences. */
export async function exportLocalBackup(): Promise<Blob> {
  const snapshot = await run(['docs', 'folders', 'blobs', 'annotations', 'whiteboardProjects', 'whiteboardPages', 'whiteboardAssets'], 'readonly', async (tx) => {
    const docs = await req(tx.objectStore('docs').getAll() as IDBRequest<DocMeta[]>);
    const folders = await req(tx.objectStore('folders').getAll() as IDBRequest<Folder[]>);
    const blobStore = tx.objectStore('blobs');
    const blobKeys = await req(blobStore.getAllKeys());
    const blobValues = await req(blobStore.getAll() as IDBRequest<Blob[]>);
    const annStore = tx.objectStore('annotations');
    const annKeys = await req(annStore.getAllKeys());
    const annValues = await req(annStore.getAll());
    const whiteboardProjects = await req(tx.objectStore('whiteboardProjects').getAll() as IDBRequest<WhiteboardProject[]>);
    const whiteboardPages = await req(tx.objectStore('whiteboardPages').getAll() as IDBRequest<WhiteboardPage[]>);
    const assetStore = tx.objectStore('whiteboardAssets');
    const assetKeys = await req(assetStore.getAllKeys());
    const assetValues = await req(assetStore.getAll() as IDBRequest<Blob[]>);
    return {
      docs,
      folders,
      blobs: blobKeys.map((key, index) => ({ key, value: blobValues[index] })),
      annotations: annKeys.map((key, index) => ({ key, value: annValues[index] })),
      whiteboardProjects,
      whiteboardPages,
      whiteboardAssets: assetKeys.map((key, index) => ({ key, value: assetValues[index] })),
    };
  });
  const blobs: LocalBackup['blobs'] = [];
  for (const entry of snapshot.blobs) {
    if (!(entry.value instanceof Blob)) continue;
    blobs.push({ key: entry.key, type: entry.value.type, data: await blobToBase64(entry.value) });
  }
  const whiteboardAssets: NonNullable<LocalBackup['whiteboardAssets']> = [];
  for (const entry of snapshot.whiteboardAssets) {
    if (!(entry.value instanceof Blob)) continue;
    whiteboardAssets.push({ key: entry.key, type: entry.value.type, data: await blobToBase64(entry.value) });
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
    version: 2,
    exportedAt: new Date().toISOString(),
    preferences,
    docs: snapshot.docs,
    folders: snapshot.folders,
    annotations: snapshot.annotations,
    blobs,
    whiteboardProjects: snapshot.whiteboardProjects,
    whiteboardPages: snapshot.whiteboardPages,
    whiteboardAssets,
  };
  return new Blob([JSON.stringify(backup)], { type: 'application/json' });
}

function isLocalBackup(value: unknown): value is LocalBackup {
  if (!value || typeof value !== 'object') return false;
  const backup = value as Partial<LocalBackup>;
  return backup.format === 'abu-el-wafa-local-backup'
    && (backup.version === 1 || backup.version === 2)
    && Array.isArray(backup.preferences)
    && Array.isArray(backup.docs)
    && Array.isArray(backup.folders)
    && Array.isArray(backup.annotations)
    && Array.isArray(backup.blobs)
    && (backup.version === 1 || (
      Array.isArray(backup.whiteboardProjects)
      && Array.isArray(backup.whiteboardPages)
      && Array.isArray(backup.whiteboardAssets)
    ));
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

  const blobKeys = new Set<string>();
  const base64Pattern = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
  for (const blob of value.blobs) {
    if (!blob || typeof blob.key !== 'string' || typeof blob.type !== 'string'
      || typeof blob.data !== 'string' || !base64Pattern.test(blob.data)) {
      throw new Error('بيانات ملف داخل النسخة الاحتياطية غير صالحة');
    }
    if (blobKeys.has(blob.key)) throw new Error('تحتوي النسخة الاحتياطية على ملف مكرر');
    blobKeys.add(blob.key);
  }

  const whiteboardProjects = value.whiteboardProjects ?? [];
  const whiteboardPages = value.whiteboardPages ?? [];
  const whiteboardAssets = value.whiteboardAssets ?? [];
  const projectIds = new Set<string>();
  for (const project of whiteboardProjects) {
    if (!project || typeof project.id !== 'string' || !project.id || !Array.isArray(project.pageIds)
      || typeof project.activePageId !== 'string' || typeof project.title !== 'string') {
      throw new Error('بيانات سبورة غير صالحة في النسخة الاحتياطية');
    }
    if (projectIds.has(project.id)) throw new Error('تحتوي النسخة الاحتياطية على سبورة مكررة');
    projectIds.add(project.id);
    if (!project.pageIds.length || !project.pageIds.includes(project.activePageId)) {
      throw new Error('ترتيب صفحات سبورة غير صالح في النسخة الاحتياطية');
    }
  }
  const whiteboardPageIds = new Set<string>();
  for (const page of whiteboardPages) {
    if (!page || typeof page.id !== 'string' || typeof page.projectId !== 'string'
      || !projectIds.has(page.projectId) || !Number.isFinite(page.width) || !Number.isFinite(page.height)) {
      throw new Error('صفحة سبورة غير صالحة في النسخة الاحتياطية');
    }
    if (whiteboardPageIds.has(page.id)) throw new Error('تحتوي النسخة الاحتياطية على صفحة سبورة مكررة');
    whiteboardPageIds.add(page.id);
  }
  for (const project of whiteboardProjects) {
    if (project.pageIds.some((id) => !whiteboardPageIds.has(id))) {
      throw new Error('تشير سبورة إلى صفحة غير موجودة في النسخة الاحتياطية');
    }
  }
  const whiteboardAssetKeys = new Set<string>();
  for (const asset of whiteboardAssets) {
    if (!asset || typeof asset.key !== 'string' || typeof asset.type !== 'string'
      || typeof asset.data !== 'string' || !base64Pattern.test(asset.data)) {
      throw new Error('صورة سبورة غير صالحة في النسخة الاحتياطية');
    }
    if (whiteboardAssetKeys.has(asset.key)) throw new Error('تحتوي النسخة الاحتياطية على صورة مكررة');
    whiteboardAssetKeys.add(asset.key);
  }

  const annotationKeys = new Set<string>();
  for (const annotation of value.annotations) {
    const key = annotation?.key;
    if (typeof key !== 'string' || !key.includes('::')) {
      throw new Error('بيانات تعليق غير صالحة في النسخة الاحتياطية');
    }
    if (annotationKeys.has(key)) throw new Error('تحتوي النسخة الاحتياطية على تعليق مكرر');
    annotationKeys.add(key);
    const ownerId = [...documentIds].find((id) => key.startsWith(`${id}::`));
    if (!ownerId) throw new Error('تعليق مرتبط بمستند غير موجود في النسخة الاحتياطية');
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

/** Restores a validated local backup. The caller must get explicit user confirmation first. */
export async function importLocalBackup(file: File): Promise<void> {
  const parsed: unknown = JSON.parse(await file.text());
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
  const whiteboardAssets = (backup.whiteboardAssets ?? []).map((entry) => {
    const binary = atob(entry.data);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
    return { key: entry.key, value: new Blob([bytes], { type: entry.type }) };
  });
  const previousPreferences = readLocalPreferences();
  try {
    replaceLocalPreferences(backup.preferences);
    await run(['docs', 'folders', 'blobs', 'annotations', 'whiteboardProjects', 'whiteboardPages', 'whiteboardAssets'], 'readwrite', async (tx) => {
      for (const name of ['docs', 'folders', 'blobs', 'annotations', 'whiteboardProjects', 'whiteboardPages', 'whiteboardAssets']) await req(tx.objectStore(name).clear());
      const docs = tx.objectStore('docs');
      for (const item of documents) await req(docs.put(item));
      const folders = tx.objectStore('folders');
      for (const item of backup.folders) await req(folders.put(item));
      const blobStore = tx.objectStore('blobs');
      for (const item of blobs) await req(blobStore.put(item.value, item.key));
      const annotationStore = tx.objectStore('annotations');
      for (const item of backup.annotations) await req(annotationStore.put(item.value, item.key));
      const projectStore = tx.objectStore('whiteboardProjects');
      for (const item of backup.whiteboardProjects ?? []) await req(projectStore.put(item));
      const pageStore = tx.objectStore('whiteboardPages');
      for (const item of backup.whiteboardPages ?? []) await req(pageStore.put(item));
      const assetStore = tx.objectStore('whiteboardAssets');
      for (const item of whiteboardAssets) await req(assetStore.put(item.value, item.key));
    });
  } catch (error) {
    try { replaceLocalPreferences(previousPreferences); } catch { /* Existing preferences were captured before restore. */ }
    throw error;
  }
  invalidatePdfCaches();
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

/* ---------- independent whiteboards ---------- */
export async function saveWhiteboardProject(
  project: WhiteboardProject,
  pages?: WhiteboardPage[],
  annotations: Array<[string, AnnObj[]]> = [],
) {
  await run(['whiteboardProjects', 'whiteboardPages', 'annotations'], 'readwrite', async (tx) => {
    await req(tx.objectStore('whiteboardProjects').put(project));
    if (pages) {
      const store = tx.objectStore('whiteboardPages');
      for (const page of pages) {
        if (page.projectId !== project.id) throw new Error('صفحة السبورة لا تتبع هذا المشروع');
        await req(store.put(page));
      }
    }
    const annotationStore = tx.objectStore('annotations');
    for (const [pageId, objects] of annotations) {
      const key = `${project.id}::whiteboard::${pageId}`;
      if (objects.length) await req(annotationStore.put({ objects, updatedAt: Date.now() }, key));
      else await req(annotationStore.delete(key));
    }
  });
  emit();
}

export async function getWhiteboardProject(id: string): Promise<WhiteboardProject | undefined> {
  return run(['whiteboardProjects'], 'readonly', (tx) =>
    req(tx.objectStore('whiteboardProjects').get(id) as IDBRequest<WhiteboardProject | undefined>));
}

export async function listWhiteboardProjects(): Promise<WhiteboardProject[]> {
  return run(['whiteboardProjects'], 'readonly', (tx) =>
    req(tx.objectStore('whiteboardProjects').getAll() as IDBRequest<WhiteboardProject[]>));
}

export async function getWhiteboardPages(projectId: string): Promise<WhiteboardPage[]> {
  const pages = await run(['whiteboardPages'], 'readonly', (tx) =>
    req(tx.objectStore('whiteboardPages').getAll() as IDBRequest<WhiteboardPage[]>));
  return pages.filter((page) => page.projectId === projectId);
}

export async function saveWhiteboardPage(page: WhiteboardPage) {
  await run(['whiteboardPages'], 'readwrite', (tx) => req(tx.objectStore('whiteboardPages').put(page)));
}

export async function deleteWhiteboardPageData(projectId: string, pageId: string) {
  await run(['whiteboardPages', 'annotations'], 'readwrite', async (tx) => {
    const page = (await req(tx.objectStore('whiteboardPages').get(pageId))) as WhiteboardPage | undefined;
    if (page?.projectId === projectId) await req(tx.objectStore('whiteboardPages').delete(pageId));
    await req(tx.objectStore('annotations').delete(`${projectId}::whiteboard::${pageId}`));
  });
}

export async function getWhiteboardAnnotations(projectId: string, pageId: string): Promise<AnnObj[]> {
  return getAnnotations(`${projectId}::whiteboard::${pageId}`);
}

export async function saveWhiteboardAnnotations(projectId: string, pageId: string, objects: AnnObj[]) {
  const key = `${projectId}::whiteboard::${pageId}`;
  await run(['annotations'], 'readwrite', (tx) => {
    const store = tx.objectStore('annotations');
    return objects.length
      ? req(store.put({ objects, updatedAt: Date.now() }, key)).then(() => undefined)
      : req(store.delete(key));
  });
}

export async function getWhiteboardAsset(projectId: string, assetId: string): Promise<Blob | undefined> {
  return run(['whiteboardAssets'], 'readonly', (tx) =>
    req(tx.objectStore('whiteboardAssets').get(`${projectId}::${assetId}`) as IDBRequest<Blob | undefined>));
}

export async function saveWhiteboardAsset(projectId: string, assetId: string, image: Blob) {
  await run(['whiteboardAssets'], 'readwrite', (tx) =>
    req(tx.objectStore('whiteboardAssets').put(image, `${projectId}::${assetId}`)));
}

export async function deleteWhiteboardAsset(projectId: string, assetId: string) {
  await run(['whiteboardAssets'], 'readwrite', (tx) =>
    req(tx.objectStore('whiteboardAssets').delete(`${projectId}::${assetId}`)));
}

export async function listLegacyBoardAnnotations(docId: string): Promise<Array<{ page: number; objects: AnnObj[] }>> {
  return run(['annotations'], 'readonly', async (tx) => {
    const store = tx.objectStore('annotations');
    const [keys, values] = await Promise.all([
      req(store.getAllKeys() as IDBRequest<IDBValidKey[]>),
      req(store.getAll() as IDBRequest<Array<{ objects?: AnnObj[] }>>),
    ]);
    const prefix = `${docId}::board::`;
    const results: Array<{ page: number; objects: AnnObj[] }> = [];
    keys.forEach((key, index) => {
      if (typeof key !== 'string' || !key.startsWith(prefix)) return;
      const page = Number(key.slice(prefix.length));
      const objects = values[index]?.objects;
      if (Number.isSafeInteger(page) && page > 0 && Array.isArray(objects) && objects.length) results.push({ page, objects });
    });
    return results.sort((a, b) => a.page - b.page);
  });
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

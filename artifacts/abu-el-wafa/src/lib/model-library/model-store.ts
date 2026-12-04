// Local store for imported 3D models. A separate IndexedDB: the book, student and library databases are never opened or changed here.

import { MODEL_MAX_IMPORT_BYTES, cleanModelName, inspectModelBytes, ModelRejectedError } from './gltf-validate';
import { isModelCategory, type ModelCategoryId, type ModelRecord } from './model-types';

export const MODEL_DB_NAME = 'abu-el-wafa-3d-models';
export const MODEL_DB_VERSION = 1;
const META_STORE = 'models';
const FILE_STORE = 'files';

let dbPromise: Promise<IDBDatabase> | null = null;

export function openModelDb(factory: IDBFactory | undefined = typeof indexedDB === 'undefined' ? undefined : indexedDB): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!factory) {
      reject(new Error('التخزين المحلي غير متاح'));
      return;
    }
    const request = factory.open(MODEL_DB_NAME, MODEL_DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(META_STORE)) db.createObjectStore(META_STORE, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(FILE_STORE)) db.createObjectStore(FILE_STORE);
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('تعذر فتح مخزن المجسمات'));
    };
  });
  return dbPromise;
}

/** Test hook: forget the cached connection so a fresh factory can be used. */
export function resetModelDbForTests() {
  dbPromise = null;
}

function wrap<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('فشل الحفظ'));
    tx.onabort = () => reject(tx.error ?? new Error('أُلغي الحفظ'));
  });
}

function newId(): string {
  const random = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  return `model-${random}`;
}

export async function listModels(): Promise<ModelRecord[]> {
  const db = await openModelDb();
  const records = await wrap(db.transaction(META_STORE, 'readonly').objectStore(META_STORE).getAll() as IDBRequest<ModelRecord[]>);
  return records.sort((a, b) => b.createdAt - a.createdAt);
}

export async function getModelBytes(id: string): Promise<Uint8Array | null> {
  const db = await openModelDb();
  const value = await wrap(db.transaction(FILE_STORE, 'readonly').objectStore(FILE_STORE).get(id) as IDBRequest<ArrayBuffer | undefined>);
  return value ? new Uint8Array(value) : null;
}

export type ImportModelInput = {
  fileName: string;
  bytes: Uint8Array;
  name?: string;
  category: ModelCategoryId;
  source: string;
  license: string;
};

/** Validates first, then stores. A rejected file leaves nothing behind. Throws ModelRejectedError with a reason. */
export async function importModel(input: ImportModelInput): Promise<ModelRecord> {
  if (input.bytes.byteLength > MODEL_MAX_IMPORT_BYTES) {
    throw new ModelRejectedError('too-large', 'الملف أكبر من الحد المسموح');
  }
  const inspection = inspectModelBytes(input.bytes, input.fileName);
  const name = cleanModelName(input.name ?? input.fileName);
  if (!name) throw new ModelRejectedError('bad-file-name', 'اسم المجسم فاضي');
  const record: ModelRecord = {
    id: newId(),
    name,
    category: isModelCategory(input.category) ? input.category : 'other',
    source: input.source.trim().slice(0, 300),
    license: input.license.trim().slice(0, 300),
    format: inspection.format,
    byteSize: inspection.byteSize,
    triangles: inspection.triangles,
    partNames: inspection.partNames.slice(0, 200),
    heavy: inspection.heavy,
    thumbnail: null,
    createdAt: Date.now(),
  };
  const db = await openModelDb();
  const tx = db.transaction([META_STORE, FILE_STORE], 'readwrite');
  tx.objectStore(META_STORE).put(record);
  const copy = input.bytes.buffer.slice(input.bytes.byteOffset, input.bytes.byteOffset + input.bytes.byteLength) as ArrayBuffer;
  tx.objectStore(FILE_STORE).put(copy, record.id);
  await done(tx);
  return record;
}

async function patchRecord(id: string, patch: (record: ModelRecord) => ModelRecord): Promise<ModelRecord | null> {
  const db = await openModelDb();
  const tx = db.transaction(META_STORE, 'readwrite');
  const store = tx.objectStore(META_STORE);
  const current = await wrap(store.get(id) as IDBRequest<ModelRecord | undefined>);
  if (!current) {
    await done(tx);
    return null;
  }
  const next = patch(current);
  store.put(next);
  await done(tx);
  return next;
}

export function renameModel(id: string, rawName: string): Promise<ModelRecord | null> {
  const name = cleanModelName(rawName);
  if (!name) return Promise.reject(new ModelRejectedError('bad-file-name', 'اسم المجسم فاضي'));
  return patchRecord(id, (record) => ({ ...record, name }));
}

export function updateModelDetails(id: string, details: { category?: ModelCategoryId; source?: string; license?: string }): Promise<ModelRecord | null> {
  return patchRecord(id, (record) => ({
    ...record,
    category: details.category && isModelCategory(details.category) ? details.category : record.category,
    source: details.source !== undefined ? details.source.trim().slice(0, 300) : record.source,
    license: details.license !== undefined ? details.license.trim().slice(0, 300) : record.license,
  }));
}

export function setModelThumbnail(id: string, dataUrl: string): Promise<ModelRecord | null> {
  if (!/^data:image\/(jpeg|png|webp);base64,/.test(dataUrl) || dataUrl.length > 400_000) return Promise.resolve(null);
  return patchRecord(id, (record) => ({ ...record, thumbnail: dataUrl }));
}

export async function deleteModel(id: string): Promise<void> {
  const db = await openModelDb();
  const tx = db.transaction([META_STORE, FILE_STORE], 'readwrite');
  tx.objectStore(META_STORE).delete(id);
  tx.objectStore(FILE_STORE).delete(id);
  await done(tx);
}

export function filterModels(models: ModelRecord[], query: string, category: ModelCategoryId | 'all'): ModelRecord[] {
  const needle = query.trim().toLowerCase();
  return models.filter((model) => (category === 'all' || model.category === category) && (!needle || model.name.toLowerCase().includes(needle) || model.source.toLowerCase().includes(needle)));
}

/**
 * Automatic local snapshots of lesson work: document records, folders, page and
 * whiteboard annotations, and the interface preferences stored under `aew:`.
 *
 * Snapshots live in a separate IndexedDB database so a damaged or deleted main
 * library can still be recovered. Stored file bytes (PDF/PPTX) are not copied:
 * the manual export in Data settings remains the full off-device backup.
 */
import type { AnnObj } from './annotations';
import { exportLocalBackup, readAutoBackupSource, saveAnnotationBatch, type DocMeta, type Folder } from './db';

export const AUTO_BACKUP_SETTINGS_KEY = 'aew:auto-backup:v1';
export const AUTO_BACKUP_DB_NAME = 'abu-el-wafa-auto-backup';
export const AUTO_BACKUP_FORMAT = 'abu-el-wafa-auto-backup';
export const AUTO_BACKUP_VERSION = 1;
export const AUTO_BACKUP_MAX_SNAPSHOTS = 3;
/** Above this size a single snapshot is kept instead of the usual rotation. */
export const AUTO_BACKUP_LARGE_SNAPSHOT_BYTES = 40 * 1024 * 1024;
export const AUTO_BACKUP_DEFAULT_INTERVAL_HOURS = 24;
export const AUTO_BACKUP_MIN_INTERVAL_HOURS = 1;
export const AUTO_BACKUP_MAX_INTERVAL_HOURS = 24 * 7;
export const AUTO_BACKUP_MAX_PREFERENCE_BYTES = 200_000;
export const AUTO_BACKUP_INTERVAL_OPTIONS = [6, 12, 24, 72, 168] as const;

const SNAPSHOT_STORE = 'snapshots';
const INDEX_STORE = 'index';

export type AutoBackupStatus = 'idle' | 'saved' | 'skipped' | 'failed';

export interface AutoBackupSettings {
  enabled: boolean;
  intervalHours: number;
  lastRunAt: number | null;
  lastStatus: AutoBackupStatus;
  lastError: string | null;
  lastBytes: number;
  lastSignature: string | null;
  /** Folder chosen by the user (desktop only). Full backups, with PDF bytes, are written here. */
  folderPath: string | null;
  folderSlot: number;
  folderLastAt: number | null;
  folderLastSignature: string | null;
  folderLastError: string | null;
}

export const AUTO_BACKUP_FOLDER_SLOTS = 3;

export interface AutoBackupAnnotationEntry {
  key: string;
  value: { objects: AnnObj[]; updatedAt: number };
}

export interface AutoBackupSource {
  docs: DocMeta[];
  folders: Folder[];
  annotations: AutoBackupAnnotationEntry[];
}

export interface AutoBackupPayload {
  format: string;
  version: number;
  createdAt: number;
  docs: DocMeta[];
  folders: Folder[];
  annotations: AutoBackupAnnotationEntry[];
  preferences: Array<[string, string]>;
}

export interface AutoBackupMeta {
  id: string;
  createdAt: number;
  bytes: number;
  docCount: number;
  annotationPages: number;
  signature: string;
}

export type AutoBackupRunResult =
  | { status: 'disabled' | 'skipped' }
  | { status: 'saved'; id: string; bytes: number }
  | { status: 'failed'; error: string };

export interface AutoBackupRestoreResult {
  restoredDocs: number;
  restoredPages: number;
  missingDocs: number;
}

function settingsStorage(): Storage | null {
  try {
    if (typeof localStorage === 'undefined' || !localStorage) return null;
    return localStorage;
  } catch {
    return null;
  }
}

export function normalizeAutoBackupInterval(hours: unknown): number {
  const value = typeof hours === 'number' && Number.isFinite(hours) ? Math.round(hours) : AUTO_BACKUP_DEFAULT_INTERVAL_HOURS;
  return Math.min(AUTO_BACKUP_MAX_INTERVAL_HOURS, Math.max(AUTO_BACKUP_MIN_INTERVAL_HOURS, value));
}

export function defaultAutoBackupSettings(): AutoBackupSettings {
  return {
    enabled: false,
    intervalHours: AUTO_BACKUP_DEFAULT_INTERVAL_HOURS,
    lastRunAt: null,
    lastStatus: 'idle',
    lastError: null,
    lastBytes: 0,
    lastSignature: null,
    folderPath: null,
    folderSlot: 0,
    folderLastAt: null,
    folderLastSignature: null,
    folderLastError: null,
  };
}

const STATUSES: AutoBackupStatus[] = ['idle', 'saved', 'skipped', 'failed'];

export function normalizeAutoBackupSettings(value: unknown): AutoBackupSettings {
  const fallback = defaultAutoBackupSettings();
  if (!value || typeof value !== 'object') return fallback;
  const raw = value as Partial<Record<keyof AutoBackupSettings, unknown>>;
  const lastRunAt = typeof raw.lastRunAt === 'number' && Number.isFinite(raw.lastRunAt) ? raw.lastRunAt : null;
  const lastStatus = STATUSES.includes(raw.lastStatus as AutoBackupStatus) ? raw.lastStatus as AutoBackupStatus : 'idle';
  return {
    enabled: raw.enabled === true,
    intervalHours: normalizeAutoBackupInterval(raw.intervalHours),
    lastRunAt,
    lastStatus,
    lastError: typeof raw.lastError === 'string' && raw.lastError ? raw.lastError : null,
    lastBytes: typeof raw.lastBytes === 'number' && Number.isFinite(raw.lastBytes) && raw.lastBytes > 0 ? raw.lastBytes : 0,
    lastSignature: typeof raw.lastSignature === 'string' && raw.lastSignature ? raw.lastSignature : null,
    folderPath: typeof raw.folderPath === 'string' && raw.folderPath ? raw.folderPath : null,
    folderSlot: typeof raw.folderSlot === 'number' && Number.isInteger(raw.folderSlot) && raw.folderSlot >= 0 && raw.folderSlot < AUTO_BACKUP_FOLDER_SLOTS ? raw.folderSlot : 0,
    folderLastAt: typeof raw.folderLastAt === 'number' && Number.isFinite(raw.folderLastAt) ? raw.folderLastAt : null,
    folderLastSignature: typeof raw.folderLastSignature === 'string' && raw.folderLastSignature ? raw.folderLastSignature : null,
    folderLastError: typeof raw.folderLastError === 'string' && raw.folderLastError ? raw.folderLastError : null,
  };
}

export function loadAutoBackupSettings(): AutoBackupSettings {
  const storage = settingsStorage();
  if (!storage) return defaultAutoBackupSettings();
  try {
    const text = storage.getItem(AUTO_BACKUP_SETTINGS_KEY);
    if (!text) return defaultAutoBackupSettings();
    return normalizeAutoBackupSettings(JSON.parse(text));
  } catch {
    return defaultAutoBackupSettings();
  }
}

export function saveAutoBackupSettings(patch: Partial<AutoBackupSettings>): AutoBackupSettings {
  const next = normalizeAutoBackupSettings({ ...loadAutoBackupSettings(), ...patch });
  const storage = settingsStorage();
  if (storage) {
    try {
      storage.setItem(AUTO_BACKUP_SETTINGS_KEY, JSON.stringify(next));
    } catch {
      // A full quota must not break drawing; the snapshot itself is what matters.
    }
  }
  return next;
}

export function isAutoBackupDue(settings: AutoBackupSettings, now: number): boolean {
  if (!settings.enabled) return false;
  if (!settings.lastRunAt) return true;
  const intervalMs = normalizeAutoBackupInterval(settings.intervalHours) * 3_600_000;
  return now - settings.lastRunAt >= intervalMs;
}

export function autoBackupSnapshotId(createdAt: number): string {
  return `auto-${createdAt}`;
}

export function autoBackupSignature(source: Pick<AutoBackupSource, 'docs' | 'annotations'>): string {
  let newestDoc = 0;
  for (const doc of source.docs) newestDoc = Math.max(newestDoc, Number(doc.updatedAt) || 0);
  let newestAnnotation = 0;
  for (const entry of source.annotations) {
    const updatedAt = Number(entry.value?.updatedAt);
    if (Number.isFinite(updatedAt)) newestAnnotation = Math.max(newestAnnotation, updatedAt);
  }
  return `${source.docs.length}:${newestDoc}:${source.annotations.length}:${newestAnnotation}`;
}

/** Newest first, keeping `keep` records. Pure so the rotation is testable. */
export function selectSnapshotsToDelete(metas: AutoBackupMeta[], keep: number): string[] {
  const sorted = [...metas].sort((a, b) => b.createdAt - a.createdAt);
  return sorted.slice(Math.max(0, keep)).map((meta) => meta.id);
}

function collectPreferences(): Array<[string, string]> {
  const storage = settingsStorage();
  if (!storage) return [];
  const entries: Array<[string, string]> = [];
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (!key || !key.startsWith('aew:') || key === AUTO_BACKUP_SETTINGS_KEY) continue;
    const value = storage.getItem(key);
    if (value === null || value.length > AUTO_BACKUP_MAX_PREFERENCE_BYTES) continue;
    entries.push([key, value]);
  }
  return entries;
}

/** Recovery records use a different value shape and are not lesson annotations. */
function isLessonAnnotationKey(key: string): boolean {
  return key.includes('::') && !key.includes('::recycle::');
}

export function buildAutoBackupPayload(
  source: AutoBackupSource,
  createdAt: number,
  preferences: Array<[string, string]> = [],
): AutoBackupPayload {
  return {
    format: AUTO_BACKUP_FORMAT,
    version: AUTO_BACKUP_VERSION,
    createdAt,
    docs: source.docs,
    folders: source.folders,
    annotations: source.annotations.filter((entry) => isLessonAnnotationKey(entry.key) && Array.isArray(entry.value?.objects)),
    preferences,
  };
}

let backupDbPromise: Promise<IDBDatabase> | null = null;

export function openAutoBackupDb(): Promise<IDBDatabase> {
  if (!backupDbPromise) {
    backupDbPromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB غير متاح في هذا التطبيق'));
        return;
      }
      const request = indexedDB.open(AUTO_BACKUP_DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(SNAPSHOT_STORE)) db.createObjectStore(SNAPSHOT_STORE, { keyPath: 'id' });
        if (!db.objectStoreNames.contains(INDEX_STORE)) db.createObjectStore(INDEX_STORE, { keyPath: 'id' });
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => db.close();
        resolve(db);
      };
      request.onerror = () => {
        backupDbPromise = null;
        reject(request.error ?? new Error('تعذر فتح قاعدة النسخ التلقائي'));
      };
    });
  }
  return backupDbPromise;
}

async function withStores<T>(
  stores: string[],
  mode: IDBTransactionMode,
  fn: (tx: IDBTransaction) => Promise<T> | T,
): Promise<T> {
  const db = await openAutoBackupDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    let result: T;
    let failed = false;
    Promise.resolve()
      .then(() => fn(tx))
      .then(
        (value) => { result = value; },
        (error) => {
          failed = true;
          try { tx.abort(); } catch { /* already finished */ }
          reject(error);
        },
      );
    tx.oncomplete = () => { if (!failed) resolve(result); };
    tx.onerror = () => { if (!failed) reject(tx.error ?? new Error('فشل حفظ النسخة التلقائية')); };
    tx.onabort = () => { if (!failed) reject(tx.error ?? new Error('أُلغيت عملية حفظ النسخة التلقائية')); };
  });
}

function req<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function listAutoBackupMetas(): Promise<AutoBackupMeta[]> {
  const metas = await withStores([INDEX_STORE], 'readonly', (tx) =>
    req(tx.objectStore(INDEX_STORE).getAll() as IDBRequest<AutoBackupMeta[]>));
  return metas.sort((a, b) => b.createdAt - a.createdAt);
}

export async function readAutoBackupPayload(id: string): Promise<AutoBackupPayload | null> {
  const record = await withStores([SNAPSHOT_STORE], 'readonly', (tx) =>
    req(tx.objectStore(SNAPSHOT_STORE).get(id) as IDBRequest<{ id: string; payload: AutoBackupPayload } | undefined>));
  return record?.payload ?? null;
}

export async function deleteAutoBackup(id: string): Promise<void> {
  await withStores([SNAPSHOT_STORE, INDEX_STORE], 'readwrite', (tx) => {
    tx.objectStore(SNAPSHOT_STORE).delete(id);
    tx.objectStore(INDEX_STORE).delete(id);
  });
}

async function writeAutoBackup(meta: AutoBackupMeta, payload: AutoBackupPayload): Promise<void> {
  await withStores([SNAPSHOT_STORE, INDEX_STORE], 'readwrite', (tx) => {
    tx.objectStore(SNAPSHOT_STORE).put({ id: meta.id, payload });
    tx.objectStore(INDEX_STORE).put(meta);
  });
}

export async function pruneAutoBackups(keep = AUTO_BACKUP_MAX_SNAPSHOTS): Promise<string[]> {
  const metas = await listAutoBackupMetas();
  const doomed = selectSnapshotsToDelete(metas, keep);
  for (const id of doomed) await deleteAutoBackup(id);
  return doomed;
}

export function folderBackupFileName(slot: number): string {
  return `abu-el-wafa-auto-backup-${(slot % AUTO_BACKUP_FOLDER_SLOTS) + 1}.json`;
}

export function joinBackupPath(folder: string, name: string): string {
  const separator = folder.includes('\\') && !folder.includes('/') ? '\\' : '/';
  return `${folder.replace(/[\\/]+$/, '')}${separator}${name}`;
}

export type FolderBackupWriter = (folder: string, fileName: string, bytes: Uint8Array) => Promise<void>;

export const ANDROID_FOLDER_PREFIX = 'android-tree:';

export interface AndroidBackupFolder { uri: string; documentTopTreeUri: string | null; name: string }

export function encodeAndroidFolder(folder: AndroidBackupFolder): string {
  return `${ANDROID_FOLDER_PREFIX}${JSON.stringify(folder)}`;
}

export function decodeAndroidFolder(value: string): AndroidBackupFolder | null {
  if (!value.startsWith(ANDROID_FOLDER_PREFIX)) return null;
  try {
    const parsed = JSON.parse(value.slice(ANDROID_FOLDER_PREFIX.length)) as Partial<AndroidBackupFolder>;
    if (typeof parsed.uri !== 'string' || !parsed.uri) return null;
    return {
      uri: parsed.uri,
      documentTopTreeUri: typeof parsed.documentTopTreeUri === 'string' ? parsed.documentTopTreeUri : null,
      name: typeof parsed.name === 'string' ? parsed.name : parsed.uri,
    };
  } catch {
    return null;
  }
}

/** Text shown in settings for the chosen folder. */
export function describeAutoBackupFolder(value: string | null): string {
  if (!value) return '';
  return decodeAndroidFolder(value)?.name ?? value;
}

const toBase64 = (text: string) => {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
};

async function defaultFolderWriter(folder: string, fileName: string, bytes: Uint8Array): Promise<void> {
  const android = decodeAndroidFolder(folder);
  if (android) {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('auto_backup_write', bytes, {
      headers: {
        'x-folder-uri': toBase64(android.uri),
        'x-folder-top': toBase64(android.documentTopTreeUri ?? ''),
        'x-file-name': fileName,
      },
    });
    return;
  }
  const { writeFile } = await import('@tauri-apps/plugin-fs');
  await writeFile(joinBackupPath(folder, fileName), bytes);
}

const DEFAULT_BACKUP_FOLDER_NAME = 'Abu El Wafa Studio/backups';

/**
 * Desktop builds keep a copy of every snapshot in the user's Documents folder,
 * outside the webview profile, so resetting or evicting the webview storage
 * cannot take the backup with it. Android needs a folder permission the user
 * grants once, so it keeps the folder picker instead.
 */
export async function ensureDefaultBackupFolder(): Promise<string | null> {
  if (!folderBackupSupported() || /android/i.test(navigator.userAgent)) return null;
  const settings = loadAutoBackupSettings();
  if (settings.folderPath) return settings.folderPath;
  try {
    const [{ documentDir }, fs] = await Promise.all([
      import('@tauri-apps/api/path'),
      import('@tauri-apps/plugin-fs'),
    ]);
    const folder = joinBackupPath(await documentDir(), DEFAULT_BACKUP_FOLDER_NAME);
    try { await fs.mkdir(folder, { recursive: true }); } catch { /* already there */ }
    saveAutoBackupSettings({ folderPath: folder, folderLastSignature: null, folderLastError: null });
    return folder;
  } catch {
    return null;
  }
}

/** The Windows app (folder dialog) and the Android app (persisted folder permission). */
export function folderBackupSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return '__TAURI_INTERNALS__' in window;
}

/** Opens the native folder picker and remembers the choice. Returns null if cancelled. */
export async function chooseAutoBackupFolder(): Promise<string | null> {
  if (/android/i.test(navigator.userAgent)) {
    const { invoke } = await import('@tauri-apps/api/core');
    const folder = await invoke<AndroidBackupFolder | null>('auto_backup_pick_folder');
    if (!folder) return null;
    const stored = encodeAndroidFolder(folder);
    saveAutoBackupSettings({ folderPath: stored, folderLastSignature: null, folderLastError: null });
    return stored;
  }
  const { open } = await import('@tauri-apps/plugin-dialog');
  const picked = await open({ directory: true, multiple: false, title: 'اختر مجلد النسخ الاحتياطي التلقائي' });
  if (typeof picked !== 'string' || !picked) return null;
  saveAutoBackupSettings({ folderPath: picked, folderLastSignature: null, folderLastError: null });
  return picked;
}

async function writeFolderBackup(
  settings: AutoBackupSettings,
  signature: string,
  now: number,
  writer: FolderBackupWriter,
): Promise<void> {
  const folder = settings.folderPath;
  if (!folder) return;
  if (settings.folderLastSignature === signature && !settings.folderLastError) return;
  try {
    const blob = await exportLocalBackup();
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const slot = settings.folderSlot % AUTO_BACKUP_FOLDER_SLOTS;
    await writer(folder, folderBackupFileName(slot), bytes);
    saveAutoBackupSettings({
      folderSlot: (slot + 1) % AUTO_BACKUP_FOLDER_SLOTS,
      folderLastAt: now,
      folderLastSignature: signature,
      folderLastError: null,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    saveAutoBackupSettings({ folderLastError: message || 'تعذرت الكتابة في المجلد المختار' });
  }
}

/**
 * Runs one automatic snapshot when it is due, or unconditionally with `force`.
 * Unchanged lesson data is not duplicated: the run reports `skipped` instead.
 */
export async function runAutoBackup(options: { force?: boolean; now?: number; folderWriter?: FolderBackupWriter } = {}): Promise<AutoBackupRunResult> {
  const now = options.now ?? Date.now();
  const settings = loadAutoBackupSettings();
  if (!options.force && !isAutoBackupDue(settings, now)) {
    return { status: settings.enabled ? 'skipped' : 'disabled' };
  }
  try {
    const source = await readAutoBackupSource();
    const signature = autoBackupSignature(source);
    const writer = options.folderWriter ?? (folderBackupSupported() ? defaultFolderWriter : null);
  if (writer && !options.folderWriter) await ensureDefaultBackupFolder();
    if (settings.lastSignature === signature && settings.lastStatus === 'saved') {
      saveAutoBackupSettings({ lastRunAt: now, lastStatus: 'skipped', lastError: null });
      if (writer) await writeFolderBackup(loadAutoBackupSettings(), signature, now, writer);
      return { status: 'skipped' };
    }
    const payload = buildAutoBackupPayload(source, now, collectPreferences());
    const bytes = new TextEncoder().encode(JSON.stringify(payload)).length;
    const meta: AutoBackupMeta = {
      id: autoBackupSnapshotId(now),
      createdAt: now,
      bytes,
      docCount: payload.docs.length,
      annotationPages: payload.annotations.length,
      signature,
    };
    await writeAutoBackup(meta, payload);
    await pruneAutoBackups(bytes > AUTO_BACKUP_LARGE_SNAPSHOT_BYTES ? 1 : AUTO_BACKUP_MAX_SNAPSHOTS);
    saveAutoBackupSettings({
      lastRunAt: now,
      lastStatus: 'saved',
      lastError: null,
      lastBytes: bytes,
      lastSignature: signature,
    });
    if (writer) await writeFolderBackup(loadAutoBackupSettings(), signature, now, writer);
    return { status: 'saved', id: meta.id, bytes };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    saveAutoBackupSettings({ lastRunAt: now, lastStatus: 'failed', lastError: message });
    return { status: 'failed', error: message };
  }
}

/**
 * Restores the annotations of a snapshot onto documents that still exist.
 * Current annotations for the restored pages are replaced; file bytes are untouched.
 */
export async function restoreAutoBackupSnapshot(id: string): Promise<AutoBackupRestoreResult> {
  const payload = await readAutoBackupPayload(id);
  if (!payload) throw new Error('النسخة التلقائية غير موجودة');
  const current = await readAutoBackupSource();
  const existing = new Set(current.docs.map((doc) => doc.id));
  const missing = new Set<string>();
  const byDoc = new Map<string, Array<[string, AnnObj[]]>>();
  for (const entry of payload.annotations) {
    const docId = entry.key.split('::')[0];
    const objects = entry.value?.objects;
    if (!Array.isArray(objects) || objects.length === 0) continue;
    if (!existing.has(docId)) {
      missing.add(docId);
      continue;
    }
    const entries = byDoc.get(docId) ?? [];
    entries.push([entry.key, objects]);
    byDoc.set(docId, entries);
  }
  let restoredPages = 0;
  for (const [docId, entries] of byDoc) {
    await saveAnnotationBatch(docId, entries);
    restoredPages += entries.length;
  }
  return { restoredDocs: byDoc.size, restoredPages, missingDocs: missing.size };
}

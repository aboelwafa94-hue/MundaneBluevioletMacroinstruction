/**
 * Moves ONE lesson (book file, annotations, whiteboard pages, saved view position and
 * per-document settings) between devices as a single file. Importing never touches any
 * other document in the library.
 */
import type { AnnObj } from './annotations';
import { decryptBackupText, encryptBackupText, isEncryptedBackupEnvelope } from './backup-crypto';
import { getDoc, lessonBlobToBase64, listDocs, readLessonSource, writeLessonRecords, type DocMeta } from './db';

export const LESSON_PACKAGE_FORMAT = 'abu-el-wafa-lesson';
export const LESSON_PACKAGE_VERSION = 1;

export interface LessonPackage {
  format: typeof LESSON_PACKAGE_FORMAT;
  version: number;
  exportedAt: string;
  doc: DocMeta;
  blob: { type: string; data: string } | null;
  annotations: Array<{ key: string; value: { objects: AnnObj[]; updatedAt: number } }>;
  preferences: Array<[string, string]>;
}

export type LessonImportMode = 'copy' | 'replace';

export interface LessonImportResult {
  status: 'imported';
  docId: string;
  title: string;
  pages: number;
  mode: LessonImportMode;
  existed: boolean;
}

export function lessonFileName(title: string, date = new Date()): string {
  const safe = title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'lesson';
  return `${safe}-${date.toISOString().slice(0, 10)}.lesson.json`;
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' || !localStorage ? null : localStorage;
  } catch {
    return null;
  }
}

export function collectLessonPreferences(docId: string): Array<[string, string]> {
  const store = storage();
  if (!store) return [];
  const out: Array<[string, string]> = [];
  for (let index = 0; index < store.length; index += 1) {
    const key = store.key(index);
    if (!key || !key.startsWith('aew:') || !key.includes(docId)) continue;
    const value = store.getItem(key);
    if (value !== null && value.length <= 200_000) out.push([key, value]);
  }
  return out;
}

export function remapLessonKey(key: string, fromId: string, toId: string): string {
  return fromId === toId ? key : key.split(fromId).join(toId);
}

export async function exportLessonPackage(docId: string, options?: { passphrase?: string }): Promise<{ blob: Blob; fileName: string; pages: number }> {
  const source = await readLessonSource(docId);
  if (!source) throw new Error('الدرس غير موجود في المكتبة');
  const annotations = source.annotations.filter((entry) => !entry.key.includes('::recycle::') && Array.isArray(entry.value?.objects));
  const payload: LessonPackage = {
    format: LESSON_PACKAGE_FORMAT,
    version: LESSON_PACKAGE_VERSION,
    exportedAt: new Date().toISOString(),
    doc: source.doc,
    blob: source.blob ? { type: source.blob.type, data: await lessonBlobToBase64(source.blob) } : null,
    annotations,
    preferences: collectLessonPreferences(docId),
  };
  const text = JSON.stringify(payload);
  const body = options?.passphrase ? await encryptBackupText(text, options.passphrase) : text;
  return { blob: new Blob([body], { type: 'application/json' }), fileName: lessonFileName(source.doc.title), pages: annotations.length };
}

export function isLessonPackage(value: unknown): value is LessonPackage {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<LessonPackage>;
  return item.format === LESSON_PACKAGE_FORMAT
    && item.version === LESSON_PACKAGE_VERSION
    && !!item.doc && typeof item.doc.id === 'string' && item.doc.id.length > 0
    && typeof item.doc.title === 'string'
    && Array.isArray(item.annotations) && Array.isArray(item.preferences);
}

export async function readLessonPackageFile(file: Blob, passphrase = ''): Promise<{ lesson: LessonPackage; encrypted: boolean }> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    throw new Error('الملف ليس ملف درس صالح');
  }
  const encrypted = isEncryptedBackupEnvelope(parsed);
  if (encrypted) parsed = JSON.parse(await decryptBackupText(parsed as Parameters<typeof decryptBackupText>[0], passphrase));
  if (!isLessonPackage(parsed)) throw new Error('الملف ليس ملف درس صالح (قد يكون نسخة احتياطية كاملة)');
  return { lesson: parsed, encrypted };
}

export async function isEncryptedLessonFile(file: Blob): Promise<boolean> {
  try {
    return isEncryptedBackupEnvelope(JSON.parse(await file.text()));
  } catch {
    return false;
  }
}

function base64ToBlob(data: string, type: string): Blob {
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return new Blob([bytes], { type });
}

function newDocId(): string {
  const random = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `lesson-${random}`;
}

/**
 * `copy` (default) always adds a new document, even when the same lesson already exists.
 * `replace` updates the existing document with the same id (its annotations and view are
 * replaced by the package's); if it does not exist, the lesson is simply added.
 */
export async function importLessonPackage(lesson: LessonPackage, mode: LessonImportMode = 'copy'): Promise<LessonImportResult> {
  const existed = !!(await getDoc(lesson.doc.id));
  const replace = mode === 'replace' && existed;
  const targetId = existed && !replace ? newDocId() : lesson.doc.id;
  const now = Date.now();
  const meta: DocMeta = {
    ...lesson.doc,
    id: targetId,
    folderId: null,
    title: existed && !replace ? `${lesson.doc.title} (نسخة)` : lesson.doc.title,
    updatedAt: now,
    kind: lesson.doc.kind ?? 'pdf',
  };
  const annotations = lesson.annotations
    .filter((entry) => entry.key.startsWith(`${lesson.doc.id}::`) && Array.isArray(entry.value?.objects))
    .map((entry) => ({ key: remapLessonKey(entry.key, lesson.doc.id, targetId), value: entry.value }));
  const blob = lesson.blob ? base64ToBlob(lesson.blob.data, lesson.blob.type) : undefined;
  await writeLessonRecords({ meta, blob, annotations, replaceExisting: replace });
  const store = storage();
  if (store) {
    for (const [key, value] of lesson.preferences) {
      if (!key.startsWith('aew:') || !key.includes(lesson.doc.id)) continue;
      try { store.setItem(remapLessonKey(key, lesson.doc.id, targetId), value); } catch { /* quota */ }
    }
  }
  return { status: 'imported', docId: targetId, title: meta.title, pages: annotations.length, mode: replace ? 'replace' : 'copy', existed };
}

export async function listLessonChoices(): Promise<DocMeta[]> {
  const docs = await listDocs();
  return docs.sort((a, b) => (b.openedAt ?? b.updatedAt) - (a.openedAt ?? a.updatedAt));
}

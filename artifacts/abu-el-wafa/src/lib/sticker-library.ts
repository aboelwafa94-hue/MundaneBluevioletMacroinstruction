import { deleteBlob, getBlob, putBlob, uid } from './db';
import { normalizeImageCrop, type ImageCropInsets } from './annotations';
import { localImageDimensionsError, localImageFileError, type ImageSize } from './local-image-placement';
import { createStoredZip, MAX_STICKER_ARCHIVE_BYTES, readStoredZip, type StickerArchiveEntry } from './sticker-archive';

export const STICKER_LIBRARY_KEY = 'aew:sticker-library:v1';
export const STICKER_IMAGE_PREFIX = 'aew:sticker-image:';
export const STICKER_LIBRARY_EVENT = 'aew:sticker-library-change';

export type StickerGroup = { id: string; name: string; icon: string; order: number; createdAt: number };
export type StickerItem = {
  id: string;
  name: string;
  description: string;
  tags: string[];
  groupId: string | null;
  currentBlobKey: string;
  originalBlobKey: string;
  mimeType: string;
  width: number;
  height: number;
  crop: ImageCropInsets;
  order: number;
  favorite: boolean;
  lastUsedAt: number | null;
  createdAt: number;
  updatedAt: number;
};
export type StickerLibrary = { version: 1; items: StickerItem[]; groups: StickerGroup[] };
export type StickerImportMode = 'merge' | 'replace';
export type StickerCrop = ImageCropInsets;

const MAX_STICKERS = 5_000;
const MAX_TAGS = 30;
const MAX_NAME_LENGTH = 160;
const MAX_DESCRIPTION_LENGTH = 1_000;
const MAX_IMAGE_PIXELS_FOR_EDITING = 12_000_000;

type StickerArchiveItem = Omit<StickerItem, 'currentBlobKey' | 'originalBlobKey'> & {
  currentPath: string;
  originalPath: string;
  originalMimeType: string;
};
type StickerArchiveManifest = {
  format: 'abu-el-wafa-sticker-library';
  version: 1;
  exportedAt: string;
  library: { version: 1; groups: StickerGroup[]; items: StickerArchiveItem[] };
};

const emptyLibrary = (): StickerLibrary => ({ version: 1, items: [], groups: [] });
const safeId = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(value);
const safeBlobKey = (value: unknown): value is string => typeof value === 'string'
  && value.startsWith(STICKER_IMAGE_PREFIX) && value.length <= 180;
const clampFraction = (value: unknown) => typeof value === 'number' && Number.isFinite(value)
  ? Math.max(0, Math.min(0.95, value)) : 0;

function normalizeStickerItem(value: unknown): StickerItem | null {
  if (!value || typeof value !== 'object') return null;
  const item = value as Partial<StickerItem>;
  if (!safeId(item.id) || !safeBlobKey(item.currentBlobKey) || !safeBlobKey(item.originalBlobKey)) return null;
  const width = Number(item.width);
  const height = Number(item.height);
  return {
    id: item.id,
    name: typeof item.name === 'string' && item.name.trim() ? item.name.trim().slice(0, MAX_NAME_LENGTH) : 'ملصق',
    description: typeof item.description === 'string' ? item.description.slice(0, MAX_DESCRIPTION_LENGTH) : '',
    tags: Array.isArray(item.tags) ? [...new Set(item.tags.filter((tag): tag is string => typeof tag === 'string').map((tag) => tag.trim()).filter(Boolean).map((tag) => tag.slice(0, 40)))].slice(0, MAX_TAGS) : [],
    groupId: safeId(item.groupId) ? item.groupId : null,
    currentBlobKey: item.currentBlobKey,
    originalBlobKey: item.originalBlobKey,
    mimeType: typeof item.mimeType === 'string' && item.mimeType.startsWith('image/') ? item.mimeType : 'image/png',
    width: Number.isFinite(width) && width > 0 ? Math.round(width) : 1,
    height: Number.isFinite(height) && height > 0 ? Math.round(height) : 1,
    crop: normalizeImageCrop(item.crop),
    order: Number.isFinite(Number(item.order)) ? Math.max(0, Math.round(Number(item.order))) : 0,
    favorite: item.favorite === true,
    lastUsedAt: Number.isFinite(Number(item.lastUsedAt)) && Number(item.lastUsedAt) > 0 ? Number(item.lastUsedAt) : null,
    createdAt: Number.isFinite(Number(item.createdAt)) ? Number(item.createdAt) : Date.now(),
    updatedAt: Number.isFinite(Number(item.updatedAt)) ? Number(item.updatedAt) : Date.now(),
  };
}

export function normalizeStickerLibrary(value: unknown): StickerLibrary {
  if (!value || typeof value !== 'object') return emptyLibrary();
  const source = value as Partial<StickerLibrary>;
  const groups: StickerGroup[] = [];
  const groupIds = new Set<string>();
  if (Array.isArray(source.groups)) {
    for (const entry of source.groups) {
      if (!entry || typeof entry !== 'object') continue;
      const group = entry as Partial<StickerGroup>;
      if (!safeId(group.id) || groupIds.has(group.id) || typeof group.name !== 'string' || !group.name.trim()) continue;
      groups.push({
        id: group.id,
        name: group.name.trim().slice(0, MAX_NAME_LENGTH),
        icon: typeof group.icon === 'string' && group.icon.trim() ? group.icon.trim().slice(0, 12) : '📁',
        order: Number.isFinite(Number(group.order)) ? Math.max(0, Math.round(Number(group.order))) : groups.length,
        createdAt: Number.isFinite(Number(group.createdAt)) ? Number(group.createdAt) : Date.now(),
      });
      groupIds.add(group.id);
    }
  }
  const items: StickerItem[] = [];
  const itemIds = new Set<string>();
  if (Array.isArray(source.items)) {
    for (const entry of source.items.slice(0, MAX_STICKERS)) {
      const item = normalizeStickerItem(entry);
      if (!item || itemIds.has(item.id)) continue;
      item.groupId = item.groupId && groupIds.has(item.groupId) ? item.groupId : null;
      items.push(item);
      itemIds.add(item.id);
    }
  }
  return { version: 1, groups, items };
}

export function readStickerLibrary(): StickerLibrary {
  try {
    const raw = localStorage.getItem(STICKER_LIBRARY_KEY);
    if (raw === null) return emptyLibrary();
    const library = normalizeStickerLibrary(JSON.parse(raw));
    const serialized = JSON.stringify(library);
    if (serialized !== raw) localStorage.setItem(STICKER_LIBRARY_KEY, serialized);
    return library;
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new Error('تعذر قراءة مكتبة الملصقات المحلية؛ لم يتم حذف بياناتها.');
    }
    throw error;
  }
}

export function saveStickerLibrary(value: StickerLibrary): StickerLibrary {
  const library = normalizeStickerLibrary(value);
  localStorage.setItem(STICKER_LIBRARY_KEY, JSON.stringify(library));
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(STICKER_LIBRARY_EVENT));
  return library;
}

export function subscribeStickerLibrary(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onChange = () => listener();
  const onStorage = (event: StorageEvent) => {
    if (event.key === STICKER_LIBRARY_KEY || event.key === null) listener();
  };
  window.addEventListener(STICKER_LIBRARY_EVENT, onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(STICKER_LIBRARY_EVENT, onChange);
    window.removeEventListener('storage', onStorage);
  };
}

export async function getStickerBlob(itemOrKey: StickerItem | string, original = false): Promise<Blob | undefined> {
  if (typeof itemOrKey === 'string') return getBlob(itemOrKey);
  return getBlob(original ? itemOrKey.originalBlobKey : itemOrKey.currentBlobKey);
}

export async function getStickerFile(item: StickerItem): Promise<File> {
  const blob = await getStickerBlob(item);
  if (!blob) throw new Error(`الصورة «${item.name}» غير موجودة في التخزين المحلي.`);
  const mimeType = blob.type || item.mimeType;
  const extension = mimeType === 'image/jpeg' ? '.jpg'
    : mimeType === 'image/webp' ? '.webp'
      : mimeType === 'image/gif' ? '.gif'
        : mimeType === 'image/svg+xml' ? '.svg' : '.png';
  const baseName = item.name.replace(/\.[a-z0-9]{2,5}$/i, '');
  const fileName = `${baseName || 'sticker'}${extension}`;
  return new File([blob], fileName, { type: mimeType });
}

export async function getStickerImageSize(blob: Blob): Promise<ImageSize> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(blob);
      const size = { width: bitmap.width, height: bitmap.height };
      bitmap.close();
      return size;
    } catch {
      // Some WebViews cannot decode SVG or a newer image format with createImageBitmap.
    }
  }
  if (typeof document === 'undefined') throw new Error('تعذر قراءة أبعاد الصورة في هذا الجهاز.');
  const url = URL.createObjectURL(blob);
  try {
    return await new Promise<ImageSize>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
      image.onerror = () => reject(new Error('تعذر قراءة أبعاد الصورة.'));
      image.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function addSticker(
  file: File,
  options: { name?: string; description?: string; tags?: string[]; groupId?: string | null; size?: ImageSize } = {},
): Promise<StickerItem> {
  const fileError = localImageFileError(file);
  if (fileError) throw new Error(fileError);
  const size = options.size ?? await getStickerImageSize(file);
  const dimensionsError = localImageDimensionsError(size);
  if (dimensionsError) throw new Error(dimensionsError);
  const library = readStickerLibrary();
  if (library.items.length >= MAX_STICKERS) throw new Error('وصلت مكتبة الملصقات إلى الحد الأقصى.');
  const groupId = options.groupId && library.groups.some((group) => group.id === options.groupId) ? options.groupId : null;
  const id = uid();
  const blobKey = `${STICKER_IMAGE_PREFIX}${uid()}`;
  const now = Date.now();
  await putBlob(blobKey, file);
  const item: StickerItem = {
    id,
    name: options.name?.trim().slice(0, MAX_NAME_LENGTH) || file.name || 'ملصق جديد',
    description: options.description?.slice(0, MAX_DESCRIPTION_LENGTH) ?? '',
    tags: (options.tags ?? []).map((tag) => tag.trim()).filter(Boolean).slice(0, MAX_TAGS),
    groupId,
    currentBlobKey: blobKey,
    originalBlobKey: blobKey,
    mimeType: file.type || 'image/png',
    width: size.width,
    height: size.height,
    crop: { left: 0, top: 0, right: 0, bottom: 0 },
    order: library.items.length,
    favorite: false,
    lastUsedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  try {
    saveStickerLibrary({ ...library, items: [...library.items, item] });
    return item;
  } catch (error) {
    await deleteBlob(blobKey);
    throw error;
  }
}

export function updateSticker(id: string, patch: Partial<Pick<StickerItem, 'name' | 'description' | 'tags' | 'groupId' | 'crop' | 'order' | 'favorite' | 'lastUsedAt'>>): StickerItem | null {
  const library = readStickerLibrary();
  const current = library.items.find((item) => item.id === id);
  if (!current) return null;
  const next = normalizeStickerItem({ ...current, ...patch, updatedAt: Date.now() });
  if (!next) return null;
  next.groupId = next.groupId && library.groups.some((group) => group.id === next.groupId) ? next.groupId : null;
  saveStickerLibrary({ ...library, items: library.items.map((item) => item.id === id ? next : item) });
  return next;
}

async function deleteUnreferencedStickerBlobs(previousItems: StickerItem[], allNextItems: StickerItem[]) {
  const retained = new Set(allNextItems.flatMap((item) => [item.currentBlobKey, item.originalBlobKey]));
  const removed = new Set(previousItems.flatMap((item) => [item.currentBlobKey, item.originalBlobKey]).filter((key) => !retained.has(key)));
  for (const key of removed) await deleteBlob(key);
}

export async function removeSticker(id: string): Promise<void> {
  const library = readStickerLibrary();
  const removed = library.items.find((item) => item.id === id);
  if (!removed) return;
  const items = library.items.filter((item) => item.id !== id);
  saveStickerLibrary({ ...library, items });
  await deleteUnreferencedStickerBlobs([removed], items);
}

export async function replaceStickerImage(id: string, file: File, size?: ImageSize): Promise<StickerItem> {
  const fileError = localImageFileError(file);
  if (fileError) throw new Error(fileError);
  const dimensions = size ?? await getStickerImageSize(file);
  const dimensionsError = localImageDimensionsError(dimensions);
  if (dimensionsError) throw new Error(dimensionsError);
  const library = readStickerLibrary();
  const previous = library.items.find((item) => item.id === id);
  if (!previous) throw new Error('الملصق غير موجود.');
  const blobKey = `${STICKER_IMAGE_PREFIX}${uid()}`;
  await putBlob(blobKey, file);
  const updated: StickerItem = {
    ...previous,
    currentBlobKey: blobKey,
    originalBlobKey: blobKey,
    mimeType: file.type || 'image/png',
    width: dimensions.width,
    height: dimensions.height,
    crop: { left: 0, top: 0, right: 0, bottom: 0 },
    updatedAt: Date.now(),
  };
  try {
    saveStickerLibrary({ ...library, items: library.items.map((item) => item.id === id ? updated : item) });
  } catch (error) {
    await deleteBlob(blobKey);
    throw error;
  }
  await deleteUnreferencedStickerBlobs([previous], library.items.map((item) => item.id === id ? updated : item));
  return updated;
}

export function createStickerGroup(name: string, icon = '📁'): StickerGroup {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('اكتب اسمًا للمجموعة.');
  const library = readStickerLibrary();
  if (library.groups.some((group) => group.name.toLocaleLowerCase() === trimmed.toLocaleLowerCase())) {
    throw new Error('يوجد مجموعة بهذا الاسم بالفعل.');
  }
  const group = {
    id: uid(),
    name: trimmed.slice(0, MAX_NAME_LENGTH),
    icon: icon.trim().slice(0, 12) || '📁',
    order: library.groups.length,
    createdAt: Date.now(),
  };
  saveStickerLibrary({ ...library, groups: [...library.groups, group] });
  return group;
}

export function renameStickerGroup(id: string, name: string, icon?: string): StickerGroup {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('اكتب اسمًا للمجموعة.');
  const library = readStickerLibrary();
  const current = library.groups.find((group) => group.id === id);
  if (!current) throw new Error('المجموعة غير موجودة.');
  if (library.groups.some((group) => group.id !== id && group.name.toLocaleLowerCase() === trimmed.toLocaleLowerCase())) {
    throw new Error('يوجد مجموعة بهذا الاسم بالفعل.');
  }
  const updated = {
    ...current,
    name: trimmed.slice(0, MAX_NAME_LENGTH),
    ...(icon !== undefined ? { icon: icon.trim().slice(0, 12) || '📁' } : {}),
  };
  saveStickerLibrary({ ...library, groups: library.groups.map((group) => group.id === id ? updated : group) });
  return updated;
}

export function moveStickerGroup(id: string, direction: -1 | 1): void {
  const library = readStickerLibrary();
  const ordered = [...library.groups].sort((a, b) => a.order - b.order || a.createdAt - b.createdAt);
  const index = ordered.findIndex((group) => group.id === id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= ordered.length) return;
  [ordered[index], ordered[target]] = [ordered[target]!, ordered[index]!];
  saveStickerLibrary({ ...library, groups: ordered.map((group, order) => ({ ...group, order })) });
}

export function setStickerFavorite(id: string, favorite: boolean): StickerItem | null {
  return updateSticker(id, { favorite });
}

export function recordStickerUse(id: string, usedAt = Date.now()): StickerItem | null {
  return updateSticker(id, { lastUsedAt: usedAt });
}

export function assignStickersToGroup(ids: string[], groupId: string | null): void {
  const library = readStickerLibrary();
  if (groupId !== null && !library.groups.some((group) => group.id === groupId)) {
    throw new Error('المجموعة غير موجودة.');
  }
  const selectedIds = new Set(ids);
  saveStickerLibrary({
    ...library,
    items: library.items.map((item) => selectedIds.has(item.id) ? { ...item, groupId, updatedAt: Date.now() } : item),
  });
}

export function removeStickerGroup(id: string): void {
  const library = readStickerLibrary();
  saveStickerLibrary({
    ...library,
    groups: library.groups.filter((group) => group.id !== id),
    items: library.items.map((item) => item.groupId === id ? { ...item, groupId: null } : item),
  });
}

export async function restoreStickerOriginal(id: string): Promise<StickerItem> {
  const library = readStickerLibrary();
  const previous = library.items.find((item) => item.id === id);
  if (!previous) throw new Error('الملصق غير موجود.');
  if (previous.currentBlobKey === previous.originalBlobKey) return previous;
  const original = await getBlob(previous.originalBlobKey);
  if (!original) throw new Error('النسخة الأصلية غير موجودة في التخزين المحلي.');
  const updated = { ...previous, currentBlobKey: previous.originalBlobKey, mimeType: original.type || previous.mimeType, updatedAt: Date.now() };
  saveStickerLibrary({ ...library, items: library.items.map((item) => item.id === id ? updated : item) });
  await deleteUnreferencedStickerBlobs([previous], library.items.map((item) => item.id === id ? updated : item));
  return updated;
}

export function applyColorKey(
  pixels: Uint8ClampedArray,
  sample: { r: number; g: number; b: number },
  tolerance: number,
  softness = 28,
): Uint8ClampedArray {
  const threshold = Math.max(0, Math.min(255, tolerance));
  const feather = Math.max(1, Math.min(100, softness));
  for (let index = 0; index + 3 < pixels.length; index += 4) {
    const dr = pixels[index]! - sample.r;
    const dg = pixels[index + 1]! - sample.g;
    const db = pixels[index + 2]! - sample.b;
    const distance = Math.sqrt(dr * dr + dg * dg + db * db);
    if (distance <= threshold) pixels[index + 3] = 0;
    else if (distance < threshold + feather) {
      pixels[index + 3] = Math.round(pixels[index + 3]! * ((distance - threshold) / feather));
    }
  }
  return pixels;
}

export async function removeStickerBackground(
  id: string,
  color: { r: number; g: number; b: number },
  tolerance: number,
): Promise<StickerItem> {
  if (typeof document === 'undefined' || typeof createImageBitmap !== 'function') {
    throw new Error('إزالة الخلفية المحلية غير متاحة على هذا الجهاز.');
  }
  const library = readStickerLibrary();
  const previous = library.items.find((item) => item.id === id);
  if (!previous) throw new Error('الملصق غير موجود.');
  const source = await getBlob(previous.originalBlobKey);
  if (!source) throw new Error('النسخة الأصلية غير موجودة في التخزين المحلي.');
  const bitmap = await createImageBitmap(source);
  try {
    if (bitmap.width * bitmap.height > MAX_IMAGE_PIXELS_FOR_EDITING) {
      throw new Error('الصورة كبيرة جدًا للمعالجة المحلية الآمنة؛ استخدم صورة لا تتجاوز 12 ميجابكسل.');
    }
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('تعذر تجهيز مساحة معالجة الصورة.');
    context.drawImage(bitmap, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    applyColorKey(pixels.data, color, tolerance);
    context.putImageData(pixels, 0, 0);
    const output = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('تعذر حفظ الصورة بعد المعالجة.')), 'image/png');
    });
    const nextBlobKey = `${STICKER_IMAGE_PREFIX}${uid()}`;
    await putBlob(nextBlobKey, output);
    const updated = { ...previous, currentBlobKey: nextBlobKey, mimeType: 'image/png', updatedAt: Date.now() };
    try {
      saveStickerLibrary({ ...library, items: library.items.map((item) => item.id === id ? updated : item) });
    } catch (error) {
      await deleteBlob(nextBlobKey);
      throw error;
    }
    await deleteUnreferencedStickerBlobs([previous], library.items.map((item) => item.id === id ? updated : item));
    return updated;
  } finally {
    bitmap.close();
  }
}

function toPath(id: string, kind: 'current' | 'original', mimeType: string): string {
  const extension = mimeType === 'image/jpeg' ? 'jpg'
    : mimeType === 'image/webp' ? 'webp'
      : mimeType === 'image/gif' ? 'gif'
        : mimeType === 'image/svg+xml' ? 'svg' : 'png';
  return `images/${id}-${kind}.${extension}`;
}

async function blobEntry(path: string, blobKey: string): Promise<StickerArchiveEntry> {
  const blob = await getBlob(blobKey);
  if (!blob) throw new Error('تعذر تصدير المكتبة؛ إحدى صورها غير موجودة محليًا.');
  return { name: path, data: new Uint8Array(await blob.arrayBuffer()) };
}

async function exportStickerCollectionZip(library: StickerLibrary): Promise<Blob> {
  const entries: StickerArchiveEntry[] = [];
  const items: StickerArchiveItem[] = [];
  for (const item of library.items) {
    const currentPath = toPath(item.id, 'current', item.mimeType);
    const originalPath = item.currentBlobKey === item.originalBlobKey
      ? currentPath
      : toPath(item.id, 'original', (await getBlob(item.originalBlobKey))?.type ?? item.mimeType);
    entries.push(await blobEntry(currentPath, item.currentBlobKey));
    if (originalPath !== currentPath) entries.push(await blobEntry(originalPath, item.originalBlobKey));
    const { currentBlobKey: _current, originalBlobKey: _original, ...metadata } = item;
    const originalBlob = await getBlob(item.originalBlobKey);
    if (!originalBlob) throw new Error(`الصورة الأصلية للملصق «${item.name}» غير موجودة محليًا.`);
    items.push({ ...metadata, currentPath, originalPath, originalMimeType: originalBlob.type || item.mimeType });
  }
  const manifest: StickerArchiveManifest = {
    format: 'abu-el-wafa-sticker-library',
    version: 1,
    exportedAt: new Date().toISOString(),
    library: {
      version: 1,
      groups: [...library.groups].sort((a, b) => a.order - b.order || a.createdAt - b.createdAt),
      items,
    },
  };
  entries.unshift({ name: 'manifest.json', data: new TextEncoder().encode(JSON.stringify(manifest)) });
  if (entries.reduce((sum, entry) => sum + entry.data.byteLength, 0) > MAX_STICKER_ARCHIVE_BYTES) {
    throw new Error('حجم مكتبة الملصقات أكبر من الحد المسموح للتصدير.');
  }
  const zip = createStoredZip(entries);
  const zipBuffer = zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.byteLength) as ArrayBuffer;
  return new Blob([zipBuffer], { type: 'application/zip' });
}

export async function exportStickerLibraryZip(): Promise<Blob> {
  return exportStickerCollectionZip(readStickerLibrary());
}

export async function exportStickerGroupZip(groupId: string): Promise<Blob> {
  const library = readStickerLibrary();
  const group = library.groups.find((entry) => entry.id === groupId);
  if (!group) throw new Error('المجموعة غير موجودة.');
  return exportStickerCollectionZip({
    version: 1,
    groups: [group],
    items: library.items.filter((item) => item.groupId === groupId),
  });
}

function isArchiveManifest(value: unknown): value is StickerArchiveManifest {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<StickerArchiveManifest>;
  return candidate.format === 'abu-el-wafa-sticker-library'
    && candidate.version === 1
    && !!candidate.library && candidate.library.version === 1
    && Array.isArray(candidate.library.groups)
    && Array.isArray(candidate.library.items);
}

export async function importStickerLibraryZip(
  file: File,
  mode: StickerImportMode = 'merge',
  options: { targetGroupId?: string } = {},
): Promise<{ imported: number; groups: number }> {
  if (options.targetGroupId && mode !== 'merge') {
    throw new Error('لا يمكن استبدال المكتبة عند الاستيراد إلى مجموعة محددة.');
  }
  if (file.size > MAX_STICKER_ARCHIVE_BYTES + 20 * 1024 * 1024) throw new Error('حجم ملف ZIP أكبر من الحد المسموح.');
  const currentLibrary = readStickerLibrary();
  if (options.targetGroupId && !currentLibrary.groups.some((group) => group.id === options.targetGroupId)) {
    throw new Error('المجموعة المختارة غير موجودة.');
  }
  const archive = readStoredZip(new Uint8Array(await file.arrayBuffer()));
  const manifestBytes = archive.get('manifest.json');
  if (!manifestBytes) throw new Error('ملف ZIP لا يحتوي على مكتبة ملصقات صالحة.');
  let value: unknown;
  try { value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(manifestBytes)); }
  catch { throw new Error('تعذر قراءة بيانات مكتبة الملصقات داخل ZIP.'); }
  if (!isArchiveManifest(value) || value.library.items.length > MAX_STICKERS || value.library.groups.length > MAX_STICKERS) {
    throw new Error('صيغة مكتبة الملصقات غير صالحة أو غير مدعومة.');
  }
  const importedLibrary = value.library;
  const incomingGroups: StickerGroup[] = [];
  const groupIdMap = new Map<string, string>();
  for (const group of options.targetGroupId ? [] : importedLibrary.groups) {
    if (!group || !safeId(group.id) || typeof group.name !== 'string') throw new Error('اسم أو معرف مجموعة غير صالح داخل المكتبة.');
    const nextId = uid();
    groupIdMap.set(group.id, nextId);
    incomingGroups.push({
      id: nextId,
      name: group.name.slice(0, MAX_NAME_LENGTH),
      icon: typeof group.icon === 'string' && group.icon.trim() ? group.icon.slice(0, 12) : '📁',
      order: incomingGroups.length,
      createdAt: Date.now(),
    });
  }
  const stagedBlobIds: string[] = [];
  const blobByPath = new Map<string, string>();
  const stagedItems: StickerItem[] = [];
  const now = Date.now();
  let committed = false;
  try {
    for (const rawItem of importedLibrary.items) {
      if (!rawItem || typeof rawItem !== 'object' || typeof rawItem.currentPath !== 'string' || typeof rawItem.originalPath !== 'string') {
        throw new Error('بيانات ملصق غير صالحة داخل المكتبة.');
      }
      if (!rawItem.currentPath.startsWith('images/') || !rawItem.originalPath.startsWith('images/')) {
        throw new Error('مسار صورة غير صالح داخل مكتبة الملصقات.');
      }
      const currentBytes = archive.get(rawItem.currentPath);
      const originalBytes = archive.get(rawItem.originalPath);
      if (!currentBytes || !originalBytes) throw new Error(`الملصق «${rawItem.name ?? ''}» ناقص داخل ملف ZIP.`);
      if (currentBytes.byteLength > 30 * 1024 * 1024 || originalBytes.byteLength > 30 * 1024 * 1024) {
        throw new Error('توجد صورة أكبر من 30 ميجابايت داخل المكتبة.');
      }
      const currentType = typeof rawItem.mimeType === 'string' && rawItem.mimeType.startsWith('image/') ? rawItem.mimeType : 'image/png';
      const nextId = uid();
      const groupId = options.targetGroupId
        ?? (safeId(rawItem.groupId) ? groupIdMap.get(rawItem.groupId) ?? null : null);
      const getOrStore = async (path: string, type: string) => {
        const existing = blobByPath.get(path);
        if (existing) return existing;
        const key = `${STICKER_IMAGE_PREFIX}${uid()}`;
        const data = archive.get(path)!;
        const buffer = new ArrayBuffer(data.byteLength);
        new Uint8Array(buffer).set(data);
        await putBlob(key, new Blob([buffer], { type }));
        stagedBlobIds.push(key);
        blobByPath.set(path, key);
        return key;
      };
      const currentBlobKey = await getOrStore(rawItem.currentPath, currentType);
      const originalType = typeof rawItem.originalMimeType === 'string' && rawItem.originalMimeType.startsWith('image/')
        ? rawItem.originalMimeType : currentType;
      const originalBlobKey = await getOrStore(rawItem.originalPath, originalType);
      stagedItems.push({
        id: nextId,
        name: typeof rawItem.name === 'string' ? rawItem.name.slice(0, MAX_NAME_LENGTH) : 'ملصق مستورد',
        description: typeof rawItem.description === 'string' ? rawItem.description.slice(0, MAX_DESCRIPTION_LENGTH) : '',
        tags: Array.isArray(rawItem.tags) ? rawItem.tags.filter((tag): tag is string => typeof tag === 'string').slice(0, MAX_TAGS) : [],
        groupId,
        currentBlobKey,
        originalBlobKey,
        mimeType: currentType,
        width: Number.isFinite(Number(rawItem.width)) && Number(rawItem.width) > 0 ? Math.round(Number(rawItem.width)) : 1,
        height: Number.isFinite(Number(rawItem.height)) && Number(rawItem.height) > 0 ? Math.round(Number(rawItem.height)) : 1,
        crop: normalizeImageCrop(rawItem.crop),
        order: stagedItems.length,
        favorite: rawItem.favorite === true,
        lastUsedAt: Number.isFinite(Number(rawItem.lastUsedAt)) && Number(rawItem.lastUsedAt) > 0 ? Number(rawItem.lastUsedAt) : null,
        createdAt: Number.isFinite(Number(rawItem.createdAt)) ? Number(rawItem.createdAt) : now,
        updatedAt: now,
      });
    }
    const existing = readStickerLibrary();
    if (mode === 'merge' && existing.items.length + stagedItems.length > MAX_STICKERS) {
      throw new Error('عدد الملصقات بعد الاستيراد يتجاوز الحد المسموح.');
    }
    const nextLibrary = mode === 'replace'
      ? { version: 1 as const, groups: incomingGroups, items: stagedItems }
      : {
          version: 1 as const,
          groups: [...existing.groups, ...incomingGroups],
          items: [...existing.items, ...stagedItems.map((item, index) => ({ ...item, order: existing.items.length + index }))],
        };
    saveStickerLibrary(nextLibrary);
    committed = true;
    if (mode === 'replace') {
      const keep = new Set(stagedItems.flatMap((item) => [item.currentBlobKey, item.originalBlobKey]));
      for (const item of existing.items) for (const key of [item.currentBlobKey, item.originalBlobKey]) {
        if (!keep.has(key)) await deleteBlob(key);
      }
    }
    return { imported: stagedItems.length, groups: incomingGroups.length };
  } catch (error) {
    if (!committed) for (const key of stagedBlobIds) await deleteBlob(key);
    throw error;
  }
}

import { registerPdfCacheInvalidator } from './pdf-cache-events';
import { isAndroidTauriRuntime } from './pdf-runtime-diagnostics';
import { enforcePdfPreviewDiskBudget } from './pdf-preview-storage';

export const PDF_QUALITY_PREVIEW_MAX_WIDTH = 960;
export const PDF_QUALITY_PREVIEW_MAX_PIXELS = 2_000_000;
export const PDF_QUALITY_PREVIEW_DISK_BUDGET_BYTES = 1024 * 1024 * 1024;

const PREVIEW_ROOT = 'pdf-page-quality-previews';
const MANIFEST_PATH = `${PREVIEW_ROOT}/manifest.json`;
const MANIFEST_VERSION = 1;

export interface PdfQualityPreviewEntry {
  docId: string;
  /** Missing only in manifests written before content-versioned previews. */
  contentVersion?: string;
  pageNumber: number;
  rotation: number;
  previewSize?: number;
  width: number;
  height: number;
  baseWidth: number;
  baseHeight: number;
  mimeType: string;
  bytes: number;
  lastUsedAt: number;
}

interface Manifest {
  version: number;
  entries: PdfQualityPreviewEntry[];
}

interface PreviewFs {
  BaseDirectory: { AppLocalData: unknown };
  exists(path: string, options: { baseDir: unknown }): Promise<boolean>;
  mkdir(path: string, options: { baseDir: unknown; recursive?: boolean }): Promise<void>;
  readFile(path: string, options: { baseDir: unknown }): Promise<Uint8Array>;
  writeFile(path: string, data: Uint8Array, options: { baseDir: unknown }): Promise<void>;
  remove(path: string, options: { baseDir: unknown }): Promise<void>;
}

const pageWindows = new Map<string, { contentVersion: string; pages: Set<number> }>();
let manifest: Manifest | null = null;
let manifestLoad: Promise<Manifest> | null = null;
let mutationTail: Promise<void> = Promise.resolve();
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let manifestDirty = false;

function serialized<T>(operation: () => Promise<T>): Promise<T> {
  const result = mutationTail.then(operation, operation);
  mutationTail = result.then(() => undefined, () => undefined);
  return result;
}

function normalizedRotation(rotation: number): number {
  return ((Math.round(rotation) % 360) + 360) % 360;
}

function safeDocumentId(docId: string): string {
  const bytes = new TextEncoder().encode(docId);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('') || 'empty';
}

function pagePath(docId: string, pageNumber: number, rotation: number): string {
  return `${PREVIEW_ROOT}/${safeDocumentId(docId)}/${pageNumber}-r${normalizedRotation(rotation)}.webp`;
}

function qualityPreviewKey(
  docId: string,
  contentVersion: string,
  pageNumber: number,
  rotation: number,
  previewSize: number,
): string {
  return `${docId}\u0000${contentVersion}\u0000${pageNumber}\u0000${normalizedRotation(rotation)}\u0000${previewSize}`;
}

function bindLegacyEntries(current: Manifest, docId: string, contentVersion: string): boolean {
  let changed = false;
  for (const entry of current.entries) {
    if (entry.docId !== docId || entry.contentVersion) continue;
    entry.contentVersion = contentVersion;
    entry.previewSize = PDF_QUALITY_PREVIEW_MAX_WIDTH;
    changed = true;
  }
  return changed;
}

function dimensionsMatch(actual: number, expected: number): boolean {
  return Number.isFinite(actual) && Number.isFinite(expected)
    && Math.abs(actual - expected) <= Math.max(0.75, Math.abs(expected) * 0.001);
}

function isProtectedByActiveWindow(entry: PdfQualityPreviewEntry): boolean {
  const activeWindow = pageWindows.get(entry.docId);
  return !!activeWindow
    && activeWindow.contentVersion === entry.contentVersion
    && activeWindow.pages.has(entry.pageNumber);
}

async function getFs(): Promise<PreviewFs | null> {
  if (!isAndroidTauriRuntime()) return null;
  try {
    return await import('@tauri-apps/plugin-fs') as unknown as PreviewFs;
  } catch (error) {
    console.warn('Android high-detail PDF preview storage is unavailable.', error);
    return null;
  }
}

function validEntry(value: unknown): value is PdfQualityPreviewEntry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Partial<PdfQualityPreviewEntry>;
  return typeof entry.docId === 'string'
    && (entry.contentVersion === undefined || (typeof entry.contentVersion === 'string' && entry.contentVersion.length > 0))
    && (entry.previewSize === undefined || (Number.isInteger(entry.previewSize) && entry.previewSize! > 0))
    && Number.isInteger(entry.pageNumber) && entry.pageNumber! > 0
    && Number.isInteger(entry.rotation)
    && Number.isInteger(entry.width) && entry.width! > 0
    && Number.isInteger(entry.height) && entry.height! > 0
    && entry.width! <= (entry.previewSize ?? PDF_QUALITY_PREVIEW_MAX_WIDTH)
    && entry.width! * entry.height! <= PDF_QUALITY_PREVIEW_MAX_PIXELS
    && Number.isFinite(entry.baseWidth) && entry.baseWidth! > 0
    && Number.isFinite(entry.baseHeight) && entry.baseHeight! > 0
    && typeof entry.mimeType === 'string'
    && Number.isFinite(entry.bytes) && entry.bytes! > 0
    && Number.isFinite(entry.lastUsedAt);
}

async function loadManifest(fs: PreviewFs): Promise<Manifest> {
  if (manifest) return manifest;
  if (!manifestLoad) {
    manifestLoad = (async () => {
      try {
        const bytes = await fs.readFile(MANIFEST_PATH, { baseDir: fs.BaseDirectory.AppLocalData });
        const parsed = JSON.parse(new TextDecoder().decode(bytes)) as Partial<Manifest>;
        manifest = {
          version: MANIFEST_VERSION,
          entries: parsed.version === MANIFEST_VERSION && Array.isArray(parsed.entries)
            ? parsed.entries.filter(validEntry)
            : [],
        };
      } catch {
        manifest = { version: MANIFEST_VERSION, entries: [] };
      }
      return manifest;
    })().finally(() => { manifestLoad = null; });
  }
  return manifestLoad;
}

async function saveManifest(fs: PreviewFs, current: Manifest): Promise<void> {
  await fs.mkdir(PREVIEW_ROOT, { baseDir: fs.BaseDirectory.AppLocalData, recursive: true });
  await fs.writeFile(
    MANIFEST_PATH,
    new TextEncoder().encode(JSON.stringify(current)),
    { baseDir: fs.BaseDirectory.AppLocalData },
  );
  manifestDirty = false;
}

function scheduleManifestFlush(): void {
  manifestDirty = true;
  if (flushTimer !== null) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void serialized(async () => {
      const fs = await getFs();
      if (!fs || !manifest || !manifestDirty) return;
      try { await saveManifest(fs, manifest); } catch (error) {
        console.warn('Could not update the high-detail PDF preview index.', error);
      }
    });
  }, 1500);
}

async function removeEntryFile(fs: PreviewFs, entry: PdfQualityPreviewEntry): Promise<void> {
  try {
    await fs.remove(pagePath(entry.docId, entry.pageNumber, entry.rotation), {
      baseDir: fs.BaseDirectory.AppLocalData,
    });
  } catch {
    // Missing files can result from Android clearing temporary app data.
  }
}

async function trimDiskCache(fs: PreviewFs, current: Manifest, protectedEntry: PdfQualityPreviewEntry) {
  let bytes = current.entries.reduce((sum, entry) => sum + entry.bytes, 0);
  if (bytes <= PDF_QUALITY_PREVIEW_DISK_BUDGET_BYTES) return;
  const oldest = current.entries
    .filter((entry) => entry !== protectedEntry && !isProtectedByActiveWindow(entry))
    .sort((a, b) => a.lastUsedAt - b.lastUsedAt);
  for (const entry of oldest) {
    if (bytes <= PDF_QUALITY_PREVIEW_DISK_BUDGET_BYTES) break;
    await removeEntryFile(fs, entry);
    current.entries = current.entries.filter((candidate) => candidate !== entry);
    bytes -= entry.bytes;
  }
}

function validRequest(docId: string, pageNumber: number, rotation: number): boolean {
  return isAndroidTauriRuntime()
    && typeof docId === 'string' && docId.length > 0
    && Number.isInteger(pageNumber) && pageNumber > 0
    && Number.isFinite(rotation);
}

function pageInWindow(docId: string, contentVersion: string, pageNumber: number): boolean {
  const window = pageWindows.get(docId);
  return !!window && window.contentVersion === contentVersion && window.pages.has(pageNumber);
}

/** Protect the active page and two directional neighbors without deleting history. */
export function setPersistentPdfQualityPreviewWindow(
  docId: string,
  contentVersion: string,
  pageNumbers: number[],
): void {
  if (!isAndroidTauriRuntime() || !docId || !contentVersion) return;
  const nextPages = new Set(pageNumbers.filter((page) => Number.isInteger(page) && page > 0).slice(0, 3));
  pageWindows.set(docId, { contentVersion, pages: nextPages });
}

export async function listPersistentPdfQualityPreviewPages(
  docId: string,
  contentVersion: string,
  pageCount: number,
  rotationForPage: (pageNumber: number) => number,
): Promise<Set<number>> {
  if (!validRequest(docId, 1, 0) || !contentVersion || !Number.isInteger(pageCount) || pageCount < 1) return new Set();
  return serialized(async () => {
    const fs = await getFs();
    if (!fs) return new Set<number>();
    const current = await loadManifest(fs);
    const migratedLegacyEntries = bindLegacyEntries(current, docId, contentVersion);
    const entries = current.entries.filter((entry) => entry.docId === docId
      && entry.contentVersion === contentVersion
      && (entry.previewSize ?? PDF_QUALITY_PREVIEW_MAX_WIDTH) === PDF_QUALITY_PREVIEW_MAX_WIDTH
      && entry.pageNumber <= pageCount
      && normalizedRotation(entry.rotation) === normalizedRotation(rotationForPage(entry.pageNumber)));
    const pages = new Set<number>();
    const missing = new Set<PdfQualityPreviewEntry>();
    for (let offset = 0; offset < entries.length; offset += 24) {
      const batch = entries.slice(offset, offset + 24);
      const available = await Promise.all(batch.map((entry) => fs.exists(
        pagePath(entry.docId, entry.pageNumber, entry.rotation),
        { baseDir: fs.BaseDirectory.AppLocalData },
      )));
      batch.forEach((entry, index) => {
        if (available[index]) pages.add(entry.pageNumber);
        else missing.add(entry);
      });
    }
    if (missing.size) {
      current.entries = current.entries.filter((entry) => !missing.has(entry));
      await saveManifest(fs, current);
    } else if (migratedLegacyEntries) await saveManifest(fs, current);
    return pages;
  });
}

export async function readPdfQualityPreviewDiskEntry(
  docId: string,
  contentVersion: string,
  pageNumber: number,
  rotation: number,
  expectedBaseSize?: { width: number; height: number },
): Promise<{ entry: PdfQualityPreviewEntry; blob: Blob } | null> {
  if (!validRequest(docId, pageNumber, rotation) || !contentVersion) return null;
  return serialized(async () => {
    const fs = await getFs();
    if (!fs) return null;
    const current = await loadManifest(fs);
    const migratedLegacyEntries = bindLegacyEntries(current, docId, contentVersion);
    const entry = current.entries.find((candidate) => candidate.docId === docId
      && candidate.contentVersion === contentVersion
      && candidate.pageNumber === pageNumber
      && (candidate.previewSize ?? PDF_QUALITY_PREVIEW_MAX_WIDTH) === PDF_QUALITY_PREVIEW_MAX_WIDTH
      && normalizedRotation(candidate.rotation) === normalizedRotation(rotation));
    if (!entry) {
      if (migratedLegacyEntries) await saveManifest(fs, current);
      return null;
    }
    if (entry.width > PDF_QUALITY_PREVIEW_MAX_WIDTH
      || entry.width * entry.height > PDF_QUALITY_PREVIEW_MAX_PIXELS
      || (expectedBaseSize && (!dimensionsMatch(entry.baseWidth, expectedBaseSize.width)
        || !dimensionsMatch(entry.baseHeight, expectedBaseSize.height)))) {
      await removeEntryFile(fs, entry);
      current.entries = current.entries.filter((candidate) => candidate !== entry);
      await saveManifest(fs, current);
      return null;
    }
    try {
      const bytes = await fs.readFile(pagePath(docId, pageNumber, rotation), {
        baseDir: fs.BaseDirectory.AppLocalData,
      });
      entry.lastUsedAt = Date.now();
      entry.contentVersion = contentVersion;
      entry.previewSize = PDF_QUALITY_PREVIEW_MAX_WIDTH;
      scheduleManifestFlush();
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      return { entry: { ...entry }, blob: new Blob([copy.buffer as ArrayBuffer], { type: entry.mimeType }) };
    } catch {
      current.entries = current.entries.filter((candidate) => candidate !== entry);
      await saveManifest(fs, current);
      return null;
    }
  });
}

export async function persistPdfQualityPreviewCanvas(input: {
  docId: string;
  contentVersion: string;
  pageNumber: number;
  rotation: number;
  previewSize?: number;
  source: HTMLCanvasElement;
  baseWidth: number;
  baseHeight: number;
}): Promise<boolean> {
  const previewSize = Math.max(1, Math.floor(input.previewSize ?? PDF_QUALITY_PREVIEW_MAX_WIDTH));
  if (!validRequest(input.docId, input.pageNumber, input.rotation)
    || !input.contentVersion || previewSize !== PDF_QUALITY_PREVIEW_MAX_WIDTH
    || !pageInWindow(input.docId, input.contentVersion, input.pageNumber)
    || !input.source.width || !input.source.height) return false;

  const canvas = document.createElement('canvas');
  const ratio = Math.min(
    1,
    previewSize / input.source.width,
    Math.sqrt(PDF_QUALITY_PREVIEW_MAX_PIXELS / (input.source.width * input.source.height)),
  );
  canvas.width = Math.max(1, Math.round(input.source.width * ratio));
  canvas.height = Math.max(1, Math.round(input.source.height * ratio));
  try {
    const context = canvas.getContext('2d');
    if (!context) return false;
    context.drawImage(input.source, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((value) => resolve(value), 'image/webp', 0.82);
    });
    if (!blob || blob.size <= 0 || blob.size > PDF_QUALITY_PREVIEW_DISK_BUDGET_BYTES) return false;

    return await serialized(async () => {
      if (!pageInWindow(input.docId, input.contentVersion, input.pageNumber)) return false;
      const fs = await getFs();
      if (!fs) return false;
      const current = await loadManifest(fs);
      const entry: PdfQualityPreviewEntry = {
        docId: input.docId,
        contentVersion: input.contentVersion,
        pageNumber: input.pageNumber,
        rotation: normalizedRotation(input.rotation),
        previewSize,
        width: canvas.width,
        height: canvas.height,
        baseWidth: input.baseWidth,
        baseHeight: input.baseHeight,
        mimeType: blob.type || 'image/webp',
        bytes: blob.size,
        lastUsedAt: Date.now(),
      };
      const directory = `${PREVIEW_ROOT}/${safeDocumentId(input.docId)}`;
      await fs.mkdir(directory, { baseDir: fs.BaseDirectory.AppLocalData, recursive: true });
      try {
        await fs.writeFile(pagePath(input.docId, input.pageNumber, input.rotation),
          new Uint8Array(await blob.arrayBuffer()),
          { baseDir: fs.BaseDirectory.AppLocalData });
      } catch (error) {
        console.warn('Could not save a high-detail Android PDF page preview.', error);
        return false;
      }
      const key = qualityPreviewKey(entry.docId, entry.contentVersion!, entry.pageNumber, entry.rotation, previewSize);
      const replaced = current.entries.filter((candidate) => candidate.docId === entry.docId
        && candidate.pageNumber === entry.pageNumber
        && normalizedRotation(candidate.rotation) === entry.rotation
        && qualityPreviewKey(
          candidate.docId,
          candidate.contentVersion ?? '',
          candidate.pageNumber,
          candidate.rotation,
          candidate.previewSize ?? PDF_QUALITY_PREVIEW_MAX_WIDTH,
        ) !== key);
      const sameVersion = current.entries.find((candidate) => candidate.docId === entry.docId
        && candidate.pageNumber === entry.pageNumber
        && normalizedRotation(candidate.rotation) === entry.rotation
        && qualityPreviewKey(
          candidate.docId,
          candidate.contentVersion ?? '',
          candidate.pageNumber,
          candidate.rotation,
          candidate.previewSize ?? PDF_QUALITY_PREVIEW_MAX_WIDTH,
        ) === key);
      current.entries = current.entries.filter((candidate) => !replaced.includes(candidate) && candidate !== sameVersion);
      current.entries.push(entry);
      for (const previous of replaced) {
        if (previous.rotation !== entry.rotation) await removeEntryFile(fs, previous);
      }
      await trimDiskCache(fs, current, entry);
      await saveManifest(fs, current);
      try {
        await enforcePdfPreviewDiskBudget();
      } catch (error) {
        console.warn('Could not enforce the combined Android PDF preview storage budget.', error);
      }
      return current.entries.includes(entry);
    });
  } catch (error) {
    console.warn('Could not encode a high-detail Android PDF page preview.', error);
    return false;
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

export async function clearPersistentPdfQualityPreviewCache(docId?: string): Promise<void> {
  if (!isAndroidTauriRuntime()) return;
  if (docId) pageWindows.delete(docId);
  else pageWindows.clear();
  await serialized(async () => {
    const fs = await getFs();
    if (!fs) return;
    const current = await loadManifest(fs);
    const removed = docId
      ? current.entries.filter((entry) => entry.docId === docId)
      : [...current.entries];
    for (const entry of removed) await removeEntryFile(fs, entry);
    current.entries = docId
      ? current.entries.filter((entry) => entry.docId !== docId)
      : [];
    await saveManifest(fs, current);
  });
}

registerPdfCacheInvalidator((docId) => {
  void clearPersistentPdfQualityPreviewCache(docId).catch((error: unknown) => {
    console.warn('Could not clear stale high-detail Android PDF previews.', error);
  });
});

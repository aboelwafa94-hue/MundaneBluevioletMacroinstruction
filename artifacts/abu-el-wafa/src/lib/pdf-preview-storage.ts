import { registerPdfCacheInvalidator } from './pdf-cache-events';
import { isAndroidTauriRuntime } from './pdf-runtime-diagnostics';

export const PDF_DISK_PREVIEW_MAX_WIDTH = 160;
export const PDF_PREVIEW_DISK_BUDGET_BYTES = 9 * 1024 * 1024 * 1024;

const PREVIEW_ROOT = 'pdf-page-previews';
const MANIFEST_PATH = `${PREVIEW_ROOT}/manifest.json`;
const PREVIEW_FORMAT_VERSION = 1;

export interface PdfPreviewDiskEntry {
  docId: string;
  pageNumber: number;
  rotation: number;
  width: number;
  height: number;
  baseWidth: number;
  baseHeight: number;
  mimeType: string;
  bytes: number;
  lastUsedAt: number;
}

interface PdfPreviewDiskManifest {
  version: number;
  entries: PdfPreviewDiskEntry[];
}

interface PdfPreviewBlob {
  blob: Blob;
  width: number;
  height: number;
  baseWidth: number;
  baseHeight: number;
}

interface TauriPreviewFs {
  BaseDirectory: { AppLocalData: unknown };
  exists(path: string, options: { baseDir: unknown }): Promise<boolean>;
  mkdir(path: string, options: { baseDir: unknown; recursive?: boolean }): Promise<void>;
  readFile(path: string, options: { baseDir: unknown }): Promise<Uint8Array>;
  writeFile(path: string, data: Uint8Array, options: { baseDir: unknown }): Promise<void>;
  remove(path: string, options: { baseDir: unknown }): Promise<void>;
}

let manifest: PdfPreviewDiskManifest | null = null;
let manifestLoad: Promise<PdfPreviewDiskManifest> | null = null;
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

function documentDirectory(docId: string): string {
  const bytes = new TextEncoder().encode(docId);
  const safeId = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('') || 'empty';
  return `${PREVIEW_ROOT}/${safeId}`;
}

function previewPath(docId: string, pageNumber: number, rotation: number): string {
  return `${documentDirectory(docId)}/${pageNumber}-r${normalizedRotation(rotation)}.webp`;
}

async function getFs(): Promise<TauriPreviewFs | null> {
  if (!isAndroidTauriRuntime()) return null;
  try {
    return await import('@tauri-apps/plugin-fs') as unknown as TauriPreviewFs;
  } catch (error) {
    console.warn('Android PDF preview storage is unavailable.', error);
    return null;
  }
}

function validEntry(value: unknown): value is PdfPreviewDiskEntry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Partial<PdfPreviewDiskEntry>;
  return typeof entry.docId === 'string'
    && Number.isInteger(entry.pageNumber) && entry.pageNumber! > 0
    && Number.isFinite(entry.rotation)
    && Number.isInteger(entry.width) && entry.width! > 0
    && Number.isInteger(entry.height) && entry.height! > 0
    && Number.isFinite(entry.baseWidth) && entry.baseWidth! > 0
    && Number.isFinite(entry.baseHeight) && entry.baseHeight! > 0
    && typeof entry.mimeType === 'string'
    && Number.isFinite(entry.bytes) && entry.bytes! > 0
    && Number.isFinite(entry.lastUsedAt);
}

async function loadManifest(fs: TauriPreviewFs): Promise<PdfPreviewDiskManifest> {
  if (manifest) return manifest;
  if (!manifestLoad) {
    manifestLoad = (async () => {
      try {
        const contents = await fs.readFile(MANIFEST_PATH, { baseDir: fs.BaseDirectory.AppLocalData });
        const parsed = JSON.parse(new TextDecoder().decode(contents)) as Partial<PdfPreviewDiskManifest>;
        manifest = {
          version: PREVIEW_FORMAT_VERSION,
          entries: parsed.version === PREVIEW_FORMAT_VERSION && Array.isArray(parsed.entries)
            ? parsed.entries.filter(validEntry)
            : [],
        };
      } catch {
        manifest = { version: PREVIEW_FORMAT_VERSION, entries: [] };
      }
      return manifest;
    })().finally(() => { manifestLoad = null; });
  }
  return manifestLoad;
}

async function saveManifest(fs: TauriPreviewFs, current: PdfPreviewDiskManifest): Promise<void> {
  await fs.mkdir(PREVIEW_ROOT, { baseDir: fs.BaseDirectory.AppLocalData, recursive: true });
  const bytes = new TextEncoder().encode(JSON.stringify(current));
  await fs.writeFile(MANIFEST_PATH, bytes, { baseDir: fs.BaseDirectory.AppLocalData });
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
        console.warn('Could not update Android PDF preview cache index.', error);
      }
    });
  }, 1500);
}

async function removeEntryFile(fs: TauriPreviewFs, entry: PdfPreviewDiskEntry): Promise<void> {
  try {
    await fs.remove(previewPath(entry.docId, entry.pageNumber, entry.rotation), {
      baseDir: fs.BaseDirectory.AppLocalData,
    });
  } catch {
    // Missing files are expected after Android clears or partially evicts its app data.
  }
}

async function trimDiskCache(
  fs: TauriPreviewFs,
  current: PdfPreviewDiskManifest,
  protectedKey: string,
): Promise<void> {
  let bytes = current.entries.reduce((sum, entry) => sum + entry.bytes, 0);
  if (bytes <= PDF_PREVIEW_DISK_BUDGET_BYTES) return;
  const protectedEntry = (entry: PdfPreviewDiskEntry) =>
    `${entry.docId}\u0000${entry.pageNumber}\u0000${normalizedRotation(entry.rotation)}` === protectedKey;
  const oldest = current.entries.filter((entry) => !protectedEntry(entry))
    .sort((a, b) => a.lastUsedAt - b.lastUsedAt);
  for (const entry of oldest) {
    if (bytes <= PDF_PREVIEW_DISK_BUDGET_BYTES) break;
    await removeEntryFile(fs, entry);
    current.entries = current.entries.filter((candidate) => candidate !== entry);
    bytes -= entry.bytes;
  }
}

export function pdfPreviewDiskKey(docId: string, pageNumber: number, rotation: number): string {
  return `${docId}\u0000${pageNumber}\u0000${normalizedRotation(rotation)}`;
}

export async function listPersistentPdfPreviewPages(
  docId: string,
  pageCount: number,
  rotationForPage: (pageNumber: number) => number,
): Promise<Set<number>> {
  if (!isAndroidTauriRuntime() || !Number.isInteger(pageCount) || pageCount < 1) return new Set();
  return serialized(async () => {
    const fs = await getFs();
    if (!fs) return new Set<number>();
    const current = await loadManifest(fs);
    const entries = current.entries
      .filter((entry) => entry.docId === docId
        && entry.pageNumber <= pageCount
        && normalizedRotation(entry.rotation) === normalizedRotation(rotationForPage(entry.pageNumber)));
    const pages = new Set<number>();
    const stale = new Set<PdfPreviewDiskEntry>();
    for (let offset = 0; offset < entries.length; offset += 32) {
      const batch = entries.slice(offset, offset + 32);
      const available = await Promise.all(batch.map((entry) => fs.exists(
        previewPath(entry.docId, entry.pageNumber, entry.rotation),
        { baseDir: fs.BaseDirectory.AppLocalData },
      )));
      batch.forEach((entry, index) => {
        if (available[index]) pages.add(entry.pageNumber);
        else stale.add(entry);
      });
    }
    if (stale.size) {
      current.entries = current.entries.filter((entry) => !stale.has(entry));
      await saveManifest(fs, current);
    }
    return pages;
  });
}

export async function readPdfPreviewDiskEntry(
  docId: string,
  pageNumber: number,
  rotation: number,
): Promise<{ entry: PdfPreviewDiskEntry; blob: Blob } | null> {
  if (!isAndroidTauriRuntime() || !Number.isInteger(pageNumber) || pageNumber < 1) return null;
  return serialized(async () => {
    const fs = await getFs();
    if (!fs) return null;
    const current = await loadManifest(fs);
    const entry = current.entries.find((candidate) => candidate.docId === docId
      && candidate.pageNumber === pageNumber
      && normalizedRotation(candidate.rotation) === normalizedRotation(rotation));
    if (!entry) return null;
    try {
      const bytes = await fs.readFile(previewPath(docId, pageNumber, rotation), {
        baseDir: fs.BaseDirectory.AppLocalData,
      });
      entry.lastUsedAt = Date.now();
      scheduleManifestFlush();
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      return { entry: { ...entry }, blob: new Blob([copy.buffer as ArrayBuffer], { type: entry.mimeType }) };
    } catch {
      current.entries = current.entries.filter((candidate) => candidate !== entry);
      manifestDirty = true;
      void serialized(async () => {
        const currentFs = await getFs();
        if (currentFs && manifest) await saveManifest(currentFs, manifest);
      });
      return null;
    }
  });
}

export async function writePdfPreviewDiskEntry(input: {
  docId: string;
  pageNumber: number;
  rotation: number;
  preview: PdfPreviewBlob;
}): Promise<boolean> {
  if (!isAndroidTauriRuntime() || !Number.isInteger(input.pageNumber) || input.pageNumber < 1
    || !input.preview.width || !input.preview.height || input.preview.blob.size <= 0) return false;
  return serialized(async () => {
    const fs = await getFs();
    if (!fs) return false;
    const current = await loadManifest(fs);
    const key = pdfPreviewDiskKey(input.docId, input.pageNumber, input.rotation);
    const previous = current.entries.find((entry) => pdfPreviewDiskKey(
      entry.docId, entry.pageNumber, entry.rotation,
    ) === key);
    const storedBytes = new Uint8Array(await input.preview.blob.arrayBuffer());
    if (storedBytes.byteLength > PDF_PREVIEW_DISK_BUDGET_BYTES) return false;
    const entry: PdfPreviewDiskEntry = {
      docId: input.docId,
      pageNumber: input.pageNumber,
      rotation: normalizedRotation(input.rotation),
      width: input.preview.width,
      height: input.preview.height,
      baseWidth: input.preview.baseWidth,
      baseHeight: input.preview.baseHeight,
      mimeType: input.preview.blob.type || 'image/webp',
      bytes: storedBytes.byteLength,
      lastUsedAt: Date.now(),
    };
    const path = previewPath(input.docId, input.pageNumber, input.rotation);
    await fs.mkdir(documentDirectory(input.docId), {
      baseDir: fs.BaseDirectory.AppLocalData,
      recursive: true,
    });
    try {
      await fs.writeFile(path, storedBytes, { baseDir: fs.BaseDirectory.AppLocalData });
    } catch (error) {
      console.warn('Could not save an Android PDF page preview.', error);
      return false;
    }
    if (previous) current.entries = current.entries.filter((entry) => entry !== previous);
    current.entries.push(entry);
    await trimDiskCache(fs, current, key);
    await saveManifest(fs, current);
    return current.entries.some((candidate) => pdfPreviewDiskKey(
      candidate.docId, candidate.pageNumber, candidate.rotation,
    ) === key);
  });
}

export async function persistPdfPreviewCanvas(input: {
  docId: string;
  pageNumber: number;
  rotation: number;
  source: HTMLCanvasElement;
  baseWidth: number;
  baseHeight: number;
}): Promise<boolean> {
  if (!isAndroidTauriRuntime() || !input.source.width || !input.source.height) return false;
  const ratio = Math.min(1, PDF_DISK_PREVIEW_MAX_WIDTH / input.source.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(input.source.width * ratio));
  canvas.height = Math.max(1, Math.round(input.source.height * ratio));
  try {
    const context = canvas.getContext('2d');
    if (!context) return false;
    context.drawImage(input.source, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((value) => resolve(value), 'image/webp', 0.72);
    });
    if (!blob) return false;
    return writePdfPreviewDiskEntry({
      docId: input.docId,
      pageNumber: input.pageNumber,
      rotation: input.rotation,
      preview: {
        blob,
        width: canvas.width,
        height: canvas.height,
        baseWidth: input.baseWidth,
        baseHeight: input.baseHeight,
      },
    });
  } catch (error) {
    console.warn('Could not encode an Android PDF page preview.', error);
    return false;
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

export async function enforcePdfPreviewDiskBudget(): Promise<void> {
  if (!isAndroidTauriRuntime()) return;
  await serialized(async () => {
    const fs = await getFs();
    if (!fs) return;
    const current = await loadManifest(fs);
    const totalBytes = current.entries.reduce((sum, entry) => sum + entry.bytes, 0);
    if (totalBytes <= PDF_PREVIEW_DISK_BUDGET_BYTES) return;
    await trimDiskCache(fs, current, '');
    await saveManifest(fs, current);
  });
}

export async function clearPersistentPdfPreviewCache(docId?: string): Promise<void> {
  if (!isAndroidTauriRuntime()) return;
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
  void clearPersistentPdfPreviewCache(docId).catch((error: unknown) => {
    console.warn('Could not clear stale Android PDF previews.', error);
  });
});

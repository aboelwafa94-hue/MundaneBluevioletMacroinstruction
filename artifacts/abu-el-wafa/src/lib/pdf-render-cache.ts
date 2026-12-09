export type PdfImageKind = 'raster' | 'preview';

export interface PdfImageCacheEntry {
  kind: PdfImageKind;
  docId: string;
  generation: string;
  pageNumber: number;
  rotation: number;
  scale: number | null;
  dpr: number | null;
  image: CanvasImageSource;
  width: number;
  height: number;
  baseWidth: number;
  baseHeight: number;
  bytes: number;
}

type WeightedEntry<T> = {
  value: T;
  bytes: number;
  dispose: (value: T) => void;
};

/** A byte-bounded LRU. Lowering its budget immediately releases the oldest images. */
export class ByteLruCache<T> {
  private readonly entries = new Map<string, WeightedEntry<T>>();
  private readonly retainedKeys = new Map<string, number>();
  private bytes = 0;

  constructor(private budgetBytes: number) {}

  get size() { return this.entries.size; }
  get usedBytes() { return this.bytes; }
  get maxBytes() { return this.budgetBytes; }

  get(key: string): T | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.value;
  }

  retain(key: string): () => void {
    this.retainedKeys.set(key, (this.retainedKeys.get(key) ?? 0) + 1);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      const count = this.retainedKeys.get(key) ?? 0;
      if (count <= 1) this.retainedKeys.delete(key);
      else this.retainedKeys.set(key, count - 1);
    };
  }

  set(key: string, value: T, bytes: number, dispose: (value: T) => void): boolean {
    this.delete(key);
    const safeBytes = Number.isFinite(bytes) ? Math.max(0, Math.ceil(bytes)) : 0;
    if (safeBytes === 0 || safeBytes > this.budgetBytes || this.budgetBytes <= 0) {
      dispose(value);
      return false;
    }
    this.entries.set(key, { value, bytes: safeBytes, dispose });
    this.bytes += safeBytes;
    this.trim();
    return this.entries.has(key);
  }

  find(
    predicate: (key: string, value: T) => boolean,
    score: (value: T) => number,
  ): T | undefined {
    let bestKey: string | undefined;
    let bestScore = Number.NEGATIVE_INFINITY;
    for (const [key, entry] of this.entries) {
      if (!predicate(key, entry.value)) continue;
      const candidateScore = score(entry.value);
      if (candidateScore > bestScore) {
        bestKey = key;
        bestScore = candidateScore;
      }
    }
    return bestKey === undefined ? undefined : this.get(bestKey);
  }

  delete(key: string): boolean {
    const entry = this.entries.get(key);
    if (!entry) return false;
    this.entries.delete(key);
    this.bytes -= entry.bytes;
    entry.dispose(entry.value);
    return true;
  }

  deleteWhere(predicate: (key: string, value: T) => boolean): void {
    for (const [key, entry] of this.entries) {
      if (predicate(key, entry.value)) this.delete(key);
    }
  }

  clear(): void {
    for (const key of [...this.entries.keys()]) this.delete(key);
  }

  setBudgetBytes(budgetBytes: number): void {
    this.budgetBytes = Number.isFinite(budgetBytes) ? Math.max(0, Math.floor(budgetBytes)) : 0;
    this.trim();
  }

  private trim(): void {
    while (this.bytes > this.budgetBytes && this.entries.size > 0) {
      const oldestKey = [...this.entries.keys()].find((key) => !this.retainedKeys.has(key))
        ?? this.entries.keys().next().value as string | undefined;
      if (oldestKey === undefined) break;
      this.delete(oldestKey);
    }
  }
}

const PDF_IMAGE_CACHE_DEFAULT_BYTES = 64 * 1024 * 1024;
const pdfImageCache = new ByteLruCache<PdfImageCacheEntry>(PDF_IMAGE_CACHE_DEFAULT_BYTES);
const documentGenerations = new Map<string, number>();
const invalidationListeners = new Set<(docId?: string) => void>();
let globalGeneration = 0;
let maxPdfImageCacheBytes = PDF_IMAGE_CACHE_DEFAULT_BYTES;
let cacheMaximumConfigured = false;

function disposeImage(entry: PdfImageCacheEntry) {
  const resource = entry.image as CanvasImageSource & { close?: () => void; width?: number; height?: number };
  if (typeof resource.close === 'function') {
    resource.close();
  } else if ('width' in resource && 'height' in resource) {
    resource.width = 0;
    resource.height = 0;
  }
}

export function currentPdfCacheGeneration(docId: string): string {
  return `${globalGeneration}:${documentGenerations.get(docId) ?? 0}`;
}

export function fullPdfImageKey(input: {
  docId: string;
  generation: string;
  pageNumber: number;
  scale: number;
  dpr: number;
  rotation: number;
}): string {
  return JSON.stringify([
    'raster',
    input.docId,
    input.generation,
    input.pageNumber,
    Math.round(input.scale * 1000),
    Math.round(input.dpr * 1000),
    Math.round((((input.rotation % 360) + 360) % 360) * 1000),
  ]);
}

export function previewPdfImageKey(input: {
  docId: string;
  generation: string;
  pageNumber: number;
  rotation: number;
}): string {
  return JSON.stringify([
    'preview',
    input.docId,
    input.generation,
    input.pageNumber,
    Math.round((((input.rotation % 360) + 360) % 360) * 1000),
  ]);
}

export function setPdfImageCacheMaximumBytes(bytes: number): void {
  maxPdfImageCacheBytes = Number.isFinite(bytes) ? Math.max(0, Math.floor(bytes)) : 0;
  const nextBudget = cacheMaximumConfigured
    ? Math.min(pdfImageCache.maxBytes, maxPdfImageCacheBytes)
    : maxPdfImageCacheBytes;
  cacheMaximumConfigured = true;
  setPdfImageCacheBudgetBytes(nextBudget);
}

export function setPdfImageCacheBudgetBytes(bytes: number): void {
  pdfImageCache.setBudgetBytes(Math.min(
    maxPdfImageCacheBytes,
    Number.isFinite(bytes) ? Math.max(0, Math.floor(bytes)) : 0,
  ));
}

export function getPdfImageCacheBudgetBytes(): number {
  return pdfImageCache.maxBytes;
}

export function cachePdfRaster(key: string, entry: PdfImageCacheEntry): boolean {
  return pdfImageCache.set(key, entry, entry.bytes, disposeImage);
}

export function getCachedPdfRaster(key: string): PdfImageCacheEntry | undefined {
  const entry = pdfImageCache.get(key);
  return entry?.kind === 'raster' ? entry : undefined;
}

export function cachePdfPreview(key: string, entry: PdfImageCacheEntry): boolean {
  return pdfImageCache.set(key, entry, entry.bytes, disposeImage);
}

export function getCachedPdfPreview(key: string): PdfImageCacheEntry | undefined {
  const entry = pdfImageCache.get(key);
  return entry?.kind === 'preview' ? entry : undefined;
}

export function retainPdfImageCacheKey(key: string): () => void {
  return pdfImageCache.retain(key);
}

export function subscribePdfCacheInvalidation(listener: (docId?: string) => void): () => void {
  invalidationListeners.add(listener);
  return () => invalidationListeners.delete(listener);
}

export function invalidatePdfImageCache(docId?: string): void {
  if (docId) {
    documentGenerations.set(docId, (documentGenerations.get(docId) ?? 0) + 1);
  } else {
    globalGeneration++;
  }
  pdfImageCache.deleteWhere((_key, entry) => !docId || entry.docId === docId);
  for (const listener of invalidationListeners) listener(docId);
}

export function getPdfImageCacheStats() {
  return {
    bytes: pdfImageCache.usedBytes,
    budgetBytes: pdfImageCache.maxBytes,
    entries: pdfImageCache.size,
  };
}

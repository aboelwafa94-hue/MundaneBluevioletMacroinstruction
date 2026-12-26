export type PdfImageKind = 'raster' | 'preview' | 'tile';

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
  tileXIndex?: number;
  tileYIndex?: number;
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
  has(key: string) { return this.entries.has(key); }
  findLast(predicate: (key: string, value: T) => boolean): { key: string; value: T } | undefined {
    const entries = [...this.entries.entries()];
    for (let index = entries.length - 1; index >= 0; index--) {
      const [key, entry] = entries[index]!;
      if (predicate(key, entry.value)) return { key, value: entry.value };
    }
    return undefined;
  }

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
type RecentRasterReference = { key: string; release: () => void };
const recentPdfPageHistory = new Map<string, number[]>();
const recentPdfRasters = new Map<string, Map<number, RecentRasterReference>>();
const recentPdfPreviews = new Map<string, Map<number, RecentRasterReference>>();
let globalGeneration = 0;
let maxPdfImageCacheBytes = PDF_IMAGE_CACHE_DEFAULT_BYTES;
let cacheMaximumConfigured = false;

function retainRecentPdfRasterKey(docId: string, pageNumber: number, key: string) {
  if (!recentPdfPageHistory.get(docId)?.includes(pageNumber) || !pdfImageCache.has(key)) return;
  const pages = recentPdfRasters.get(docId) ?? new Map<number, RecentRasterReference>();
  const existing = pages.get(pageNumber);
  if (existing?.key === key) return;
  existing?.release();
  pages.set(pageNumber, { key, release: pdfImageCache.retain(key) });
  recentPdfRasters.set(docId, pages);
}

function retainRecentPdfPreviewKey(docId: string, pageNumber: number, key: string) {
  if (!recentPdfPageHistory.get(docId)?.includes(pageNumber) || !pdfImageCache.has(key)) return;
  const pages = recentPdfPreviews.get(docId) ?? new Map<number, RecentRasterReference>();
  const existing = pages.get(pageNumber);
  if (existing?.key === key) return;
  existing?.release();
  pages.set(pageNumber, { key, release: pdfImageCache.retain(key) });
  recentPdfPreviews.set(docId, pages);
}

function releaseRecentPdfRasterPage(docId: string, pageNumber: number) {
  const pages = recentPdfRasters.get(docId);
  const recent = pages?.get(pageNumber);
  if (!recent || !pages) return;
  recent.release();
  pages.delete(pageNumber);
  if (pages.size === 0) recentPdfRasters.delete(docId);
}

function releaseRecentPdfPreviewPage(docId: string, pageNumber: number) {
  const pages = recentPdfPreviews.get(docId);
  const recent = pages?.get(pageNumber);
  if (!recent || !pages) return;
  recent.release();
  pages.delete(pageNumber);
  if (pages.size === 0) recentPdfPreviews.delete(docId);
}

export function setRecentPdfPages(docId: string, pageNumbers: number[]): void {
  const recentPages = [...new Set(pageNumbers.filter((page) => Number.isInteger(page) && page > 0))].slice(0, 7);
  recentPdfPageHistory.set(docId, recentPages);
  for (const [retained, releasePage] of [
    [recentPdfRasters, releaseRecentPdfRasterPage],
    [recentPdfPreviews, releaseRecentPdfPreviewPage],
  ] as const) {
    const pages = retained.get(docId);
    if (!pages) continue;
    for (const pageNumber of pages.keys()) {
      if (!recentPages.includes(pageNumber)) releasePage(docId, pageNumber);
    }
  }
  for (const pageNumber of recentPages) {
    const latestRaster = pdfImageCache.findLast((_key, entry) => entry.kind === 'raster'
      && entry.docId === docId && entry.pageNumber === pageNumber);
    if (latestRaster) retainRecentPdfRasterKey(docId, pageNumber, latestRaster.key);
    const latestPreview = pdfImageCache.findLast((_key, entry) => entry.kind === 'preview'
      && entry.docId === docId && entry.pageNumber === pageNumber);
    if (latestPreview) retainRecentPdfPreviewKey(docId, pageNumber, latestPreview.key);
  }
}

/** Backwards-compatible alias; page retention now applies to every runtime. */
export const setRecentAndroidPdfPages = setRecentPdfPages;

function pruneMissingRecentPdfImages(docId?: string) {
  for (const retained of [recentPdfRasters, recentPdfPreviews]) {
    for (const [trackedDocId, pages] of retained) {
      if (docId && trackedDocId !== docId) continue;
      for (const [pageNumber, recent] of pages) {
        if (pdfImageCache.has(recent.key)) continue;
        recent.release();
        pages.delete(pageNumber);
      }
      if (pages.size === 0) retained.delete(trackedDocId);
    }
  }
}

function releaseRecentPdfImages(docId?: string) {
  for (const retained of [recentPdfRasters, recentPdfPreviews]) {
    for (const [trackedDocId, pages] of retained) {
      if (docId && trackedDocId !== docId) continue;
      for (const recent of pages.values()) recent.release();
      retained.delete(trackedDocId);
    }
  }
}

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
  pixelLimit?: number;
}): string {
  const key = [
    'raster',
    input.docId,
    input.generation,
    input.pageNumber,
    Math.round(input.scale * 1000),
    Math.round(input.dpr * 1000),
    Math.round((((input.rotation % 360) + 360) % 360) * 1000),
  ];
  if (Number.isFinite(input.pixelLimit)) key.push(Math.floor(input.pixelLimit!));
  return JSON.stringify(key);
}

export function previewPdfImageKey(input: {
  docId: string;
  generation: string;
  contentVersion?: string;
  pageNumber: number;
  rotation: number;
  previewSize?: number;
}): string {
  return JSON.stringify([
    'preview',
    input.docId,
    input.contentVersion ?? input.generation,
    input.pageNumber,
    Math.round((((input.rotation % 360) + 360) % 360) * 1000),
    Math.max(1, Math.floor(input.previewSize ?? 160)),
  ]);
}

export function pdfTileImageKey(input: {
  docId: string;
  generation: string;
  pageNumber: number;
  rotation: number;
  scale: number;
  dpr: number;
  xIndex: number;
  yIndex: number;
}): string {
  return JSON.stringify([
    'tile',
    input.docId,
    input.generation,
    input.pageNumber,
    Math.round(input.scale * 1000),
    Math.round(input.dpr * 1000),
    Math.round((((input.rotation % 360) + 360) % 360) * 1000),
    input.xIndex,
    input.yIndex,
  ]);
}

export function setPdfImageCacheMaximumBytes(bytes: number): void {
  maxPdfImageCacheBytes = Number.isFinite(bytes) ? Math.max(0, Math.floor(bytes)) : 0;
  const nextBudget = cacheMaximumConfigured
    ? Math.min(pdfImageCache.maxBytes, maxPdfImageCacheBytes)
    : maxPdfImageCacheBytes;
  cacheMaximumConfigured = true;
  setPdfImageCacheBudgetBytes(nextBudget);
  pruneMissingRecentPdfImages();
}

export function setPdfImageCacheBudgetBytes(bytes: number): void {
  pdfImageCache.setBudgetBytes(Math.min(
    maxPdfImageCacheBytes,
    Number.isFinite(bytes) ? Math.max(0, Math.floor(bytes)) : 0,
  ));
  pruneMissingRecentPdfImages();
}

export function getPdfImageCacheBudgetBytes(): number {
  return pdfImageCache.maxBytes;
}

export function cachePdfRaster(key: string, entry: PdfImageCacheEntry, retainRecentPage = false): boolean {
  const cached = pdfImageCache.set(key, entry, entry.bytes, disposeImage);
  if (cached && retainRecentPage) retainRecentPdfRasterKey(entry.docId, entry.pageNumber, key);
  pruneMissingRecentPdfImages();
  return cached;
}

export function getCachedPdfRaster(key: string, retainRecentPage = false): PdfImageCacheEntry | undefined {
  const entry = pdfImageCache.get(key);
  if (entry?.kind !== 'raster') return undefined;
  if (retainRecentPage) retainRecentPdfRasterKey(entry.docId, entry.pageNumber, key);
  return entry;
}

export function cachePdfPreview(key: string, entry: PdfImageCacheEntry): boolean {
  const cached = pdfImageCache.set(key, entry, entry.bytes, disposeImage);
  if (cached) retainRecentPdfPreviewKey(entry.docId, entry.pageNumber, key);
  pruneMissingRecentPdfImages();
  return cached;
}

export function getCachedPdfPreview(key: string): PdfImageCacheEntry | undefined {
  const entry = pdfImageCache.get(key);
  return entry?.kind === 'preview' ? entry : undefined;
}

export function cachePdfTile(key: string, entry: PdfImageCacheEntry): boolean {
  if (entry.kind !== 'tile') return false;
  return pdfImageCache.set(key, entry, entry.bytes, disposeImage);
}

export function getCachedPdfTile(key: string): PdfImageCacheEntry | undefined {
  const entry = pdfImageCache.get(key);
  return entry?.kind === 'tile' ? entry : undefined;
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
  releaseRecentPdfImages(docId);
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

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ByteLruCache, cachePdfPreview, cachePdfRaster, currentPdfCacheGeneration, fullPdfImageKey, getCachedPdfPreview, getCachedPdfRaster,
  cachePdfTile, getCachedPdfTile, getPdfImageCacheStats, invalidatePdfImageCache,
  pdfTileImageKey, previewPdfImageKey, setPdfImageCacheBudgetBytes, setRecentPdfPages,
} from './pdf-render-cache';
import { PDF_DISK_PREVIEW_MAX_WIDTH, pdfPreviewDiskKey } from './pdf-preview-storage';

type Value = { name: string };

test('byte LRU evicts the least recently used images at the memory limit', () => {
  const disposed: string[] = [];
  const cache = new ByteLruCache<Value>(100);
  const dispose = (value: Value) => disposed.push(value.name);
  cache.set('first', { name: 'first' }, 40, dispose);
  cache.set('second', { name: 'second' }, 40, dispose);
  assert.equal(cache.get('first')?.name, 'first');
  cache.set('third', { name: 'third' }, 40, dispose);

  assert.equal(cache.get('first')?.name, 'first');
  assert.equal(cache.get('second'), undefined);
  assert.equal(cache.get('third')?.name, 'third');
  assert.deepEqual(disposed, ['second']);
  assert.equal(cache.usedBytes, 80);
});

test('lowering the available-memory budget immediately releases oldest cached images', () => {
  const disposed: string[] = [];
  const cache = new ByteLruCache<Value>(120);
  const dispose = (value: Value) => disposed.push(value.name);
  cache.set('older', { name: 'older' }, 40, dispose);
  cache.set('newer', { name: 'newer' }, 40, dispose);
  cache.setBudgetBytes(40);

  assert.equal(cache.usedBytes, 40);
  assert.equal(cache.maxBytes, 40);
  assert.equal(cache.get('older'), undefined);
  assert.equal(cache.get('newer')?.name, 'newer');
  assert.deepEqual(disposed, ['older']);
});

test('retained visible-page images survive normal LRU eviction while respecting the byte budget', () => {
  const disposed: string[] = [];
  const cache = new ByteLruCache<Value>(100);
  const dispose = (value: Value) => disposed.push(value.name);
  cache.set('current', { name: 'current' }, 40, dispose);
  const releaseCurrent = cache.retain('current');
  cache.set('previous', { name: 'previous' }, 40, dispose);
  cache.retain('previous');
  cache.set('stale', { name: 'stale' }, 40, dispose);

  assert.equal(cache.get('current')?.name, 'current');
  assert.equal(cache.get('previous')?.name, 'previous');
  assert.equal(cache.get('stale'), undefined);
  assert.equal(cache.usedBytes, 80);
  assert.deepEqual(disposed, ['stale']);

  releaseCurrent();
  cache.set('newer-stale', { name: 'newer-stale' }, 40, dispose);
  assert.equal(cache.get('current'), undefined);
  assert.equal(cache.get('previous')?.name, 'previous');
  assert.equal(cache.usedBytes, 80);
});

test('all runtimes preserve recent pages while offscreen pages are prefetched', () => {
  const docId = `recent-pages-test-${Date.now()}`;
  const generation = currentPdfCacheGeneration(docId);
  const budgetBefore = getPdfImageCacheStats().budgetBytes;
  const keys = [1, 2, 3, 4, 5, 6, 7].map((pageNumber) => fullPdfImageKey({
    docId, generation, pageNumber, scale: 1, dpr: 1, rotation: 0,
  }));
  setPdfImageCacheBudgetBytes(5 * 16);
  const cachePage = (index: number, retainRecentPage = false) => {
    const pageNumber = index + 1;
    const image = { width: 2, height: 2 } as unknown as CanvasImageSource;
    assert.equal(cachePdfRaster(keys[index]!, {
      kind: 'raster',
      docId,
      generation,
      pageNumber,
      rotation: 0,
      scale: 1,
      dpr: 1,
      image,
      width: 2,
      height: 2,
      baseWidth: 2,
      baseHeight: 2,
      bytes: 16,
    }, retainRecentPage), true);
  };
  for (let index = 0; index < 5; index++) cachePage(index);
  setRecentPdfPages(docId, [5, 4, 3]);
  cachePage(5, true);
  cachePage(6, true);

  assert.equal(getCachedPdfRaster(keys[0]!), undefined);
  assert.equal(getCachedPdfRaster(keys[1]!), undefined);
  assert.ok(getCachedPdfRaster(keys[2]!));
  assert.ok(getCachedPdfRaster(keys[3]!));
  assert.ok(getCachedPdfRaster(keys[4]!));
  assert.ok(getCachedPdfRaster(keys[5]!));
  assert.ok(getCachedPdfRaster(keys[6]!));

  invalidatePdfImageCache(docId);
  setPdfImageCacheBudgetBytes(budgetBefore);
});

test('fit-mode retention protects recent and directional pages before evicting older rasters', () => {
  const docId = `fit-retention-test-${Date.now()}`;
  const generation = currentPdfCacheGeneration(docId);
  const budgetBefore = getPdfImageCacheStats().budgetBytes;
  setPdfImageCacheBudgetBytes(8 * 16);
  const keyFor = (pageNumber: number) => fullPdfImageKey({
    docId, generation, pageNumber, scale: 1, dpr: 1, rotation: 0,
  });
  setRecentPdfPages(docId, [9, 8, 7, 6, 5, 4, 3]);
  const cachePage = (pageNumber: number, retain = false) => {
    const image = { width: 2, height: 2 } as unknown as CanvasImageSource;
    assert.equal(cachePdfRaster(keyFor(pageNumber), {
      kind: 'raster',
      docId,
      generation,
      pageNumber,
      rotation: 0,
      scale: 1,
      dpr: 1,
      image,
      width: 2,
      height: 2,
      baseWidth: 2,
      baseHeight: 2,
      bytes: 16,
    }, retain), true);
  };
  for (let page = 1; page <= 9; page++) cachePage(page, page >= 3);
  cachePage(10);

  assert.equal(getCachedPdfRaster(keyFor(2)), undefined);
  for (let page = 3; page <= 9; page++) assert.ok(getCachedPdfRaster(keyFor(page)));

  invalidatePdfImageCache(docId);
  setPdfImageCacheBudgetBytes(budgetBefore);
});

test('recent low-resolution previews survive when memory pressure evicts a full raster', () => {
  const docId = `recent-preview-test-${Date.now()}`;
  const generation = currentPdfCacheGeneration(docId);
  const budgetBefore = getPdfImageCacheStats().budgetBytes;
  const rasterKey = fullPdfImageKey({
    docId, generation, pageNumber: 7, scale: 1, dpr: 1, rotation: 0,
  });
  const previewKey = previewPdfImageKey({ docId, generation, pageNumber: 7, rotation: 0 });
  const image = { width: 2, height: 2 } as unknown as CanvasImageSource;
  setPdfImageCacheBudgetBytes(40);
  setRecentPdfPages(docId, [7]);
  assert.equal(cachePdfRaster(rasterKey, {
    kind: 'raster', docId, generation, pageNumber: 7, rotation: 0, scale: 1, dpr: 1,
    image, width: 2, height: 2, baseWidth: 2, baseHeight: 2, bytes: 32,
  }, true), true);
  assert.equal(cachePdfPreview(previewKey, {
    kind: 'preview', docId, generation, pageNumber: 7, rotation: 0, scale: null, dpr: null,
    image, width: 2, height: 2, baseWidth: 2, baseHeight: 2, bytes: 8,
  }), true);

  setPdfImageCacheBudgetBytes(8);
  assert.equal(getCachedPdfRaster(rasterKey), undefined);
  assert.ok(getCachedPdfPreview(previewKey), 'the low-resolution page remains available instead of turning white');

  invalidatePdfImageCache(docId);
  setPdfImageCacheBudgetBytes(budgetBefore);
});

test('full raster keys never cross zoom, rotation, or document-generation boundaries', () => {
  const base = { docId: 'pdf-a', generation: '0:0', pageNumber: 4, scale: 1.25, dpr: 2, rotation: 0 };
  const key = fullPdfImageKey(base);
  assert.notEqual(fullPdfImageKey({ ...base, scale: 1.5 }), key);
  assert.notEqual(fullPdfImageKey({ ...base, rotation: 90 }), key);
  assert.notEqual(fullPdfImageKey({ ...base, generation: '0:1' }), key);
  assert.notEqual(
    previewPdfImageKey({ docId: 'pdf-a', generation: '0:0', pageNumber: 4, rotation: 90 }),
    previewPdfImageKey({ docId: 'pdf-a', generation: '0:0', pageNumber: 4, rotation: 0 }),
  );
});

test('preview identities include content version, page, rotation, and preview size', () => {
  const key = pdfPreviewDiskKey('pdf-a', 'content-v1', 4, 0, PDF_DISK_PREVIEW_MAX_WIDTH);
  assert.notEqual(pdfPreviewDiskKey('pdf-a', 'content-v2', 4, 0, PDF_DISK_PREVIEW_MAX_WIDTH), key);
  assert.notEqual(pdfPreviewDiskKey('pdf-a', 'content-v1', 5, 0, PDF_DISK_PREVIEW_MAX_WIDTH), key);
  assert.notEqual(pdfPreviewDiskKey('pdf-a', 'content-v1', 4, 90, PDF_DISK_PREVIEW_MAX_WIDTH), key);
  assert.notEqual(pdfPreviewDiskKey('pdf-a', 'content-v1', 4, 0, 320), key);

  const memoryKey = previewPdfImageKey({
    docId: 'pdf-a',
    generation: '0:0',
    contentVersion: 'content-v1',
    pageNumber: 4,
    rotation: 0,
    previewSize: PDF_DISK_PREVIEW_MAX_WIDTH,
  });
  assert.notEqual(previewPdfImageKey({
    docId: 'pdf-a', generation: '0:0', contentVersion: 'content-v2',
    pageNumber: 4, rotation: 0, previewSize: PDF_DISK_PREVIEW_MAX_WIDTH,
  }), memoryKey);
  assert.notEqual(previewPdfImageKey({
    docId: 'pdf-a', generation: '0:0', contentVersion: 'content-v1',
    pageNumber: 4, rotation: 0, previewSize: 320,
  }), memoryKey);
});

test('visible PDF tiles are cached separately by zoom, rotation, and page region', () => {
  const base = {
    docId: 'tile-pdf',
    generation: '0:0',
    pageNumber: 2,
    rotation: 0,
    scale: 2.1,
    dpr: 2,
    xIndex: 1,
    yIndex: 3,
  };
  const key = pdfTileImageKey(base);
  assert.notEqual(pdfTileImageKey({ ...base, xIndex: 2 }), key);
  assert.notEqual(pdfTileImageKey({ ...base, scale: 2.4 }), key);
  assert.notEqual(pdfTileImageKey({ ...base, rotation: 90 }), key);
  const budgetBefore = getPdfImageCacheStats().budgetBytes;
  const docId = `tile-cache-test-${Date.now()}`;
  const generation = currentPdfCacheGeneration(docId);
  const tileKey = pdfTileImageKey({ ...base, docId, generation });
  const image = { width: 4, height: 4 } as unknown as CanvasImageSource;
  setPdfImageCacheBudgetBytes(64);
  assert.equal(cachePdfTile(tileKey, {
    kind: 'tile', docId, generation, pageNumber: 2, rotation: 0,
    scale: 2.1, dpr: 2, image, width: 4, height: 4,
    baseWidth: 100, baseHeight: 200, tileXIndex: 1, tileYIndex: 3, bytes: 64,
  }), true);
  assert.equal(getCachedPdfTile(tileKey)?.tileYIndex, 3);
  const revisitedTileKey = pdfTileImageKey({ ...base, docId, generation });
  assert.equal(revisitedTileKey, tileKey, 'returning to the same zoom and tile region must use the same cache key');
  assert.strictEqual(getCachedPdfTile(revisitedTileKey)?.image, image,
    'a tile already in cache must be reused instead of rendered again');
  invalidatePdfImageCache(docId);
  setPdfImageCacheBudgetBytes(budgetBefore);
});

test('document replacement evicts all its images and invalidates late renders', () => {
  const docId = `cache-test-${Date.now()}`;
  const before = currentPdfCacheGeneration(docId);
  const statsBefore = getPdfImageCacheStats();
  const key = fullPdfImageKey({
    docId, generation: before, pageNumber: 1, scale: 1, dpr: 1, rotation: 0,
  });
  const image = { width: 1, height: 1 } as unknown as CanvasImageSource;
  setPdfImageCacheBudgetBytes(8);
  cachePdfRaster(key, {
    kind: 'raster', docId, generation: before, pageNumber: 1, rotation: 0,
    scale: 1, dpr: 1, image, width: 1, height: 1, baseWidth: 1, baseHeight: 1, bytes: 4,
  });
  assert.ok(getCachedPdfRaster(key));

  invalidatePdfImageCache(docId);
  assert.notEqual(currentPdfCacheGeneration(docId), before);
  assert.equal(getCachedPdfRaster(key), undefined);
  assert.equal((image as unknown as { width: number }).width, 0);
  assert.equal((image as unknown as { height: number }).height, 0);
  setPdfImageCacheBudgetBytes(statsBefore.budgetBytes);
});

test('global document replacement advances the shared generation', () => {
  const docId = `global-cache-test-${Date.now()}`;
  const before = currentPdfCacheGeneration(docId);
  invalidatePdfImageCache();
  assert.notEqual(currentPdfCacheGeneration(docId), before);
});

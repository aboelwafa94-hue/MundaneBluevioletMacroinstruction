import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ByteLruCache, cachePdfRaster, currentPdfCacheGeneration, fullPdfImageKey, getCachedPdfRaster,
  getPdfImageCacheStats, invalidatePdfImageCache, previewPdfImageKey, setPdfImageCacheBudgetBytes,
} from './pdf-render-cache';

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

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ANDROID_PDF_CACHE_MAX_BYTES, GIB, MIB, nextPdfCacheBudget, pdfCacheMaximumForDevice,
} from './pdf-memory-budget';

test('cache ceiling scales up for the target Android and desktop memory classes', () => {
  assert.equal(pdfCacheMaximumForDevice(12 * GIB), 512 * MIB);
  assert.equal(pdfCacheMaximumForDevice(8 * GIB), 384 * MIB);
  assert.equal(pdfCacheMaximumForDevice(6 * GIB), 192 * MIB);
  assert.equal(pdfCacheMaximumForDevice(4 * GIB), 96 * MIB);
});

test('low available memory shrinks the image cache in bounded tiers', () => {
  assert.equal(nextPdfCacheBudget(ANDROID_PDF_CACHE_MAX_BYTES, { availableBytes: 400 * MIB, totalBytes: 12 * GIB }), 64 * MIB);
  assert.equal(nextPdfCacheBudget(ANDROID_PDF_CACHE_MAX_BYTES, { availableBytes: 800 * MIB, totalBytes: 12 * GIB }), 128 * MIB);
  assert.equal(nextPdfCacheBudget(ANDROID_PDF_CACHE_MAX_BYTES, { availableBytes: 1500 * MIB, totalBytes: 12 * GIB }), 384 * MIB);
});

test('cache growth uses hysteresis so a tablet near a threshold does not oscillate', () => {
  assert.equal(nextPdfCacheBudget(16 * MIB, { availableBytes: 700 * MIB, totalBytes: 12 * GIB }), 16 * MIB);
  assert.equal(nextPdfCacheBudget(16 * MIB, { availableBytes: 1500 * MIB, totalBytes: 12 * GIB }), 384 * MIB);
  assert.equal(nextPdfCacheBudget(128 * MIB, { availableBytes: 4 * GIB, totalBytes: 12 * GIB }), 512 * MIB);
  assert.equal(nextPdfCacheBudget(
    32 * MIB,
    { availableBytes: 4 * GIB, totalBytes: 6 * GIB },
    128 * MIB,
  ), 128 * MIB);
});

test('invalid or unavailable memory readings choose the smallest cache tier', () => {
  assert.equal(nextPdfCacheBudget(ANDROID_PDF_CACHE_MAX_BYTES, { availableBytes: Number.NaN, totalBytes: 0 }), 64 * MIB);
});

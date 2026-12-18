import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ANDROID_BASE_FULL_PAGE_PIXEL_LIMIT,
  ANDROID_HIGH_MEMORY_PAGE_PIXEL_LIMIT,
  ANDROID_LANDSCAPE_FULL_PAGE_ZOOM_LIMIT,
  androidLandscapeFullPagePixelLimit,
  androidPdfRasterPixelLimit,
  shouldUseAndroidLandscapeFullPageRaster,
} from './android-landscape-raster-policy';
import { MIB } from './pdf-memory-budget';

test('landscape full-page pixel budget grows with the Android cache ceiling', () => {
  assert.equal(androidLandscapeFullPagePixelLimit(64 * MIB), ANDROID_BASE_FULL_PAGE_PIXEL_LIMIT);
  assert.equal(androidLandscapeFullPagePixelLimit(128 * MIB), 8_388_608);
  assert.equal(androidLandscapeFullPagePixelLimit(256 * MIB), 16_777_216);
  assert.equal(androidLandscapeFullPagePixelLimit(Number.NaN), ANDROID_BASE_FULL_PAGE_PIXEL_LIMIT);
});

test('full-page raster eligibility covers fit and zoom through 250 percent only when the page fits', () => {
  const cacheBudgetBytes = 256 * MIB;
  const requestedPixels = 12_000_000;
  assert.equal(shouldUseAndroidLandscapeFullPageRaster({
    landscape: true, scale: 2.5, requestedPixels, cacheBudgetBytes,
  }), true);
  assert.equal(shouldUseAndroidLandscapeFullPageRaster({
    landscape: false, scale: 1.4, requestedPixels, cacheBudgetBytes,
  }), false);
  assert.equal(shouldUseAndroidLandscapeFullPageRaster({
    landscape: true, scale: 2.51, requestedPixels, cacheBudgetBytes,
  }), false);
  assert.equal(shouldUseAndroidLandscapeFullPageRaster({
    landscape: true, scale: 2, requestedPixels: 18_000_000, cacheBudgetBytes,
  }), false);
});

test('Android uses the 2K pixel budget only with the full high-memory cache', () => {
  assert.equal(androidPdfRasterPixelLimit({
    androidRuntime: false,
    landscape: true,
    scale: 2,
    cacheBudgetBytes: 256 * MIB,
  }), ANDROID_BASE_FULL_PAGE_PIXEL_LIMIT);
  assert.equal(androidPdfRasterPixelLimit({
    androidRuntime: true,
    landscape: false,
    scale: 2,
    cacheBudgetBytes: 256 * MIB,
  }), ANDROID_BASE_FULL_PAGE_PIXEL_LIMIT);
  assert.equal(androidPdfRasterPixelLimit({
    androidRuntime: true,
    landscape: false,
    scale: 2,
    cacheBudgetBytes: 512 * MIB,
  }), ANDROID_HIGH_MEMORY_PAGE_PIXEL_LIMIT);
  assert.equal(androidPdfRasterPixelLimit({
    androidRuntime: true,
    landscape: true,
    scale: 2.5,
    cacheBudgetBytes: 512 * MIB,
  }), 24_000_000, 'landscape keeps its existing memory-aware full-page ceiling');
  assert.equal(androidPdfRasterPixelLimit({
    androidRuntime: true,
    landscape: true,
    scale: 2.51,
    cacheBudgetBytes: 256 * MIB,
  }), ANDROID_BASE_FULL_PAGE_PIXEL_LIMIT);
});

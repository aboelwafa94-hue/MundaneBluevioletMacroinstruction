import { ANDROID_PDF_CACHE_MAX_BYTES } from './pdf-memory-budget';

export const ANDROID_LANDSCAPE_FULL_PAGE_ZOOM_LIMIT = 2.5;
export const ANDROID_BASE_FULL_PAGE_PIXEL_LIMIT = 6_000_000;
export const ANDROID_HIGH_MEMORY_PAGE_PIXEL_LIMIT = 9_000_000;
export const ANDROID_LANDSCAPE_MAX_FULL_PAGE_PIXELS = 24_000_000;
export const ANDROID_LANDSCAPE_CACHE_PAGE_TARGET = 4;

/**
 * Landscape full-page rasters share the existing image-cache budget with four
 * nearby pages. The normal 6 MP limit remains the floor; unusually large pages
 * fall back to tiles when they exceed the memory-aware ceiling.
 */
export function androidLandscapeFullPagePixelLimit(cacheBudgetBytes: number): number {
  if (!Number.isFinite(cacheBudgetBytes) || cacheBudgetBytes <= 0) {
    return ANDROID_BASE_FULL_PAGE_PIXEL_LIMIT;
  }
  const perPageBytes = cacheBudgetBytes / ANDROID_LANDSCAPE_CACHE_PAGE_TARGET;
  const budgetPixels = Math.floor(perPageBytes / 4);
  return Math.max(
    ANDROID_BASE_FULL_PAGE_PIXEL_LIMIT,
    Math.min(ANDROID_LANDSCAPE_MAX_FULL_PAGE_PIXELS, budgetPixels),
  );
}

export function androidPdfRasterPixelLimit(input: {
  androidRuntime: boolean;
  landscape: boolean;
  scale: number;
  cacheBudgetBytes: number;
}): number {
  if (!input.androidRuntime) return ANDROID_BASE_FULL_PAGE_PIXEL_LIMIT;
  const pagePixelFloor = input.cacheBudgetBytes >= ANDROID_PDF_CACHE_MAX_BYTES
    ? ANDROID_HIGH_MEMORY_PAGE_PIXEL_LIMIT
    : ANDROID_BASE_FULL_PAGE_PIXEL_LIMIT;
  if (!input.landscape || !Number.isFinite(input.scale)
    || input.scale > ANDROID_LANDSCAPE_FULL_PAGE_ZOOM_LIMIT) {
    return pagePixelFloor;
  }
  return androidLandscapeFullPagePixelLimit(input.cacheBudgetBytes);
}

export function shouldUseAndroidLandscapeFullPageRaster(input: {
  landscape: boolean;
  scale: number;
  requestedPixels: number;
  cacheBudgetBytes: number;
}): boolean {
  return input.landscape
    && Number.isFinite(input.scale)
    && input.scale <= ANDROID_LANDSCAPE_FULL_PAGE_ZOOM_LIMIT
    && Number.isFinite(input.requestedPixels)
    && input.requestedPixels <= androidLandscapeFullPagePixelLimit(input.cacheBudgetBytes);
}

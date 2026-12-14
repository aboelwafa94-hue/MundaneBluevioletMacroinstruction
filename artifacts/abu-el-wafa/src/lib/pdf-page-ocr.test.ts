import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PDF_OCR_MAX_EDGE,
  PDF_OCR_MAX_PIXELS,
  cachePdfPageOcr,
  clearPdfPageOcrCache,
  expandPdfOcrRegion,
  getCachedPdfPageOcr,
  normalizePdfOcrRegion,
  pdfOcrCacheKey,
  pdfOcrRegionRasterBounds,
  pdfOcrRegionRenderScale,
  pdfOcrRenderScale,
  type PdfPageOcrResult,
} from './pdf-page-ocr';

const result = (width: number): PdfPageOcrResult => ({
  text: String(width),
  confidence: 90,
  width,
  height: width,
  words: [],
});

test('bounds OCR raster size and caps enlargement for small pages', () => {
  for (const [width, height] of [[20_000, 10_000], [1_000, 2_000], [1_000_000, 20_000]]) {
    const scale = pdfOcrRenderScale(width, height);
    assert.ok(Math.max(Math.ceil(width * scale), Math.ceil(height * scale)) <= PDF_OCR_MAX_EDGE + 1);
    assert.ok(width * height * scale * scale <= PDF_OCR_MAX_PIXELS + 20_000);
  }
  assert.equal(pdfOcrRenderScale(100, 200), 2.4);
  assert.equal(pdfOcrRenderScale(0, 100), 1);
});

test('adds small context margins and enlarges OCR crops within the raster budget', () => {
  assert.deepEqual(
    expandPdfOcrRegion({ x0: 0.4, y0: 0.4, x1: 0.6, y1: 0.6 }),
    { x0: 0.38, y0: 0.38, x1: 0.62, y1: 0.62 },
  );
  assert.deepEqual(
    expandPdfOcrRegion({ x0: 0, y0: 0, x1: 0.01, y1: 0.02 }),
    { x0: 0, y0: 0, x1: 0.012, y1: 0.0256 },
  );
  assert.equal(pdfOcrRegionRenderScale(100, 50), 4);
  for (const [width, height] of [[20_000, 10_000], [1_000, 2_000], [1_000_000, 20_000]]) {
    const scale = pdfOcrRegionRenderScale(width, height);
    assert.ok(Math.max(Math.ceil(width * scale), Math.ceil(height * scale)) <= PDF_OCR_MAX_EDGE + 1);
    assert.ok(width * height * scale * scale <= PDF_OCR_MAX_PIXELS + 20_000);
  }
});

test('normalizes a user-selected OCR region and rejects empty selections', () => {
  assert.deepEqual(
    normalizePdfOcrRegion({ x0: 0.8, y0: -0.2, x1: 0.2, y1: 0.6 }),
    { x0: 0.2, y0: 0, x1: 0.8, y1: 0.6 },
  );
  assert.equal(normalizePdfOcrRegion({ x0: 0.5, y0: 0.2, x1: 0.5, y1: 0.8 }), null);
  assert.equal(normalizePdfOcrRegion({ x0: Number.NaN, y0: 0, x1: 1, y1: 1 }), null);
});

test('converts a normalized selection to a clipped raster crop', () => {
  assert.deepEqual(
    pdfOcrRegionRasterBounds(1000, 500, { x0: 0.25, y0: 0.2, x1: 0.75, y1: 0.6 }),
    { left: 250, top: 100, width: 500, height: 200 },
  );
  assert.deepEqual(
    pdfOcrRegionRasterBounds(1000, 500, { x0: -0.1, y0: 0.8, x1: 0.2, y1: 1.2 }),
    { left: 0, top: 400, width: 200, height: 100 },
  );
  assert.equal(pdfOcrRegionRasterBounds(0, 500, { x0: 0, y0: 0, x1: 1, y1: 1 }), null);
});

test('keeps a three-page LRU OCR cache keyed by document, page, rotation and language', () => {
  clearPdfPageOcrCache();
  const first = pdfOcrCacheKey('doc-a', 1, 0, 'eng+ara');
  const second = pdfOcrCacheKey('doc-a', 2, 0, 'eng+ara');
  const third = pdfOcrCacheKey('doc-a', 3, 90, 'eng+ara');
  const fourth = pdfOcrCacheKey('doc-b', 1, 0, 'eng+ara');
  assert.notEqual(first, pdfOcrCacheKey('doc-a', 1, 90, 'eng+ara'));
  assert.notEqual(first, pdfOcrCacheKey('doc-a', 1, 0, 'eng'));
  assert.notEqual(first, pdfOcrCacheKey('doc-a', 1, 0, 'eng+ara', 7));

  cachePdfPageOcr(first, result(1));
  cachePdfPageOcr(second, result(2));
  cachePdfPageOcr(third, result(3));
  assert.equal(getCachedPdfPageOcr(first)?.text, '1'); // Most recently used.
  cachePdfPageOcr(fourth, result(4));
  assert.equal(getCachedPdfPageOcr(second), null);
  assert.equal(getCachedPdfPageOcr(first)?.text, '1');
  assert.equal(getCachedPdfPageOcr(third)?.text, '3');
  assert.equal(getCachedPdfPageOcr(fourth)?.text, '4');
  clearPdfPageOcrCache();
});

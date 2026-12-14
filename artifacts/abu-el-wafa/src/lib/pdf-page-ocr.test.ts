import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PDF_OCR_MAX_EDGE,
  PDF_OCR_MAX_PIXELS,
  cachePdfPageOcr,
  clearPdfPageOcrCache,
  getCachedPdfPageOcr,
  pdfOcrCacheKey,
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

import assert from 'node:assert/strict';
import test from 'node:test';
import { PDF_RASTER_SCALE_STEP, quantizePdfRasterScale } from './pdf-raster-scale.ts';

test('a pinch gesture lands on a stable ladder of raster scales', () => {
  const rungs = new Set();
  for (let scale = 0.6; scale <= 1.6; scale += 0.005) rungs.add(quantizePdfRasterScale(scale));
  assert.ok(rungs.size >= 10 && rungs.size <= 16, `expected 10-16 rungs, got ${rungs.size}`);
});

test('small zoom changes reuse the same raster', () => {
  const base = quantizePdfRasterScale(1);
  assert.equal(quantizePdfRasterScale(1.01), base);
  assert.equal(quantizePdfRasterScale(0.995), base);
});

test('crossing a rung asks for a new raster', () => {
  const base = quantizePdfRasterScale(1);
  assert.notEqual(quantizePdfRasterScale(1 * PDF_RASTER_SCALE_STEP * 1.02), base);
});

test('degenerate input falls back instead of producing NaN', () => {
  assert.equal(quantizePdfRasterScale(Number.NaN), 0.25);
  assert.equal(quantizePdfRasterScale(0), 0.25);
  assert.equal(quantizePdfRasterScale(-2), 0.25);
  assert.equal(quantizePdfRasterScale(1, 1), 1);
  assert.ok(Number.isFinite(quantizePdfRasterScale(1, Number.NaN)));
});

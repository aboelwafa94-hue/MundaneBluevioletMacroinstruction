import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeOcrMathText } from './calculator-scan.ts';

const require = createRequire(import.meta.url);
const tesseract = require('tesseract.js');
const englishData = path.join(path.dirname(require.resolve('@tesseract.js-data/eng')), '4.0.0_best_int');
const printedEquationFixture = fileURLToPath(new URL('./fixtures/calculator-scan-printed.png', import.meta.url));

test('bundled local OCR recognizes a printed equation without a remote service', { timeout: 90_000 }, async () => {
  const worker = await tesseract.createWorker('eng', tesseract.OEM.LSTM_ONLY, {
    langPath: englishData,
    gzip: true,
    cacheMethod: 'none',
  });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: tesseract.PSM.AUTO });
    const result = await worker.recognize(printedEquationFixture);
    const normalized = normalizeOcrMathText(result.data.text).replace(/\s/g, '');
    assert.equal(normalized, '2+2=4');
    assert.ok(result.data.confidence > 20, `unexpectedly low OCR confidence: ${result.data.confidence}`);
  } finally {
    await worker.terminate();
  }
});

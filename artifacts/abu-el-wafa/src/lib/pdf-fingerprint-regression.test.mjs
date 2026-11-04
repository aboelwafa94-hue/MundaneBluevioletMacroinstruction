import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { installUint8ArrayToHex } from './uint8array-to-hex.js';

function createMinimalPdf(width = 300, height = 400) {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << >> /Contents 4 0 R >>`,
    '<< /Length 0 >>\nstream\n\nendstream',
  ];
  let source = '%PDF-1.4\n';
  const offsets = [0];

  for (let index = 0; index < objects.length; index++) {
    offsets.push(Buffer.byteLength(source, 'binary'));
    source += `${index + 1} 0 obj\n${objects[index]}\nendobj\n`;
  }

  const xrefOffset = Buffer.byteLength(source, 'binary');
  source += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  source += offsets.slice(1).map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  source += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return new Uint8Array(Buffer.from(source, 'binary'));
}

test('toHex compatibility replaces a malformed truthy runtime value', () => {
  const descriptor = Object.getOwnPropertyDescriptor(Uint8Array.prototype, 'toHex');
  try {
    Object.defineProperty(Uint8Array.prototype, 'toHex', {
      configurable: true,
      writable: true,
      value: { stale: true },
    });
    assert.equal(installUint8ArrayToHex(), true);
    assert.equal(new Uint8Array([0, 15, 16, 255]).toHex(), '000f10ff');
  } finally {
    if (descriptor) Object.defineProperty(Uint8Array.prototype, 'toHex', descriptor);
    else delete Uint8Array.prototype.toHex;
  }
});

test('toHex compatibility recovers from a throwing prototype accessor', () => {
  const descriptor = Object.getOwnPropertyDescriptor(Uint8Array.prototype, 'toHex');
  try {
    Object.defineProperty(Uint8Array.prototype, 'toHex', {
      configurable: true,
      get() { throw new Error('stale WebView prototype accessor'); },
    });
    assert.equal(installUint8ArrayToHex(), true);
    assert.equal(new Uint8Array([1, 35, 255]).toHex(), '0123ff');
  } finally {
    if (descriptor) Object.defineProperty(Uint8Array.prototype, 'toHex', descriptor);
    else delete Uint8Array.prototype.toHex;
  }
});

test('PDF.js imports PDFs when the WebView lacks Uint8Array.toHex', async () => {
  const descriptor = Object.getOwnPropertyDescriptor(Uint8Array.prototype, 'toHex');
  try {
    delete Uint8Array.prototype.toHex;
    assert.equal(installUint8ArrayToHex(), true);
    assert.equal(new Uint8Array([0, 15, 16, 255]).toHex(), '000f10ff');

    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = import.meta.resolve('pdfjs-dist/build/pdf.worker.mjs');

    for (const testPdf of [
      { filename: 'امتحان علوم ع 1 ترم أول 2027.pdf', width: 300, height: 400 },
      { filename: 'ordinary-school-test.pdf', width: 480, height: 640 },
    ]) {
      const file = new File([createMinimalPdf(testPdf.width, testPdf.height)], testPdf.filename, { type: 'application/pdf' });
      assert.equal(file.name, testPdf.filename);
      const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
      try {
        const pdf = await task.promise;
        assert.equal(pdf.numPages, 1);
        const page = await pdf.getPage(1);
        assert.equal(page.getViewport({ scale: 1 }).width, testPdf.width);
      } finally {
        await task.destroy();
      }
    }
  } finally {
    if (descriptor) Object.defineProperty(Uint8Array.prototype, 'toHex', descriptor);
    else delete Uint8Array.prototype.toHex;
  }
});

test('PDF.js compatibility prelude is evaluated before either PDF.js entry point', () => {
  const pdfSource = readFileSync(new URL('./pdf.ts', import.meta.url), 'utf8');
  const workerSource = readFileSync(new URL('./pdf-worker-entry.ts', import.meta.url), 'utf8');
  const mainPrelude = pdfSource.indexOf("from './uint8array-to-hex.js'");
  const mainPdfJs = pdfSource.indexOf("from 'pdfjs-dist'");
  const workerPrelude = workerSource.indexOf("import './uint8array-to-hex.js'");
  const pdfWorker = workerSource.indexOf("import 'pdfjs-dist/build/pdf.worker.min.mjs'");
  assert.ok(mainPrelude >= 0 && mainPdfJs > mainPrelude);
  assert.ok(workerPrelude >= 0 && pdfWorker > workerPrelude);
});

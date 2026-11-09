import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { installUint8ArrayToHex } from './uint8array-to-hex.js';
import { installMapGetOrInsertComputed } from './map-get-or-insert-computed.js';

function createMinimalPdf(width = 300, height = 400, pageCount = 1) {
  const pageRefs = Array.from({ length: pageCount }, (_, index) => `${3 + index * 2} 0 R`).join(' ');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${pageRefs}] /Count ${pageCount} >>`,
  ];
  for (let pageIndex = 0; pageIndex < pageCount; pageIndex++) {
    const pageObjectNumber = 3 + pageIndex * 2;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << >> /Contents ${pageObjectNumber + 1} 0 R >>`,
      '<< /Length 0 >>\nstream\n\nendstream',
    );
  }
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

test('legacy PDF.js imports PDFs when the runtime lacks Iterator, Promise.withResolvers, Uint8Array.toHex, and Map.getOrInsertComputed', async () => {
  const descriptor = Object.getOwnPropertyDescriptor(Uint8Array.prototype, 'toHex');
  const mapDescriptor = Object.getOwnPropertyDescriptor(Map.prototype, 'getOrInsertComputed');
  const iteratorDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'Iterator');
  const promiseWithResolversDescriptor = Object.getOwnPropertyDescriptor(Promise, 'withResolvers');
  try {
    delete Uint8Array.prototype.toHex;
    delete Map.prototype.getOrInsertComputed;
    assert.equal(Reflect.deleteProperty(Promise, 'withResolvers'), true);
    assert.equal(Reflect.deleteProperty(globalThis, 'Iterator'), true);
    const promiseCompatibility = await import('./promise-with-resolvers.js');
    assert.equal(promiseCompatibility.installPromiseWithResolvers(), true);
    const capability = Promise.withResolvers();
    capability.resolve('resolved');
    assert.equal(await capability.promise, 'resolved');
    assert.equal(installMapGetOrInsertComputed(), true);
    assert.equal(installUint8ArrayToHex(), true);
    assert.equal(new Uint8Array([0, 15, 16, 255]).toHex(), '000f10ff');

    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    assert.equal(typeof globalThis.Iterator, 'function', 'the legacy PDF.js entry must provide Iterator when the runtime does not');
    pdfjs.GlobalWorkerOptions.workerSrc = import.meta.resolve('pdfjs-dist/legacy/build/pdf.worker.min.mjs');

    for (const testPdf of [
      { filename: 'امتحان علوم ع 1 ترم أول 2027.pdf', width: 300, height: 400 },
      { filename: 'ordinary-school-test.pdf', width: 480, height: 640, pages: 3 },
    ]) {
      const file = new File([createMinimalPdf(testPdf.width, testPdf.height, testPdf.pages ?? 1)], testPdf.filename, { type: 'application/pdf' });
      assert.equal(file.name, testPdf.filename);
      const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
      try {
        const pdf = await task.promise;
        assert.equal(pdf.numPages, testPdf.pages ?? 1);
        for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
          const page = await pdf.getPage(pageNumber);
          assert.equal(page.getViewport({ scale: 1 }).width, testPdf.width);
          assert.equal(page.getViewport({ scale: 1 }).height, testPdf.height);
          await page.getOperatorList();
        }
      } finally {
        await task.destroy();
      }
    }
  } finally {
    if (descriptor) Object.defineProperty(Uint8Array.prototype, 'toHex', descriptor);
    else delete Uint8Array.prototype.toHex;
    if (mapDescriptor) Object.defineProperty(Map.prototype, 'getOrInsertComputed', mapDescriptor);
    else delete Map.prototype.getOrInsertComputed;
    if (promiseWithResolversDescriptor) Object.defineProperty(Promise, 'withResolvers', promiseWithResolversDescriptor);
    else Reflect.deleteProperty(Promise, 'withResolvers');
    if (iteratorDescriptor) Object.defineProperty(globalThis, 'Iterator', iteratorDescriptor);
    else Reflect.deleteProperty(globalThis, 'Iterator');
  }
});

test('PDF.js compatibility prelude is evaluated before either PDF.js entry point', () => {
  const pdfSource = readFileSync(new URL('./pdf.ts', import.meta.url), 'utf8');
  const workerSource = readFileSync(new URL('./pdf-worker-entry.ts', import.meta.url), 'utf8');
  const mainMapPrelude = pdfSource.indexOf("from './map-get-or-insert-computed.js'");
  const mainPrelude = pdfSource.indexOf("from './uint8array-to-hex.js'");
  const mainPromisePrelude = pdfSource.indexOf("from './promise-with-resolvers.js'");
  const mainPdfJs = pdfSource.indexOf("from 'pdfjs-dist/legacy/build/pdf.mjs'");
  const workerPromisePrelude = workerSource.indexOf("import './promise-with-resolvers.js'");
  const workerMapPrelude = workerSource.indexOf("import './map-get-or-insert-computed.js'");
  const workerPrelude = workerSource.indexOf("import './uint8array-to-hex.js'");
  const pdfWorker = workerSource.indexOf("import 'pdfjs-dist/legacy/build/pdf.worker.min.mjs'");
  assert.ok(mainMapPrelude >= 0 && mainPdfJs > mainMapPrelude);
  assert.ok(mainPrelude >= 0 && mainPdfJs > mainPrelude);
  assert.ok(mainPromisePrelude >= 0 && mainPdfJs > mainPromisePrelude);
  assert.ok(workerPromisePrelude >= 0 && pdfWorker > workerPromisePrelude);
  assert.ok(workerMapPrelude >= 0 && pdfWorker > workerMapPrelude);
  assert.ok(workerPrelude >= 0 && pdfWorker > workerPrelude);
  assert.ok(mainPdfJs >= 0 && pdfWorker >= 0, 'main PDF.js and worker must both use the legacy build');
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { installUint8ArrayToHex } from './uint8array-to-hex.js';

function createMinimalPdf() {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 400] /Resources << >> /Contents 4 0 R >>',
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

test('PDF.js imports PDFs when the WebView lacks Uint8Array.toHex', async () => {
  delete Uint8Array.prototype.toHex;
  installUint8ArrayToHex();

  assert.equal(new Uint8Array([0, 15, 16, 255]).toHex(), '000f10ff');

  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = import.meta.resolve('pdfjs-dist/legacy/build/pdf.worker.mjs');

  const filename = 'امتحان علوم ع 1 ترم أول 2027.pdf';
  const file = new File([createMinimalPdf()], filename, { type: 'application/pdf' });
  assert.equal(file.name, filename);

  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const pdf = await task.promise;
    assert.equal(pdf.numPages, 1);
    const page = await pdf.getPage(1);
    assert.equal(page.getViewport({ scale: 1 }).width, 300);
  } finally {
    await task.destroy();
  }
});

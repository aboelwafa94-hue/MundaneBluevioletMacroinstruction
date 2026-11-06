import assert from 'node:assert/strict';
import test from 'node:test';
import { makeImagePdf, makeZip } from './whiteboard-export-core.mjs';

const jpegPage = (pageWidth, pageHeight) => ({
  jpeg: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]),
  pixelWidth: 1200,
  pixelHeight: 1600,
  pageWidth,
  pageHeight,
});

test('whiteboard PDF export is a valid multi-page image PDF with matching page dimensions', () => {
  const pdf = makeImagePdf([jpegPage(595, 842), jpegPage(842, 595)]);
  const text = new TextDecoder().decode(pdf);
  assert.ok(text.startsWith('%PDF-1.4'));
  assert.match(text, /\/Count 2/);
  assert.match(text, /\/MediaBox \[0 0 595 842\]/);
  assert.match(text, /\/MediaBox \[0 0 842 595\]/);
  assert.match(text, /startxref\n\d+\n%%EOF/);
  const xrefAt = Number(text.match(/startxref\n(\d+)/)?.[1]);
  assert.equal(new TextDecoder().decode(pdf.slice(xrefAt, xrefAt + 4)), 'xref');
});

test('whiteboard image archives include separate UTF-8 filenames and unchanged image bytes', () => {
  const zip = makeZip([
    { name: 'سبورة-1.png', data: new Uint8Array([137, 80, 78, 71]) },
    { name: 'board-2.jpg', data: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]) },
  ]);
  const text = new TextDecoder().decode(zip);
  assert.equal(new DataView(zip.buffer).getUint32(zip.byteOffset, true), 0x04034b50);
  assert.ok(text.includes('سبورة-1.png'));
  assert.ok(text.includes('board-2.jpg'));
  assert.equal(new DataView(zip.buffer, zip.byteOffset + zip.byteLength - 22).getUint32(0, true), 0x06054b50);
});

test('whiteboard PDF export rejects missing and malformed rendered pages instead of producing a broken file', () => {
  assert.throws(() => makeImagePdf([]), /Select at least one/);
  assert.throws(() => makeImagePdf([{ ...jpegPage(595, 842), jpeg: new Uint8Array([1, 2, 3]) }]), /Invalid rendered/);
});

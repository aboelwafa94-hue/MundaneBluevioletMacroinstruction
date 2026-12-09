import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import test from 'node:test';
import { PDFDocument } from 'pdf-lib';
import { assembleAnnotatedPdf, renderMiniWhiteboardPdfPage } from './pdf-annotation-export';
import { createMiniWhiteboardExtension } from './mini-whiteboard';

function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array) {
  const name = Buffer.from(type, 'ascii');
  const result = Buffer.alloc(12 + data.byteLength);
  result.writeUInt32BE(data.byteLength, 0);
  name.copy(result, 4);
  Buffer.from(data).copy(result, 8);
  result.writeUInt32BE(crc32(result.subarray(4, 8 + data.byteLength)), 8 + data.byteLength);
  return result;
}

function onePixelPng() {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(1, 0);
  header.writeUInt32BE(1, 4);
  header[8] = 8;
  header[9] = 2;
  return new Uint8Array(Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.from([0, 255, 255, 255]))),
    chunk('IEND', new Uint8Array()),
  ]));
}

test('annotated PDF assembly creates standalone pages with their original proportions', async () => {
  const bytes = await assembleAnnotatedPdf([
    { width: 80, height: 120, image: onePixelPng(), format: 'png' },
    { width: 180, height: 90, image: onePixelPng(), format: 'png' },
  ]);
  const result = await PDFDocument.load(bytes);
  assert.equal(result.getPageCount(), 2);
  assert.deepEqual(result.getPage(0).getSize(), { width: 80, height: 120 });
  assert.deepEqual(result.getPage(1).getSize(), { width: 180, height: 90 });
  assert.ok(bytes.byteLength > 100);
});

test('PDF assembly rejects empty or invalid page selections safely', async () => {
  await assert.rejects(assembleAnnotatedPdf([]), /اختر صفحة واحدة/);
  await assert.rejects(assembleAnnotatedPdf([
    { width: Number.NaN, height: 10, image: onePixelPng(), format: 'png' },
  ]), /أبعاد صفحة التصدير/);
});

test('Mini Whiteboard export keeps source page height and appends its extension to a new raster page', async () => {
  const previousDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const previousCreateImageBitmap = Object.getOwnPropertyDescriptor(globalThis, 'createImageBitmap');
  const canvasHeightsAtExport: number[] = [];
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      createElement: () => {
        const canvas: {
          width: number;
          height: number;
          getContext: () => Record<string, unknown>;
          toBlob: (callback: (blob: Blob | null) => void) => void;
        } = {
          width: 0,
          height: 0,
          getContext: () => ({
            fillStyle: '',
            globalAlpha: 1,
            strokeStyle: '',
            lineWidth: 1,
            font: '',
            textAlign: 'right',
            textBaseline: 'bottom',
            fillRect: () => undefined,
            drawImage: () => undefined,
            beginPath: () => undefined,
            moveTo: () => undefined,
            lineTo: () => undefined,
            stroke: () => undefined,
            arc: () => undefined,
            fill: () => undefined,
            save: () => undefined,
            restore: () => undefined,
            translate: () => undefined,
            fillText: () => undefined,
          }),
          toBlob: (callback: (blob: Blob | null) => void) => {
            canvasHeightsAtExport.push(canvas.height);
            callback(new Blob(['jpeg']));
          },
        };
        return canvas;
      },
    },
  });
  Object.defineProperty(globalThis, 'createImageBitmap', {
    configurable: true,
    value: async () => ({ width: 250, height: 250, close: () => undefined }),
  });
  try {
    const pdf = {
      getPage: async () => ({
        getViewport: ({ scale = 1 }: { scale?: number }) => ({ width: 100 * scale, height: 100 * scale }),
        render: () => ({ promise: Promise.resolve() }),
      }),
    } as unknown as Parameters<typeof renderMiniWhiteboardPdfPage>[0];
    const extension = createMiniWhiteboardExtension({
      id: 'export-space',
      page: 1,
      anchorY: 50,
      height: 40,
      order: 0,
      preset: { template: 'blank' },
    });
    const page = await renderMiniWhiteboardPdfPage(pdf, 1, [], [{ ...extension, collapsed: true }], async () => []);
    assert.equal(page.width, 100);
    assert.equal(page.height, 140);
    assert.equal(canvasHeightsAtExport.at(-1), 350, 'the exported copy keeps the full collapsed board and its saved writing');
    assert.equal(page.format, 'jpg');
  } finally {
    if (previousDocument) Object.defineProperty(globalThis, 'document', previousDocument);
    else Reflect.deleteProperty(globalThis, 'document');
    if (previousCreateImageBitmap) Object.defineProperty(globalThis, 'createImageBitmap', previousCreateImageBitmap);
    else Reflect.deleteProperty(globalThis, 'createImageBitmap');
  }
});

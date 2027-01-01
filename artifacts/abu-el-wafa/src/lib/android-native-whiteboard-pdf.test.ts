import assert from 'node:assert/strict';
import test from 'node:test';
import { PDFDocument } from 'pdf-lib';
import { createAndroidNativeWhiteboardPdf } from './android-native-whiteboard-pdf';
import type { WhiteboardPageAppearance } from './whiteboard-state';

const baseAppearance: WhiteboardPageAppearance = {
  orientation: 'original',
  paperSize: 'original',
  template: 'blank',
  background: 'light',
  customColor: '#f7f8fa',
  lineSpacing: 28,
  lineColor: '#a9c9c8',
  lineOpacity: 46,
  splitAxis: 'vertical',
  splitRatio: 0.5,
};

test('native whiteboard transfer keeps every page size and local paper appearance', async () => {
  const blob = await createAndroidNativeWhiteboardPdf([
    { width: 800, height: 600, appearance: baseAppearance },
    {
      width: 500,
      height: 900,
      appearance: {
        ...baseAppearance,
        template: 'grid',
        background: 'custom',
        customColor: '#fff4d6',
      },
    },
  ]);
  assert.equal(blob.type, 'application/pdf');
  const document = await PDFDocument.load(await blob.arrayBuffer());
  assert.equal(document.getPageCount(), 2);
  assert.deepEqual(document.getPages().map((page) => page.getSize()), [
    { width: 800, height: 600 },
    { width: 500, height: 900 },
  ]);
  assert.ok(document.getPages()[1]!.node.Contents());
});

test('native whiteboard PDF rejects empty, oversized, and invalid page geometry', async () => {
  await assert.rejects(createAndroidNativeWhiteboardPdf([]), /عدد صفحات السبورة غير صالح/);
  await assert.rejects(
    createAndroidNativeWhiteboardPdf(Array.from({ length: 2_001 }, () => ({
      width: 10,
      height: 10,
      appearance: baseAppearance,
    }))),
    /عدد صفحات السبورة غير صالح/,
  );
  await assert.rejects(
    createAndroidNativeWhiteboardPdf([{ width: Number.NaN, height: 300, appearance: baseAppearance }]),
    /أبعاد صفحة السبورة غير صالحة/,
  );
});

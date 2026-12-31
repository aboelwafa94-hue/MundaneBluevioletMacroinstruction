import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const nativeReader = readFileSync(fileURLToPath(new URL(
  '../../src-tauri/gen/android/app/src/main/java/com/abuelwafa/studio/NativePdfReaderView.kt',
  import.meta.url,
)), 'utf8');
const miniMap = nativeReader.slice(
  nativeReader.indexOf('private fun drawMiniMap(canvas: Canvas)'),
  nativeReader.indexOf('private fun drawMiniMapViewport'),
);
const viewport = nativeReader.slice(
  nativeReader.indexOf('private fun drawMiniMapViewport'),
  nativeReader.indexOf('private fun handleMiniMapTouch'),
);
const navigation = nativeReader.slice(
  nativeReader.indexOf('private fun navigateFromMiniMap'),
  nativeReader.indexOf('fun zoomBy'),
);

test('native mini map reuses the visible-page bitmap without renderer work', () => {
  assert.match(miniMap, /cache\[layout\.pageIndex\]/);
  assert.doesNotMatch(miniMap, /PdfRenderer|renderWorker|openPage\(/);
});

test('mini map viewport and tap/drag navigation use the canonical PDF transform', () => {
  assert.match(viewport, /viewportRectangleToPdf/);
  assert.match(viewport, /pdfToViewport/);
  assert.match(navigation, /viewportToPdf/);
  assert.match(navigation, /PagePoint\(target\.x, target\.y\)/);
  assert.match(navigation, /refreshVisiblePages\(\)/);
});

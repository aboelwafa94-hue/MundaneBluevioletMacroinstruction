import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const pdfCanvas = readFileSync(new URL('../components/pdf-canvas.tsx', import.meta.url), 'utf8');
const pdfRuntime = readFileSync(new URL('./pdf.ts', import.meta.url), 'utf8');
const library = readFileSync(new URL('../pages/library.tsx', import.meta.url), 'utf8');

test('Android PDF rendering avoids the bitmap-copy cache and bounds large image memory', () => {
  // Rasterising into the visible canvas wipes it for the whole render, which is the
  // blank flash Android showed while zooming: every platform blits from an offscreen buffer.
  assert.match(pdfCanvas, /const renderCanvas = \(off = document\.createElement\('canvas'\)\);/);
  assert.doesNotMatch(pdfCanvas, /androidDiagnosticsEnabled\s*\?\s*ref\.current/);
  assert.match(pdfCanvas, /const maxPixels = androidDiagnosticsEnabled \? ANDROID_MAX_PIXELS : MAX_PIXELS/);
  assert.match(pdfCanvas, /if \(!androidDiagnosticsEnabled && drawCached\(\)\) return/);
  assert.match(pdfCanvas, /if \(!androidDiagnosticsEnabled && off\s+&&[\s\S]*?createImageBitmap\(off\)/);
  assert.match(pdfRuntime, /isAndroidTauriRuntime\(\) \? \{ canvasMaxAreaInBytes: 16_000_000 \}/);
});

test('zoom rasters only on quantised scale rungs, so a pinch stops restarting renders', () => {
  assert.match(pdfCanvas, /const rasterScale = quantizePdfRasterScale\(scale\);/);
  assert.match(pdfCanvas, /bitmapKey\(docId, generation, pageNumber, rasterScale, maxDpr\)/);
  assert.match(pdfCanvas, /\}, \[pdf, docId, pageNumber, rasterScale, maxDpr\]\);/);
});

test('Android zoom rerenders wait for pinch settling while page changes remain immediate', () => {
  assert.match(pdfCanvas, /const ANDROID_SCALE_RENDER_SETTLE_MS = 220/);
  assert.match(pdfCanvas, /const androidScaleOnlyChange = androidDiagnosticsEnabled\s*&&\s*!pageChanged/);
  assert.match(pdfCanvas, /const renderDelay = androidScaleOnlyChange[\s\S]*?Math\.max\(ANDROID_SCALE_RENDER_SETTLE_MS, normalDelay\)/);
  assert.match(pdfCanvas, /lastPage\.current = pageNumber;\s*lastScale\.current = rasterScale/);
});

test('changing page visibility priority does not cancel and restart an in-flight render', () => {
  assert.match(pdfCanvas, /const priorityRef = useRef\(priority\);\s*priorityRef\.current = priority;/);
  assert.match(pdfCanvas, /acquire\(priorityRef\.current, controller\.signal\)/);
  assert.match(pdfCanvas, /\}, \[pdf, docId, pageNumber, rasterScale, maxDpr\]\);/);
});

test('library status identifies Android and desktop builds instead of always saying web prototype', () => {
  assert.match(library, /const androidApp = isTauri\(\) && \/Android\/i\.test\(navigator\.userAgent\)/);
  assert.match(library, /const windowsApp = isTauri\(\) && \/Windows\/i\.test\(navigator\.userAgent\)/);
  assert.match(library, /const runtimeLabel = androidApp[\s\S]*?windowsApp[\s\S]*?نسخة ويب تجريبية/);
  assert.doesNotMatch(library, /t\('نسخة ويب تجريبية — ليست EXE', 'Web prototype — not an EXE'\)/);
});

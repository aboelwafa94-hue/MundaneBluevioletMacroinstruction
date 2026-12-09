import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clampPdfScrubberPanelPosition,
  computePdfPageScrubberInsets,
  pageAtScrubberProgress,
  pageScrubberProgress,
  positionPdfScrubberPanel,
} from './pdf-page-scrubber';

test('positions the page keypad beside the vertical scrubber and clamps it to the screen', () => {
  assert.deepEqual(positionPdfScrubberPanel({
    axis: 'vertical',
    anchor: { left: 960, top: 380, right: 1000, bottom: 420 },
    panelWidth: 224,
    panelHeight: 300,
    viewportWidth: 1000,
    viewportHeight: 800,
  }), { left: 728, top: 250 });
  assert.deepEqual(clampPdfScrubberPanelPosition({
    position: { left: 980, top: -100 },
    panelWidth: 224,
    panelHeight: 300,
    viewportWidth: 1000,
    viewportHeight: 800,
  }), { left: 768, top: 8 });
});

test('positions the page keypad above a horizontal scrubber when there is room', () => {
  assert.deepEqual(positionPdfScrubberPanel({
    axis: 'horizontal',
    anchor: { left: 470, top: 740, right: 530, bottom: 780 },
    panelWidth: 224,
    panelHeight: 300,
    viewportWidth: 1000,
    viewportHeight: 800,
  }), { left: 388, top: 432 });
});

test('maps page numbers to a stable scrubber position', () => {
  assert.equal(pageScrubberProgress(1, 101), 0);
  assert.equal(pageScrubberProgress(51, 101), 0.5);
  assert.equal(pageScrubberProgress(101, 101), 1);
  assert.equal(pageScrubberProgress(30, 1), 0);
});

test('maps a dragged scrubber position to a bounded page number', () => {
  assert.equal(pageAtScrubberProgress(0, 101), 1);
  assert.equal(pageAtScrubberProgress(0.5, 101), 51);
  assert.equal(pageAtScrubberProgress(1, 101), 101);
  assert.equal(pageAtScrubberProgress(-2, 6), 1);
  assert.equal(pageAtScrubberProgress(3, 6), 6);
  assert.equal(pageAtScrubberProgress(Number.NaN, 6), 1);
  assert.equal(pageAtScrubberProgress(0.7, 1), 1);
});

test('aligns the scrubber with the visible PDF reader area', () => {
  assert.deepEqual(computePdfPageScrubberInsets({
    axis: 'vertical',
    host: { left: 0, top: 80, right: 1000, bottom: 780 },
    reader: { left: 0, top: 130, right: 960, bottom: 740 },
    fallback: { top: 0, right: 0, bottom: 0, left: 0 },
  }), { top: 50, right: 40, bottom: 40, left: 0 });
});

test('starts below fullscreen and docked toolbar controls that overlap the scrubber edge', () => {
  assert.deepEqual(computePdfPageScrubberInsets({
    axis: 'vertical',
    host: { left: 0, top: 0, right: 1000, bottom: 700 },
    reader: { left: 0, top: 0, right: 1000, bottom: 700 },
    fallback: { top: 0, right: 0, bottom: 0, left: 0 },
    topObstructions: [
      { left: 950, top: 8, right: 990, bottom: 52 },
      { left: 0, top: 8, right: 760, bottom: 72 },
    ],
  }), { top: 60, right: 0, bottom: 0, left: 0 });
});

test('ends above bottom-right page controls without shortening for unrelated controls', () => {
  assert.deepEqual(computePdfPageScrubberInsets({
    axis: 'vertical',
    host: { left: 0, top: 0, right: 1000, bottom: 700 },
    reader: { left: 0, top: 0, right: 1000, bottom: 700 },
    fallback: { top: 0, right: 0, bottom: 0, left: 0 },
    bottomObstructions: [
      { left: 948, top: 640, right: 1000, bottom: 700 },
      { left: 0, top: 640, right: 800, bottom: 700 },
    ],
  }), { top: 0, right: 0, bottom: 68, left: 0 });
});

test('adds a small gap above a bottom-docked toolbar', () => {
  assert.deepEqual(computePdfPageScrubberInsets({
    axis: 'vertical',
    host: { left: 0, top: 0, right: 1000, bottom: 700 },
    reader: { left: 0, top: 0, right: 1000, bottom: 620 },
    fallback: { top: 0, right: 0, bottom: 80, left: 0 },
    bottomObstructions: [{ left: 940, top: 620, right: 1000, bottom: 700 }],
  }), { top: 0, right: 0, bottom: 88, left: 0 });
});

test('never moves the track back over a top control in a short viewport', () => {
  assert.deepEqual(computePdfPageScrubberInsets({
    axis: 'vertical',
    host: { left: 0, top: 0, right: 500, bottom: 100 },
    reader: { left: 0, top: 0, right: 500, bottom: 100 },
    fallback: { top: 0, right: 0, bottom: 0, left: 0 },
    topObstructions: [{ left: 450, top: 0, right: 500, bottom: 90 }],
  }), { top: 98, right: 0, bottom: 0, left: 0 });
});

test('uses the reader bounds for horizontal layouts without vertical obstruction offsets', () => {
  assert.deepEqual(computePdfPageScrubberInsets({
    axis: 'horizontal',
    host: { left: 0, top: 0, right: 1000, bottom: 700 },
    reader: { left: 48, top: 36, right: 952, bottom: 640 },
    fallback: { top: 0, right: 0, bottom: 0, left: 0 },
    topObstructions: [{ left: 950, top: 0, right: 1000, bottom: 80 }],
  }), { top: 36, right: 48, bottom: 60, left: 48 });
});

test('raises a horizontal scrubber above bottom controls that reach its track', () => {
  assert.deepEqual(computePdfPageScrubberInsets({
    axis: 'horizontal',
    host: { left: 0, top: 0, right: 1000, bottom: 700 },
    reader: { left: 48, top: 36, right: 952, bottom: 640 },
    fallback: { top: 0, right: 0, bottom: 0, left: 0 },
    bottomObstructions: [{ left: 900, top: 590, right: 1000, bottom: 640 }],
  }), { top: 36, right: 48, bottom: 118, left: 48 });
});

test('trackMargin keeps vertical rail clear of both ends, and the slide scrubber shows outside fullscreen', async () => {
  const base = {
    axis: 'vertical' as const,
    host: { left: 0, top: 0, right: 1000, bottom: 700 },
    reader: { left: 0, top: 0, right: 1000, bottom: 700 },
    fallback: { top: 0, right: 0, bottom: 0, left: 0 },
  };
  assert.deepEqual(computePdfPageScrubberInsets({ ...base, trackMargin: 44 }), { top: 44, right: 0, bottom: 44, left: 0 });
  assert.deepEqual(computePdfPageScrubberInsets({ ...base, axis: 'horizontal', trackMargin: 44 }), { top: 0, right: 0, bottom: 0, left: 0 });
  const { readFileSync } = await import('node:fs');
  const ws = readFileSync(new URL('../pages/workspace.tsx', import.meta.url), 'utf8');
  assert.match(ws, /const pptxSlideScrubberEnabled = meta\?\.kind === 'pptx' && layer === 'page' && pageCount > 1;/);
  assert.match(readFileSync(new URL('../components/pdf-page-scrubber.tsx', import.meta.url), 'utf8'), /trackMargin: 44/);
});

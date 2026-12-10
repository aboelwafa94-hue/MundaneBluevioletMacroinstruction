import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PDF_TILE_CSS_SIZE, PDF_TILE_PREFETCH_RING, choosePdfTilePrefetchRing,
  pdfTileScaleForZoom, planVisiblePdfTiles, visiblePdfCanvasRect,
  pdfPageQuadFromBoundingRect,
} from './pdf-viewport-tiles';

test('tile raster scale stays above the live zoom level with a one-rung cushion', () => {
  for (const scale of [0.5, 1, 1.37, 2.4, 8]) {
    assert.ok(pdfTileScaleForZoom(scale) > scale);
  }
});

test('visible crop maps to local canvas coordinates without scaling the PDF page again', () => {
  const visible = visiblePdfCanvasRect({
    quad: {
      p1: { x: 100, y: 50 }, p2: { x: 500, y: 50 },
      p3: { x: 500, y: 850 }, p4: { x: 100, y: 850 },
    },
    viewport: { left: 200, top: 250, right: 400, bottom: 650 },
    localWidth: 800,
    localHeight: 1600,
  });
  assert.deepEqual(visible, { left: 200, top: 400, right: 600, bottom: 1200 });
});

test('visible crop maps correctly through a rotated page surface', () => {
  const quad = pdfPageQuadFromBoundingRect({
    rect: { left: 0, top: 100, right: 400, bottom: 900 },
    localWidth: 800,
    localHeight: 400,
    rotation: 90,
  });
  const visible = visiblePdfCanvasRect({
    quad,
    viewport: { left: 100, top: 200, right: 300, bottom: 800 },
    localWidth: 800,
    localHeight: 400,
  });
  assert.deepEqual(visible, { left: 100, top: 100, right: 700, bottom: 300 });
});

test('tile plan covers the visible crop, stays inside page bounds and adds a small warm ring', () => {
  const tiles = planVisiblePdfTiles({
    pageWidth: 1000,
    pageHeight: 1600,
    scaleX: 2,
    scaleY: 2,
    tileScale: 2,
    visible: { left: 800, top: 1200, right: 1000, bottom: 1600 },
    prefetchRing: 0,
  });
  assert.equal(PDF_TILE_CSS_SIZE, 384);
  assert.ok(tiles.length > 0);
  assert.ok(tiles.some((tile) => tile.cssLeft <= 800));
  assert.ok(tiles.some((tile) => tile.cssLeft + tile.cssWidth >= 1000));
  assert.ok(tiles.some((tile) => tile.cssTop <= 1200));
  assert.ok(tiles.some((tile) => tile.cssTop + tile.cssHeight >= 1600));
  assert.ok(tiles.every((tile) => tile.pageX >= 0 && tile.pageY >= 0
    && tile.pageX + tile.pageWidth <= 1000
    && tile.pageY + tile.pageHeight <= 1600));
  assert.equal(tiles[0]?.xIndex, 2);
  assert.equal(tiles[0]?.yIndex, 3);
});

test('the current page expands its tile cache ring only after settling with enough memory headroom', () => {
  assert.equal(PDF_TILE_PREFETCH_RING, 1);
  assert.equal(choosePdfTilePrefetchRing({
    isCurrentPage: true,
    scrollSettled: true,
    usedBytes: 40,
    budgetBytes: 100,
    requiredBytes: 60,
  }), 2);
  assert.equal(choosePdfTilePrefetchRing({
    isCurrentPage: true,
    scrollSettled: true,
    usedBytes: 41,
    budgetBytes: 100,
    requiredBytes: 60,
  }), 1, 'the expanded ring must not overrun the current cache budget');
  assert.equal(choosePdfTilePrefetchRing({
    isCurrentPage: false,
    scrollSettled: true,
    usedBytes: 0,
    budgetBytes: 100,
    requiredBytes: 10,
  }), 1, 'neighboring pages keep the smaller base ring');
  assert.equal(choosePdfTilePrefetchRing({
    isCurrentPage: true,
    scrollSettled: false,
    usedBytes: 0,
    budgetBytes: 100,
    requiredBytes: 10,
  }), 1, 'the wider ring waits until movement settles');
});

test('the expanded ring preserves the base neighborhood and adds only nearby tiles', () => {
  const input = {
    pageWidth: 2400,
    pageHeight: 3400,
    scaleX: 2,
    scaleY: 2,
    tileScale: 2,
    visible: { left: 900, top: 1200, right: 1300, bottom: 1600 },
  };
  const base = planVisiblePdfTiles({ ...input, prefetchRing: PDF_TILE_PREFETCH_RING });
  const expanded = planVisiblePdfTiles({ ...input, prefetchRing: PDF_TILE_PREFETCH_RING + 1 });
  const expandedKeys = new Set(expanded.map((tile) => `${tile.xIndex}:${tile.yIndex}`));
  assert.ok(expanded.length > base.length);
  assert.ok(base.every((tile) => expandedKeys.has(`${tile.xIndex}:${tile.yIndex}`)));
  assert.ok(expanded.every((tile) => tile.pageX >= 0 && tile.pageY >= 0
    && tile.pageX + tile.pageWidth <= input.pageWidth
    && tile.pageY + tile.pageHeight <= input.pageHeight));
});


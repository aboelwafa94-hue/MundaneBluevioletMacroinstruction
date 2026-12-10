import { PDF_RASTER_SCALE_STEP } from './pdf-raster-scale';

export const PDF_TILE_CSS_SIZE = 384;
export const PDF_TILE_PREFETCH_RING = 1;

/** Warm one extra tile ring only for the current page after settling and with measured cache headroom. */
export function choosePdfTilePrefetchRing(input: {
  isCurrentPage: boolean;
  scrollSettled: boolean;
  usedBytes: number;
  budgetBytes: number;
  requiredBytes: number;
}): number {
  const { isCurrentPage, scrollSettled, usedBytes, budgetBytes, requiredBytes } = input;
  if (!isCurrentPage || !scrollSettled
    || ![usedBytes, budgetBytes, requiredBytes].every(Number.isFinite)) return PDF_TILE_PREFETCH_RING;
  const availableBytes = Math.max(0, budgetBytes - usedBytes);
  return availableBytes >= Math.max(0, requiredBytes)
    ? PDF_TILE_PREFETCH_RING + 1
    : PDF_TILE_PREFETCH_RING;
}

export interface PdfPageRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface PdfPageQuad {
  p1: { x: number; y: number };
  p2: { x: number; y: number };
  p3: { x: number; y: number };
  p4: { x: number; y: number };
}

export function pdfPageQuadFromBoundingRect(input: {
  rect: PdfPageRect;
  localWidth: number;
  localHeight: number;
  rotation: number;
}): PdfPageQuad {
  const { rect, localWidth, localHeight } = input;
  const angle = (((input.rotation % 360) + 360) % 360) * Math.PI / 180;
  const cosine = Math.cos(angle);
  const sine = Math.sin(angle);
  const centerX = (rect.left + rect.right) / 2;
  const centerY = (rect.top + rect.bottom) / 2;
  const localCenterX = localWidth / 2;
  const localCenterY = localHeight / 2;
  const toScreen = (x: number, y: number) => ({
    x: centerX + (x - localCenterX) * cosine - (y - localCenterY) * sine,
    y: centerY + (x - localCenterX) * sine + (y - localCenterY) * cosine,
  });
  return {
    p1: toScreen(0, 0),
    p2: toScreen(localWidth, 0),
    p3: toScreen(localWidth, localHeight),
    p4: toScreen(0, localHeight),
  };
}

export interface PdfVisibleTile {
  xIndex: number;
  yIndex: number;
  pageX: number;
  pageY: number;
  pageWidth: number;
  pageHeight: number;
  cssLeft: number;
  cssTop: number;
  cssWidth: number;
  cssHeight: number;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** Add one higher raster rung so small ongoing zoom changes never upscale the active tile. */
export function pdfTileScaleForZoom(scale: number, step = PDF_RASTER_SCALE_STEP): number {
  if (!Number.isFinite(scale) || scale <= 0) return 0.25;
  if (!Number.isFinite(step) || step <= 1) return Math.round(scale * 1000) / 1000;
  const logStep = Math.log(step);
  const rung = Math.ceil(Math.log(scale) / logStep) + 1;
  return Math.round(Math.exp(rung * logStep) * 1000) / 1000;
}

/** Convert the part of a transformed PDF canvas inside its scroll viewport to local CSS coordinates. */
export function visiblePdfCanvasRect(input: {
  quad: PdfPageQuad;
  viewport: PdfPageRect;
  localWidth: number;
  localHeight: number;
}): PdfPageRect | null {
  const { quad, viewport, localWidth, localHeight } = input;
  if (!(localWidth > 0 && localHeight > 0)) return null;
  const pageBounds = {
    left: Math.min(quad.p1.x, quad.p2.x, quad.p3.x, quad.p4.x),
    top: Math.min(quad.p1.y, quad.p2.y, quad.p3.y, quad.p4.y),
    right: Math.max(quad.p1.x, quad.p2.x, quad.p3.x, quad.p4.x),
    bottom: Math.max(quad.p1.y, quad.p2.y, quad.p3.y, quad.p4.y),
  };
  const intersection = {
    left: Math.max(pageBounds.left, viewport.left),
    top: Math.max(pageBounds.top, viewport.top),
    right: Math.min(pageBounds.right, viewport.right),
    bottom: Math.min(pageBounds.bottom, viewport.bottom),
  };
  if (intersection.right <= intersection.left || intersection.bottom <= intersection.top) return null;

  const axisX = { x: quad.p2.x - quad.p1.x, y: quad.p2.y - quad.p1.y };
  const axisY = { x: quad.p4.x - quad.p1.x, y: quad.p4.y - quad.p1.y };
  const determinant = axisX.x * axisY.y - axisX.y * axisY.x;
  if (!Number.isFinite(determinant) || Math.abs(determinant) < 0.0001) return null;

  const toLocal = (x: number, y: number) => {
    const dx = x - quad.p1.x;
    const dy = y - quad.p1.y;
    return {
      x: (dx * axisY.y - dy * axisY.x) / determinant,
      y: (axisX.x * dy - axisX.y * dx) / determinant,
    };
  };
  const points = [
    toLocal(intersection.left, intersection.top),
    toLocal(intersection.right, intersection.top),
    toLocal(intersection.left, intersection.bottom),
    toLocal(intersection.right, intersection.bottom),
  ];
  const left = clamp(Math.min(...points.map((point) => point.x)) * localWidth, 0, localWidth);
  const top = clamp(Math.min(...points.map((point) => point.y)) * localHeight, 0, localHeight);
  const right = clamp(Math.max(...points.map((point) => point.x)) * localWidth, 0, localWidth);
  const bottom = clamp(Math.max(...points.map((point) => point.y)) * localHeight, 0, localHeight);
  return right > left && bottom > top ? { left, top, right, bottom } : null;
}

/** Build a bounded tile window around the visible page crop. Coordinates are in PDF page points. */
export function planVisiblePdfTiles(input: {
  pageWidth: number;
  pageHeight: number;
  scaleX: number;
  scaleY: number;
  tileScale: number;
  visible: PdfPageRect;
  tileCssSize?: number;
  prefetchRing?: number;
}): PdfVisibleTile[] {
  const {
    pageWidth, pageHeight, scaleX, scaleY, tileScale,
    tileCssSize = PDF_TILE_CSS_SIZE,
    prefetchRing = PDF_TILE_PREFETCH_RING,
  } = input;
  if (![pageWidth, pageHeight, scaleX, scaleY, tileScale, tileCssSize]
    .every((value) => Number.isFinite(value) && value > 0)) return [];

  const visibleLeft = clamp(input.visible.left / scaleX, 0, pageWidth);
  const visibleTop = clamp(input.visible.top / scaleY, 0, pageHeight);
  const visibleRight = clamp(input.visible.right / scaleX, visibleLeft, pageWidth);
  const visibleBottom = clamp(input.visible.bottom / scaleY, visibleTop, pageHeight);
  if (visibleRight <= visibleLeft || visibleBottom <= visibleTop) return [];

  const tilePageSize = tileCssSize / tileScale;
  const ring = Math.max(0, Math.floor(prefetchRing));
  const firstX = Math.max(0, Math.floor(visibleLeft / tilePageSize) - ring);
  const firstY = Math.max(0, Math.floor(visibleTop / tilePageSize) - ring);
  const lastX = Math.max(firstX, Math.ceil(visibleRight / tilePageSize) - 1 + ring);
  const lastY = Math.max(firstY, Math.ceil(visibleBottom / tilePageSize) - 1 + ring);
  const maxX = Math.ceil(pageWidth / tilePageSize) - 1;
  const maxY = Math.ceil(pageHeight / tilePageSize) - 1;
  const tiles: PdfVisibleTile[] = [];

  for (let yIndex = firstY; yIndex <= Math.min(lastY, maxY); yIndex++) {
    for (let xIndex = firstX; xIndex <= Math.min(lastX, maxX); xIndex++) {
      const pageX = xIndex * tilePageSize;
      const pageY = yIndex * tilePageSize;
      const tileWidth = Math.min(tilePageSize, pageWidth - pageX);
      const tileHeight = Math.min(tilePageSize, pageHeight - pageY);
      if (tileWidth <= 0 || tileHeight <= 0) continue;
      tiles.push({
        xIndex,
        yIndex,
        pageX,
        pageY,
        pageWidth: tileWidth,
        pageHeight: tileHeight,
        cssLeft: pageX * scaleX,
        cssTop: pageY * scaleY,
        cssWidth: tileWidth * scaleX,
        cssHeight: tileHeight * scaleY,
      });
    }
  }
  const centerX = (visibleLeft + visibleRight) / 2;
  const centerY = (visibleTop + visibleBottom) / 2;
  return tiles.sort((a, b) => {
    const distance = (tile: PdfVisibleTile) => {
      const x = tile.pageX + tile.pageWidth / 2 - centerX;
      const y = tile.pageY + tile.pageHeight / 2 - centerY;
      return x * x + y * y;
    };
    return distance(a) - distance(b);
  });
}

export type PdfDisplayFit = 'width' | 'page' | 'fill' | 'stretch' | 'manual';

export interface PdfDisplayGeometry {
  width: number;
  height: number;
  scale: number;
  scaleX: number;
  scaleY: number;
  contentWidth: number;
  contentHeight: number;
  left: number;
  top: number;
}

export interface PdfPageAnchor {
  x: number;
  y: number;
}

export interface PdfContinuousPageLayout {
  tops: number[];
  lefts: number[];
  ws: number[];
  hs: number[];
  scaleXs: number[];
  scaleYs: number[];
  renderScales: number[];
  total: number;
  totalWidth: number;
  maxW: number;
  maxPtW: number;
  averagePageHeight: number;
}

export interface VisiblePdfPageRange {
  first: number;
  last: number;
  current: number;
}

const finiteDimension = (value: number) => Number.isFinite(value) && value > 0 ? value : 1;
const clamp01 = (value: number) => Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0.5));

/** Keep pinch zoom steps subpixel-sized on large pages while preserving the configured zoom limits. */
export function scaleZoomByFactor(current: number, factor: number, min: number, max: number): number {
  const safeMin = Number.isFinite(min) && min > 0 ? min : 0.25;
  const safeMax = Number.isFinite(max) && max >= safeMin ? max : safeMin;
  const raw = Number.isFinite(current) && Number.isFinite(factor) && factor > 0
    ? current * factor
    : safeMin;
  const rounded = Math.round(raw * 1000) / 1000;
  return Math.max(safeMin, Math.min(safeMax, rounded));
}

function lastPageStartingBefore(tops: number[], position: number) {
  let low = 0, high = tops.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (tops[middle] <= position) low = middle;
    else high = middle - 1;
  }
  return low;
}

/** Computes a page slot without changing its ratio except in the explicit Stretch mode. */
export function computePdfDisplayGeometry(
  pageWidth: number,
  pageHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  mode: PdfDisplayFit,
  manualScale = 1,
): PdfDisplayGeometry {
  const pw = finiteDimension(pageWidth);
  const ph = finiteDimension(pageHeight);
  const vw = finiteDimension(viewportWidth);
  const vh = finiteDimension(viewportHeight);
  const safeManualScale = Number.isFinite(manualScale) ? Math.max(0.05, manualScale) : 1;

  let scaleX: number;
  let scaleY: number;
  if (mode === 'stretch') {
    scaleX = (vw / pw) * safeManualScale;
    scaleY = (vh / ph) * safeManualScale;
  } else {
    const widthScale = vw / pw;
    const heightScale = vh / ph;
    const scale = mode === 'width' ? widthScale
      : mode === 'page' ? Math.min(widthScale, heightScale)
        : mode === 'fill' ? Math.max(widthScale, heightScale)
          : safeManualScale;
    scaleX = scaleY = scale;
  }

  const width = Math.max(1, pw * scaleX);
  const height = Math.max(1, ph * scaleY);
  const contentWidth = Math.max(vw, width);
  const contentHeight = Math.max(vh, height);
  return {
    width,
    height,
    scale: Math.sqrt(scaleX * scaleY),
    scaleX,
    scaleY,
    contentWidth,
    contentHeight,
    left: Math.max(0, (contentWidth - width) / 2),
    top: Math.max(0, (contentHeight - height) / 2),
  };
}

/** Lays PDF pages in one vertical flow with optional per-page width normalization. */
export function computePdfContinuousPageLayout(input: {
  pages: Array<{ w: number; h: number }>;
  referencePage: number;
  viewportWidth: number;
  viewportHeight: number;
  mode: PdfDisplayFit;
  manualScale?: number;
  normalizePageWidths?: boolean;
  gap?: number;
}): PdfContinuousPageLayout {
  const { pages, viewportWidth, viewportHeight, mode } = input;
  const referenceIndex = Math.max(0, Math.min(pages.length - 1, Math.floor(input.referencePage)));
  const reference = pages[referenceIndex] ?? { w: 1, h: 1 };
  const geometry = computePdfDisplayGeometry(
    reference.w,
    reference.h,
    viewportWidth,
    viewportHeight,
    mode,
    input.manualScale,
  );
  const scaleX = geometry.scaleX;
  const scaleY = geometry.scaleY;
  const gap = Math.max(0, Number.isFinite(input.gap) ? input.gap! : 16);
  const normalizePageWidths = mode === 'width' || input.normalizePageWidths === true;
  const scaleXs = pages.map((page) => normalizePageWidths
    ? geometry.width / finiteDimension(page.w)
    : scaleX);
  const scaleYs = pages.map((_, index) => normalizePageWidths
    ? scaleXs[index]
    : scaleY);
  const ws = pages.map((page, index) => Math.max(1, Math.round(finiteDimension(page.w) * scaleXs[index])));
  const hs = pages.map((page, index) => Math.max(1, Math.round(finiteDimension(page.h) * scaleYs[index])));
  const maxW = Math.max(0, ...ws);
  const pageStackHeight = hs.reduce((sum, height) => sum + height, 0) + Math.max(0, pages.length - 1) * gap;
  const averagePageHeight = hs.length ? hs.reduce((sum, height) => sum + height, 0) / hs.length : 0;
  const total = Math.max(finiteDimension(viewportHeight), pageStackHeight);
  const verticalInset = Math.max(0, (total - pageStackHeight) / 2);
  const totalWidth = Math.max(finiteDimension(viewportWidth), maxW);
  const tops: number[] = [];
  const lefts = ws.map((width) => Math.max(0, (totalWidth - width) / 2));
  let top = verticalInset;
  for (const height of hs) {
    tops.push(top);
    top += height + gap;
  }
  return {
    tops,
    lefts,
    ws,
    hs,
    scaleXs,
    scaleYs,
    renderScales: pages.map((_, index) => Math.max(scaleXs[index], scaleYs[index])),
    total,
    totalWidth,
    maxW,
    maxPtW: Math.max(0, ...pages.map((page) => finiteDimension(page.w))),
    averagePageHeight,
  };
}

/** Finds visible pages and the page nearest a configurable viewport point in a vertical PDF flow. */
export function getVisiblePdfPageRange(
  tops: number[],
  heights: number[],
  scrollTop: number,
  viewportHeight: number,
  activePosition = 0.5,
): VisiblePdfPageRange {
  if (!tops.length || tops.length !== heights.length) return { first: 0, last: -1, current: 0 };
  const safeTop = Math.max(0, Number.isFinite(scrollTop) ? scrollTop : 0);
  const safeHeight = finiteDimension(viewportHeight);
  const end = safeTop + safeHeight;
  const lastIndex = tops.length - 1;
  let first = lastPageStartingBefore(tops, safeTop);
  if (tops[first] + heights[first] <= safeTop && first < lastIndex) first++;
  let last = lastPageStartingBefore(tops, end);
  while (last < lastIndex && tops[last] + heights[last] < end) last++;
  const focus = safeTop + safeHeight * clamp01(activePosition);
  let current = lastPageStartingBefore(tops, focus);
  const lastPageEnd = tops[lastIndex] + finiteDimension(heights[lastIndex]);
  if (end >= lastPageEnd - 2) current = lastIndex;
  else if (tops[current] + heights[current] < focus && current < lastIndex) current++;
  return {
    first: Math.max(0, Math.min(lastIndex, first)),
    last: Math.max(0, Math.min(lastIndex, last)),
    current: Math.max(0, Math.min(lastIndex, current)),
  };
}

/** The page point currently under the viewport center, normalized to page coordinates. */
export function pageAnchorAtViewportCenter(input: {
  pageLeft: number;
  pageTop: number;
  pageWidth: number;
  pageHeight: number;
  scrollLeft: number;
  scrollTop: number;
  viewportWidth: number;
  viewportHeight: number;
}): PdfPageAnchor {
  return pageAnchorAtViewportPoint({
    ...input,
    viewportX: input.viewportWidth / 2,
    viewportY: input.viewportHeight / 2,
  });
}

export function pageAnchorAtViewportPoint(input: {
  pageLeft: number;
  pageTop: number;
  pageWidth: number;
  pageHeight: number;
  scrollLeft: number;
  scrollTop: number;
  viewportX: number;
  viewportY: number;
}): PdfPageAnchor {
  return {
    x: clamp01((input.scrollLeft + input.viewportX - input.pageLeft) / finiteDimension(input.pageWidth)),
    y: clamp01((input.scrollTop + input.viewportY - input.pageTop) / finiteDimension(input.pageHeight)),
  };
}

/** Scroll offsets that keep a normalized page point at the viewport center. */
export function scrollToPageAnchor(input: {
  pageLeft: number;
  pageTop: number;
  pageWidth: number;
  pageHeight: number;
  anchor: PdfPageAnchor;
  viewportWidth: number;
  viewportHeight: number;
  contentWidth: number;
  contentHeight: number;
}) {
  return scrollPageAnchorToViewportPoint({
    ...input,
    viewportX: input.viewportWidth / 2,
    viewportY: input.viewportHeight / 2,
  });
}

export function scrollPageAnchorToViewportPoint(input: {
  pageLeft: number;
  pageTop: number;
  pageWidth: number;
  pageHeight: number;
  anchor: PdfPageAnchor;
  viewportX: number;
  viewportY: number;
  viewportWidth: number;
  viewportHeight: number;
  contentWidth: number;
  contentHeight: number;
}) {
  return {
    left: Math.max(0, Math.min(
      Math.max(0, input.contentWidth - input.viewportWidth),
      input.pageLeft + clamp01(input.anchor.x) * input.pageWidth - input.viewportX,
    )),
    top: Math.max(0, Math.min(
      Math.max(0, input.contentHeight - input.viewportHeight),
      input.pageTop + clamp01(input.anchor.y) * input.pageHeight - input.viewportY,
    )),
  };
}

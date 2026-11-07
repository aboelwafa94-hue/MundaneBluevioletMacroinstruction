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

const finiteDimension = (value: number) => Number.isFinite(value) && value > 0 ? value : 1;
const clamp01 = (value: number) => Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0.5));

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

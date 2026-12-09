export function pageScrubberProgress(page: number, pageCount: number) {
  if (pageCount <= 1) return 0;
  return (Math.max(1, Math.min(pageCount, Math.floor(page))) - 1) / (pageCount - 1);
}

export function pageAtScrubberProgress(progress: number, pageCount: number) {
  const safeCount = Math.max(1, Math.floor(pageCount));
  if (safeCount === 1) return 1;
  const safeProgress = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  return Math.round(safeProgress * (safeCount - 1)) + 1;
}

export type PdfScrubberRect = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

export type PdfScrubberInsets = {
  top: number;
  right: number;
  bottom: number;
  left: number;
};

export type PdfScrubberPanelPosition = {
  top: number;
  left: number;
};

export function clampPdfScrubberPanelPosition(input: {
  position: PdfScrubberPanelPosition;
  panelWidth: number;
  panelHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  margin?: number;
}): PdfScrubberPanelPosition {
  const { position, panelWidth, panelHeight, viewportWidth, viewportHeight, margin = 8 } = input;
  const maxLeft = Math.max(margin, viewportWidth - panelWidth - margin);
  const maxTop = Math.max(margin, viewportHeight - panelHeight - margin);
  return {
    left: Math.min(maxLeft, Math.max(margin, Number.isFinite(position.left) ? position.left : margin)),
    top: Math.min(maxTop, Math.max(margin, Number.isFinite(position.top) ? position.top : margin)),
  };
}

export function positionPdfScrubberPanel(input: {
  axis: 'horizontal' | 'vertical';
  anchor: PdfScrubberRect;
  panelWidth: number;
  panelHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  gap?: number;
  margin?: number;
}): PdfScrubberPanelPosition {
  const { axis, anchor, panelWidth, panelHeight, viewportWidth, viewportHeight, gap = 8, margin = 8 } = input;
  let left: number;
  let top: number;

  if (axis === 'vertical') {
    const leftSide = anchor.left - panelWidth - gap;
    const rightSide = anchor.right + gap;
    const fitsLeft = leftSide >= margin;
    const fitsRight = rightSide + panelWidth <= viewportWidth - margin;
    left = fitsLeft ? leftSide : fitsRight ? rightSide : leftSide;
    top = anchor.top + (anchor.bottom - anchor.top - panelHeight) / 2;
  } else {
    const above = anchor.top - panelHeight - gap;
    const below = anchor.bottom + gap;
    const fitsAbove = above >= margin;
    const fitsBelow = below + panelHeight <= viewportHeight - margin;
    top = fitsAbove ? above : fitsBelow ? below : above;
    left = anchor.left + (anchor.right - anchor.left - panelWidth) / 2;
  }

  return clampPdfScrubberPanelPosition({
    position: { top, left },
    panelWidth,
    panelHeight,
    viewportWidth,
    viewportHeight,
    margin,
  });
}

export function computePdfPageScrubberInsets(input: {
  axis: 'horizontal' | 'vertical';
  host: PdfScrubberRect;
  reader: PdfScrubberRect;
  fallback: PdfScrubberInsets;
  topObstructions?: PdfScrubberRect[];
  bottomObstructions?: PdfScrubberRect[];
  railWidth?: number;
  obstructionGap?: number;
  /** Extra clear space kept at both ends of the rail, away from edge arrows and bottom controls. */
  trackMargin?: number;
}): PdfScrubberInsets {
  const {
    axis,
    host,
    reader,
    fallback,
    topObstructions = [],
    bottomObstructions = [],
    railWidth = 56,
    obstructionGap = 8,
    trackMargin = 0,
  } = input;
  const width = Math.max(0, host.right - host.left);
  const height = Math.max(0, host.bottom - host.top);
  if (!width || !height) return fallback;

  const inset = (value: number, size: number) => Math.max(0, Math.min(size, Math.ceil(value)));
  const top = inset(reader.top - host.top, height);
  const right = inset(host.right - reader.right, width);
  const bottom = inset(host.bottom - reader.bottom, height);
  const left = inset(reader.left - host.left, width);

  const readerBottom = inset(reader.bottom - host.top, height);
  const railRight = host.right - right;
  const railLeft = railRight - Math.min(width, railWidth);
  let safeTop = top;
  let safeBottom = bottom;

  if (axis === 'vertical') {
    for (const obstruction of topObstructions) {
      const overlapsRail = obstruction.left < railRight && obstruction.right > railLeft;
      const reachesReaderStart = obstruction.bottom >= reader.top - 1 && obstruction.top <= reader.top + 96;
      if (!overlapsRail || !reachesReaderStart) continue;
      safeTop = Math.max(safeTop, obstruction.bottom - host.top + obstructionGap);
    }
  }

  const readerTop = inset(reader.top - host.top, height);
  for (const obstruction of bottomObstructions) {
    const overlapsRail = axis === 'vertical'
      ? obstruction.left < railRight && obstruction.right > railLeft
      : obstruction.left < railRight && obstruction.right > host.left + left;
    const reachesReaderEnd = obstruction.top <= reader.bottom + 1 && obstruction.bottom >= reader.bottom - 96;
    if (!overlapsRail || !reachesReaderEnd) continue;
    safeBottom = Math.max(safeBottom, host.bottom - obstruction.top + obstructionGap);
  }

  const margin = axis === 'vertical' ? Math.max(0, trackMargin) : 0;
  const boundedTop = Math.min(safeTop + margin, readerBottom);
  const boundedBottom = Math.min(safeBottom + margin, Math.max(bottom, height - boundedTop));
  return { top: Math.max(readerTop, boundedTop), right, bottom: boundedBottom, left };
}

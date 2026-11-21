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

export function computePdfPageScrubberInsets(input: {
  axis: 'horizontal' | 'vertical';
  host: PdfScrubberRect;
  reader: PdfScrubberRect;
  fallback: PdfScrubberInsets;
  topObstructions?: PdfScrubberRect[];
  bottomObstructions?: PdfScrubberRect[];
  railWidth?: number;
  obstructionGap?: number;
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

  const boundedTop = Math.min(safeTop, readerBottom);
  const boundedBottom = Math.min(safeBottom, Math.max(bottom, height - boundedTop));
  return { top: Math.max(readerTop, boundedTop), right, bottom: boundedBottom, left };
}

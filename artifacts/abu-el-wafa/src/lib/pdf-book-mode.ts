export type PdfBookPageWindow = {
  pageNumbers: number[];
  initialIndex: number;
};

export type PdfBookSwipeDirection = 'next' | 'prev';

export function resolvePdfBookSwipeDirection({
  deltaX,
  deltaY,
  elapsedMs,
  swipeDistancePx,
  readingDirection,
}: {
  deltaX: number;
  deltaY: number;
  elapsedMs: number;
  swipeDistancePx: number;
  readingDirection: 'ltr' | 'rtl';
}): PdfBookSwipeDirection | null {
  if (
    !Number.isFinite(deltaX)
    || !Number.isFinite(deltaY)
    || !Number.isFinite(elapsedMs)
    || !Number.isFinite(swipeDistancePx)
    || swipeDistancePx < 0
    || Math.abs(deltaX) <= swipeDistancePx
    || Math.abs(deltaY) >= swipeDistancePx * 2
    || elapsedMs >= 250
  ) return null;

  if (deltaX > 0) return readingDirection === 'rtl' ? 'next' : 'prev';
  return readingDirection === 'rtl' ? 'prev' : 'next';
}

export function isPdfBookEdgeGestureAllowed(
  pointerType: string,
  edgeDistancePx: number,
  penEdgeWidthPx: number,
  alreadyActive = false,
) {
  if (alreadyActive) return true;
  if (pointerType === 'touch') return true;
  return pointerType === 'pen'
    && Number.isFinite(edgeDistancePx)
    && Number.isFinite(penEdgeWidthPx)
    && edgeDistancePx >= 0
    && penEdgeWidthPx >= 0
    && edgeDistancePx <= penEdgeWidthPx;
}

/**
 * Keep only the current PDF page and the immediate pages on either side.
 * The current page remains the active leaf at document boundaries.
 */
export function pdfBookPageWindow(currentPage: number, pageCount: number): PdfBookPageWindow {
  const safeCount = Math.max(0, Math.floor(Number.isFinite(pageCount) ? pageCount : 0));
  if (safeCount === 0) return { pageNumbers: [], initialIndex: 0 };

  const current = Math.max(1, Math.min(safeCount, Math.floor(Number.isFinite(currentPage) ? currentPage : 1)));
  const first = Math.max(1, current - 1);
  const last = Math.min(safeCount, current + 1);
  const pageNumbers = Array.from({ length: last - first + 1 }, (_, index) => first + index);

  return {
    pageNumbers,
    initialIndex: current - first,
  };
}

export function pdfBookLocalPageIndex(pageNumbers: readonly number[], pageNumber: number): number {
  const index = pageNumbers.indexOf(pageNumber);
  return index >= 0 ? index : 0;
}


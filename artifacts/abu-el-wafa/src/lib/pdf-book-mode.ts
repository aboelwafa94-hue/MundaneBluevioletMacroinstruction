export type PdfBookPageWindow = {
  pageNumbers: number[];
  initialIndex: number;
};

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


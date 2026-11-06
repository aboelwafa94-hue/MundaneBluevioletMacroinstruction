export interface FullscreenPageFrame {
  pageWidths: number[];
  pageHeights: number[];
  inset: 0;
  gap: 0;
}

/**
 * Fits each page inside the fullscreen viewport without changing its aspect
 * ratio. In spread mode, each pair shares one scale so both pages stay aligned.
 */
export function fullscreenPageFrame(
  viewport: { width: number; height: number },
  pages: Array<{ width: number; height: number }>,
  spread: boolean,
): FullscreenPageFrame {
  const width = Number.isFinite(viewport.width) ? Math.max(1, viewport.width) : 1;
  const height = Number.isFinite(viewport.height) ? Math.max(1, viewport.height) : 1;
  const pageWidths = Array.from({ length: pages.length }, () => 1);
  const pageHeights = Array.from({ length: pages.length }, () => 1);
  const assign = (index: number, scale: number) => {
    const page = pages[index];
    const pageWidth = Number.isFinite(page?.width) ? Math.max(1, page.width) : 1;
    const pageHeight = Number.isFinite(page?.height) ? Math.max(1, page.height) : 1;
    pageWidths[index] = pageWidth * scale;
    pageHeights[index] = pageHeight * scale;
  };

  if (spread) {
    for (let index = 0; index < pages.length; index += 2) {
      const first = pages[index];
      const second = pages[index + 1];
      const firstWidth = Number.isFinite(first?.width) ? Math.max(1, first.width) : 1;
      const firstHeight = Number.isFinite(first?.height) ? Math.max(1, first.height) : 1;
      const rowWidth = firstWidth + (second
        ? Number.isFinite(second.width) ? Math.max(1, second.width) : 1
        : 0);
      const rowHeight = Math.max(firstHeight, second
        ? Number.isFinite(second.height) ? Math.max(1, second.height) : 1
        : 1);
      const scale = Math.min(width / rowWidth, height / rowHeight);
      assign(index, scale);
      if (second) assign(index + 1, scale);
    }
  } else {
    pages.forEach((page, index) => {
      const pageWidth = Number.isFinite(page?.width) ? Math.max(1, page.width) : 1;
      const pageHeight = Number.isFinite(page?.height) ? Math.max(1, page.height) : 1;
      assign(index, Math.min(width / pageWidth, height / pageHeight));
    });
  }

  return {
    pageWidths,
    pageHeights,
    inset: 0,
    gap: 0,
  };
}

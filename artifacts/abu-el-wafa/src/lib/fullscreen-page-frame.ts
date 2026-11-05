export interface FullscreenPageFrame {
  pageWidth: number;
  unpairedPageWidth: number;
  pageHeight: number;
  inset: 0;
  gap: 0;
}

/**
 * Sizes the visible PDF/PPTX page frame to the full reader viewport.
 * Spread mode assigns half the width to each page; the existing canvas and
 * annotation SVG both fill that frame, keeping marks aligned with the page.
 */
export function fullscreenPageFrame(
  viewport: { width: number; height: number },
  spread: boolean,
): FullscreenPageFrame {
  const width = Number.isFinite(viewport.width) ? Math.max(1, viewport.width) : 1;
  const height = Number.isFinite(viewport.height) ? Math.max(1, viewport.height) : 1;
  return {
    pageWidth: spread ? width / 2 : width,
    unpairedPageWidth: width,
    pageHeight: height,
    inset: 0,
    gap: 0,
  };
}

export type FullscreenFitMode = 'fill' | 'width' | 'page';

export interface FullscreenPageFrame {
  pageWidths: number[];
  pageHeights: number[];
  inset: 0;
  gap: 0;
}

function safeDimension(value: number | undefined) {
  return Number.isFinite(value) ? Math.max(1, value!) : 1;
}

function rowBounds(
  pages: Array<{ width: number; height: number }>,
  start: number,
  spread: boolean,
) {
  const end = spread ? Math.min(start + 1, pages.length - 1) : start;
  const width = safeDimension(pages[start]?.width) + (end !== start ? safeDimension(pages[end]?.width) : 0);
  const height = Math.max(safeDimension(pages[start]?.height), end !== start ? safeDimension(pages[end]?.height) : 1);
  return { end, width, height };
}

function fitScale(
  viewport: { width: number; height: number },
  row: { width: number; height: number },
  mode: FullscreenFitMode,
) {
  const widthScale = viewport.width / row.width;
  const heightScale = viewport.height / row.height;
  if (mode === 'fill') return Math.max(widthScale, heightScale);
  if (mode === 'width') return widthScale;
  return Math.min(widthScale, heightScale);
}

/**
 * Chooses Fill Screen when the visible page/ spread has a reasonably similar
 * aspect ratio to the screen. Very tall/narrow pages default to Fit Width so
 * they use the screen width without hiding most of the page vertically.
 */
export function defaultFullscreenFitMode(
  viewport: { width: number; height: number },
  pages: Array<{ width: number; height: number }>,
  spread: boolean,
  currentPageIndex = 0,
): Exclude<FullscreenFitMode, 'page'> {
  if (!pages.length) return 'width';
  const width = safeDimension(viewport.width);
  const height = safeDimension(viewport.height);
  const index = Math.min(pages.length - 1, Math.max(0, Math.floor(currentPageIndex)));
  const start = spread ? Math.floor(index / 2) * 2 : index;
  const row = rowBounds(pages, start, spread);
  const screenAspect = width / height;
  const pageAspect = row.width / row.height;
  const mismatch = Math.max(screenAspect / pageAspect, pageAspect / screenAspect);
  return mismatch <= 1.45 ? 'fill' : 'width';
}

/**
 * Calculates proportional page frames for fullscreen viewing.
 * Fill uses "cover" sizing; overflow is intentionally pannable/clipped by the
 * viewport. Fit Width and Fit Page use their familiar single-axis/contain sizing.
 * A spread pair always shares one scale to preserve alignment.
 */
export function fullscreenPageFrame(
  viewport: { width: number; height: number },
  pages: Array<{ width: number; height: number }>,
  spread: boolean,
  mode: FullscreenFitMode,
  zoom = 1,
): FullscreenPageFrame {
  const safeViewport = { width: safeDimension(viewport.width), height: safeDimension(viewport.height) };
  const safeZoom = Number.isFinite(zoom) ? Math.max(0.25, Math.min(4, zoom)) : 1;
  const pageWidths = Array.from({ length: pages.length }, () => 1);
  const pageHeights = Array.from({ length: pages.length }, () => 1);

  for (let start = 0; start < pages.length; start += spread ? 2 : 1) {
    const row = rowBounds(pages, start, spread);
    const scale = fitScale(safeViewport, row, mode) * safeZoom;
    const end = row.end;
    for (let index = start; index <= end; index++) {
      pageWidths[index] = safeDimension(pages[index]?.width) * scale;
      pageHeights[index] = safeDimension(pages[index]?.height) * scale;
    }
  }

  return { pageWidths, pageHeights, inset: 0, gap: 0 };
}

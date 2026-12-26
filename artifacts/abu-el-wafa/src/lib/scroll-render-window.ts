/** How many pages to keep rendered behind and ahead of the visible range. */
export interface RenderWindowPadding { back: number; fwd: number }

export const BASE_RENDER_PADDING = 1;
export const MAX_RENDER_AHEAD = 5;
export const ANDROID_MOTION_PREVIEW_PADDING: RenderWindowPadding = { back: 1, fwd: 2 };
/** Match the 160px Android preview budget so page changes do less work during a fling. */
export const ANDROID_MOTION_PREVIEW_MAX_WIDTH = 160;
export const ANDROID_MOTION_PREVIEW_MAX_PIXELS = 65_536;
/** Enter fast scroll mode at or above this speed (px/ms). */
export const FAST_SCROLL_SPEED = 0.8;
/** Leave fast scroll mode below this speed to prevent quality flicker. */
export const SLOW_SCROLL_SPEED = 0.55;
/** How far ahead (ms of travel) the window should reach while scrolling fast. */
export const RENDER_LOOKAHEAD_MS = 450;

export function renderWindowPadding(
  speedPxPerMs: number,
  pageExtentPx: number,
  maxAhead = MAX_RENDER_AHEAD,
  lookaheadMs = RENDER_LOOKAHEAD_MS,
): RenderWindowPadding {
  const base = { back: BASE_RENDER_PADDING, fwd: BASE_RENDER_PADDING };
  if (!Number.isFinite(speedPxPerMs) || !Number.isFinite(pageExtentPx) || pageExtentPx <= 0
    || !Number.isFinite(lookaheadMs) || lookaheadMs <= 0) return base;
  const speed = Math.abs(speedPxPerMs);
  if (speed < FAST_SCROLL_SPEED) return base;
  const pages = Math.ceil((speed * lookaheadMs) / pageExtentPx);
  const aheadLimit = Number.isFinite(maxAhead)
    ? Math.max(BASE_RENDER_PADDING, Math.min(MAX_RENDER_AHEAD, Math.floor(maxAhead)))
    : MAX_RENDER_AHEAD;
  const ahead = Math.min(aheadLimit, BASE_RENDER_PADDING + pages);
  return speedPxPerMs > 0 ? { back: BASE_RENDER_PADDING, fwd: ahead } : { back: ahead, fwd: BASE_RENDER_PADDING };
}

/** Smooth the measured scroll speed so one slow frame does not collapse the window. */
export function smoothScrollSpeed(previous: number, deltaPx: number, elapsedMs: number): number {
  if (![previous, deltaPx, elapsedMs].every(Number.isFinite) || elapsedMs <= 0 || elapsedMs > 200) return 0;
  return previous * 0.4 + (deltaPx / elapsedMs) * 0.6;
}

/** Classifies fast scroll samples, including large jumps after a long event gap. */
export function isFastScrollSample(
  smoothedSpeed: number,
  deltaPx: number,
  elapsedMs: number,
  alreadyFast = false,
): boolean {
  if (![smoothedSpeed, deltaPx, elapsedMs].every(Number.isFinite) || elapsedMs <= 0) return false;
  const threshold = alreadyFast ? SLOW_SCROLL_SPEED : FAST_SCROLL_SPEED;
  if (Math.abs(smoothedSpeed) >= threshold) return true;
  return elapsedMs > 200 && Math.abs(deltaPx / elapsedMs) >= threshold;
}

/** No neighbor pages rendered: only the visible range mounts. */
export const NO_RENDER_PADDING: RenderWindowPadding = { back: 0, fwd: 0 };

/** Keep one page behind and two pages ahead ready in the current motion direction. */
export function androidMotionRenderPadding(
  continuousPdfMotion: boolean,
  direction = 1,
  ahead = 2,
): RenderWindowPadding {
  if (!continuousPdfMotion) return NO_RENDER_PADDING;
  const safeAhead = Math.max(2, Math.min(
    MAX_RENDER_AHEAD,
    Math.floor(Number.isFinite(ahead) ? ahead : 2),
  ));
  return direction < 0
    ? { back: safeAhead, fwd: BASE_RENDER_PADDING }
    : { back: BASE_RENDER_PADDING, fwd: safeAhead };
}

/** Bounded raster scale for visible Android pages while finger/fling motion is active. */
export function androidMotionPreviewScale(pageWidth: number, pageHeight: number): number | null {
  if (![pageWidth, pageHeight].every(Number.isFinite) || pageWidth <= 0 || pageHeight <= 0) return null;
  return Math.min(
    1,
    ANDROID_MOTION_PREVIEW_MAX_WIDTH / pageWidth,
    Math.sqrt(ANDROID_MOTION_PREVIEW_MAX_PIXELS / (pageWidth * pageHeight)),
  );
}

/** Avoid duplicate synchronous page-range work; the frame measurement still runs. */
export function shouldSyncVisibleRangeImmediately(
  androidAutoRouting: boolean,
  androidDragHeld: boolean,
  androidFlingHeld: boolean,
): boolean {
  return !androidAutoRouting || (!androidDragHeld && !androidFlingHeld);
}

/** The "pre-render nearby pages" toggle: off trims the window to the visible range. */
export function renderWindowForNeighbors(neighbors: boolean, pad: RenderWindowPadding): RenderWindowPadding {
  return neighbors ? pad : NO_RENDER_PADDING;
}

/** On a continuous PDF, keep only the selected page and its immediate visible neighbors high-priority. */
export function pdfPageRenderPriority(
  pageNumber: number,
  currentPage: number,
  isVisible: boolean,
  continuousPdf: boolean,
): number {
  if (!Number.isFinite(pageNumber) || !Number.isFinite(currentPage)) return 2;
  if (pageNumber === currentPage) return 0;
  if (continuousPdf) return Math.abs(pageNumber - currentPage) === 1 ? 1 : 2;
  if (!isVisible) return 2;
  return 1;
}

/** Keep both fit-mode pages ahead inside the active high-quality render window. */
export function fitModePageRenderPriority(
  pageNumber: number,
  currentPage: number,
  direction: -1 | 1,
  ahead = 2,
): number {
  if (!Number.isFinite(pageNumber) || !Number.isFinite(currentPage)) return 2;
  if (pageNumber === currentPage) return 0;
  const offset = pageNumber - currentPage;
  if (Math.abs(offset) === 1) return 1;
  const distanceAhead = offset * direction;
  const safeAhead = Math.max(1, Math.min(MAX_RENDER_AHEAD, Math.floor(Number.isFinite(ahead) ? ahead : 2)));
  return distanceAhead > 0 && distanceAhead <= safeAhead ? 1 : 2;
}

/** Prioritize the current page, two pages ahead, and one page behind during motion. */
export function pdfPageMotionPreviewPriority(
  pageNumber: number,
  currentPage: number,
  isVisible: boolean,
  direction = 1,
  ahead = 2,
): number {
  if (!Number.isFinite(pageNumber) || !Number.isFinite(currentPage)) return 2;
  if (pageNumber === currentPage) return 0;
  const signedDistance = (pageNumber - currentPage) * (direction < 0 ? -1 : 1);
  const safeAhead = Math.max(2, Math.min(
    MAX_RENDER_AHEAD,
    Math.floor(Number.isFinite(ahead) ? ahead : 2),
  ));
  if (signedDistance > 0 && signedDistance <= safeAhead) return 0.5 * signedDistance / safeAhead;
  if (signedDistance === -1) return 0.75;
  if (isVisible) return 1;
  return 2;
}

/** Order thumbnail tasks ahead of their matching non-active page raster. */
export function previewRenderPriority(pagePriority: number): number {
  if (!Number.isFinite(pagePriority)) return -1;
  if (pagePriority <= 0) return -3;
  if (pagePriority >= 2) return -1;
  return -2;
}

/** Once motion ends, previews must not take the render slot before the active full raster. */
export function settledPreviewRenderPriority(pagePriority: number): number {
  return previewRenderPriority(pagePriority) + 4;
}

/** Outside motion, thumbnails must not take the slot ahead of active-page rasters. */
export function shouldGeneratePdfQuickPreview(pagePriority: number): boolean {
  return Number.isFinite(pagePriority) && pagePriority >= 2;
}

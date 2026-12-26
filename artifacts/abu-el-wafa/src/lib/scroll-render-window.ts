/** How many pages to keep rendered behind and ahead of the visible range. */
export interface RenderWindowPadding { back: number; fwd: number }

export const BASE_RENDER_PADDING = 1;
export const MAX_RENDER_AHEAD = 5;
export const ANDROID_MOTION_PREVIEW_PADDING: RenderWindowPadding = { back: 1, fwd: 1 };
/** Keep motion previews readable while bounding their canvas memory. */
export const ANDROID_MOTION_PREVIEW_MAX_WIDTH = 240;
export const ANDROID_MOTION_PREVIEW_MAX_PIXELS = 131_072;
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

/** Keep the continuous Android preview window stable throughout active motion. */
export function androidMotionRenderPadding(continuousPdfMotion: boolean): RenderWindowPadding {
  return continuousPdfMotion ? ANDROID_MOTION_PREVIEW_PADDING : NO_RENDER_PADDING;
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

/** Keep every visible page ahead of offscreen work; otherwise prioritize the current and forward window. */
export function pdfPageRenderPriority(
  pageNumber: number,
  currentPage: number,
  isVisible: boolean,
  continuousPdf: boolean,
  direction: -1 | 1 = 1,
  ahead = 2,
): number {
  if (!Number.isFinite(pageNumber) || !Number.isFinite(currentPage)) return 2;
  if (pageNumber === currentPage) return 0;
  if (continuousPdf) {
    const offset = pageNumber - currentPage;
    const distanceAhead = offset * direction;
    const safeAhead = Math.max(1, Math.min(MAX_RENDER_AHEAD, Math.floor(Number.isFinite(ahead) ? ahead : 2)));
    if (distanceAhead > 0 && distanceAhead <= safeAhead) return 1;
    if (isVisible) return 1;
    if (distanceAhead === -1) return 2;
    return 3;
  }
  if (!isVisible) return 2;
  return 1;
}

/** Keep visible fit-mode pages renderable, then favor two forward pages and one behind. */
export function fitModePageRenderPriority(
  pageNumber: number,
  currentPage: number,
  direction: -1 | 1,
  ahead = 2,
  isVisible = false,
): number {
  if (!Number.isFinite(pageNumber) || !Number.isFinite(currentPage)) return 2;
  if (pageNumber === currentPage) return 0;
  const offset = pageNumber - currentPage;
  const distanceAhead = offset * direction;
  const safeAhead = Math.max(1, Math.min(MAX_RENDER_AHEAD, Math.floor(Number.isFinite(ahead) ? ahead : 2)));
  if (distanceAhead > 0 && distanceAhead <= safeAhead) return 1;
  if (isVisible) return 1;
  if (distanceAhead === -1) return 2;
  return 3;
}

/** During fast scroll, preview only the active page and pages actually visible. */
export function pdfPageMotionPreviewPriority(
  pageNumber: number,
  currentPage: number,
  isVisible: boolean,
): number {
  if (!Number.isFinite(pageNumber) || !Number.isFinite(currentPage)) return 2;
  if (pageNumber === currentPage) return 0;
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

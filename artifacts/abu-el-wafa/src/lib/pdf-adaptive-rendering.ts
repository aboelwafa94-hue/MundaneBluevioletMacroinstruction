import { MIN_COMPARABLE_FRAME_COUNT } from './frame-timing';

export const MAX_ADAPTIVE_PREFETCH_AHEAD = 2;
export const MAX_FIT_PREFETCH_AHEAD = 3;

export interface PdfRenderPressure {
  frames: number;
  comparable: boolean;
  observedRefreshHz: number | null;
  p95FrameMs: number | null;
  p99FrameMs: number | null;
  longestFrameMs: number | null;
  missedFrames: number;
  renderP95Ms: number | null;
  availableBytes: number | null;
  totalBytes: number | null;
  cacheHeadroomBytes: number | null;
  sampleAgeMs: number | null;
}

export interface PageRenderPadding {
  back: number;
  fwd: number;
}

/** After settling, keep one previous page and pre-render ahead in the scroll direction. */
export function fitModeRenderPadding(
  fitModeEnabled: boolean,
  neighborsEnabled: boolean,
  direction: -1 | 1 = 1,
  ahead = 2,
): PageRenderPadding {
  if (!fitModeEnabled || !neighborsEnabled) return { back: 0, fwd: 0 };
  const safeAhead = Math.max(1, Math.min(MAX_FIT_PREFETCH_AHEAD, Math.floor(Number.isFinite(ahead) ? ahead : 2)));
  return direction < 0 ? { back: safeAhead, fwd: 1 } : { back: 1, fwd: safeAhead };
}

/** Protect the active page, nearby prefetched pages, and recent history. */
export function pdfRasterRetentionPages(
  activePage: number,
  recentlyVisited: number[],
  direction: -1 | 1,
  ahead: number,
  pageCount: number,
): number[] {
  const safeAhead = Math.max(0, Math.min(MAX_FIT_PREFETCH_AHEAD, Math.floor(Number.isFinite(ahead) ? ahead : 0)));
  const candidates = [
    activePage,
    ...recentlyVisited.slice(0, 3),
    ...Array.from({ length: safeAhead }, (_, index) => activePage + direction * (index + 1)),
  ];
  return [...new Set(candidates)]
    .filter((page) => Number.isInteger(page) && page > 0 && page <= pageCount);
}

/** Backwards-compatible alias for existing Fit-mode callers. */
export const fitModeRasterRetentionPages = pdfRasterRetentionPages;

export function adaptivePagePadding(
  enabled: boolean,
  motionActive: boolean,
  direction: -1 | 1,
  ahead: number,
): PageRenderPadding {
  if (!enabled || motionActive) return { back: 0, fwd: 0 };
  const safeAhead = Math.max(1, Math.min(MAX_ADAPTIVE_PREFETCH_AHEAD, Math.floor(Number.isFinite(ahead) ? ahead : 1)));
  return direction < 0 ? { back: safeAhead, fwd: 1 } : { back: 1, fwd: safeAhead };
}

/**
 * Choose an idle-only neighbor limit from a comparable frame sample, actual
 * PDF render duration, and current OS memory. Missing or short samples stay at
 * one page rather than being treated as evidence of spare capacity.
 */
export function adaptivePrefetchTarget(
  pressure: PdfRenderPressure,
  minimumAhead = 1,
  maximumAhead = MAX_ADAPTIVE_PREFETCH_AHEAD,
): number {
  const safeMinimumAhead = Math.max(1, Math.min(2, Math.floor(Number.isFinite(minimumAhead) ? minimumAhead : 1)));
  const safeMaximumAhead = Math.max(safeMinimumAhead, Math.min(MAX_FIT_PREFETCH_AHEAD, Math.floor(Number.isFinite(maximumAhead) ? maximumAhead : MAX_ADAPTIVE_PREFETCH_AHEAD)));
  if (!pressure.comparable || pressure.frames < MIN_COMPARABLE_FRAME_COUNT) return safeMinimumAhead;
  const frameBudget = pressure.observedRefreshHz && pressure.observedRefreshHz > 0
    ? 1000 / pressure.observedRefreshHz
    : 1000 / 60;
  const { p95FrameMs, p99FrameMs, longestFrameMs, renderP95Ms, cacheHeadroomBytes } = pressure;
  const available = pressure.availableBytes;
  const total = pressure.totalBytes;
  const sampleAge = pressure.sampleAgeMs;
  if (![p95FrameMs, p99FrameMs, longestFrameMs, renderP95Ms, available, total, cacheHeadroomBytes, sampleAge].every(
    (value) => Number.isFinite(value) && Number(value) >= 0,
  ) || !total || !available || sampleAge! > 10 * 60 * 1000) return safeMinimumAhead;
  const memoryRatio = available / total;
  const missedRate = pressure.missedFrames / pressure.frames;
  if (available < 1536 * 1024 * 1024 || memoryRatio < 0.14
    || p95FrameMs! > frameBudget * 1.25
    || p99FrameMs! > frameBudget * 3
    || longestFrameMs! > frameBudget * 6
    || missedRate > 0.02
    || renderP95Ms! > 250) return safeMinimumAhead;

  if (cacheHeadroomBytes! < 16 * 1024 * 1024) return Math.min(2, safeMaximumAhead);
  return safeMaximumAhead;
}

/** Move the idle render window one page at a time; never grow it during motion. */
export function nextAdaptivePrefetchAhead(
  current: number,
  pressure: PdfRenderPressure,
  minimumAhead = 1,
  maximumAhead = MAX_ADAPTIVE_PREFETCH_AHEAD,
): number {
  const safeMaximumAhead = Math.max(1, Math.min(MAX_FIT_PREFETCH_AHEAD, Math.floor(Number.isFinite(maximumAhead) ? maximumAhead : MAX_ADAPTIVE_PREFETCH_AHEAD)));
  const safeCurrent = Math.max(0, Math.min(safeMaximumAhead, Math.floor(Number.isFinite(current) ? current : 0)));
  const target = adaptivePrefetchTarget(pressure, minimumAhead, safeMaximumAhead);
  if (safeCurrent < 1) return 1;
  if (safeCurrent > target) return target;
  return safeCurrent < target ? safeCurrent + 1 : safeCurrent;
}

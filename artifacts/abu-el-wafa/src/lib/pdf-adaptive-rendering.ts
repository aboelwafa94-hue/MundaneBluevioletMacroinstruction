import { MIN_COMPARABLE_FRAME_COUNT } from './frame-timing';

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
  sampleAgeMs: number | null;
}

export interface PageRenderPadding {
  back: number;
  fwd: number;
}

export function adaptivePagePadding(
  enabled: boolean,
  motionActive: boolean,
  direction: -1 | 1,
  ahead: number,
): PageRenderPadding {
  if (!enabled || motionActive) return { back: 0, fwd: 0 };
  const safeAhead = Math.max(1, Math.min(4, Math.floor(Number.isFinite(ahead) ? ahead : 1)));
  return direction < 0 ? { back: safeAhead, fwd: 0 } : { back: 0, fwd: safeAhead };
}

/**
 * Choose an idle-only neighbor limit from a comparable frame sample, actual
 * PDF render duration, and current OS memory. Missing or short samples stay at
 * one page rather than being treated as evidence of spare capacity.
 */
export function adaptivePrefetchTarget(pressure: PdfRenderPressure): number {
  if (!pressure.comparable || pressure.frames < MIN_COMPARABLE_FRAME_COUNT) return 1;
  const frameBudget = pressure.observedRefreshHz && pressure.observedRefreshHz > 0
    ? 1000 / pressure.observedRefreshHz
    : 1000 / 60;
  const { p95FrameMs, p99FrameMs, longestFrameMs, renderP95Ms } = pressure;
  const available = pressure.availableBytes;
  const total = pressure.totalBytes;
  const sampleAge = pressure.sampleAgeMs;
  if (![p95FrameMs, p99FrameMs, longestFrameMs, renderP95Ms, available, total, sampleAge].every(
    (value) => Number.isFinite(value) && Number(value) >= 0,
  ) || !total || !available || sampleAge! > 10 * 60 * 1000) return 1;
  const memoryRatio = available / total;
  const missedRate = pressure.missedFrames / pressure.frames;
  if (available < 1536 * 1024 * 1024 || memoryRatio < 0.14
    || p95FrameMs! > frameBudget * 1.25
    || p99FrameMs! > frameBudget * 3
    || longestFrameMs! > frameBudget * 6
    || missedRate > 0.02
    || renderP95Ms! > 250) return 1;

  let target = 2;
  if (pressure.frames >= 1800
    && available >= 3 * 1024 * 1024 * 1024
    && memoryRatio >= 0.25
    && p95FrameMs! <= frameBudget * 1.05
    && p99FrameMs! <= frameBudget * 1.75
    && longestFrameMs! <= frameBudget * 4
    && missedRate <= 0.005
    && renderP95Ms! <= 120) target = 3;
  if (pressure.frames >= 3600
    && available >= 5 * 1024 * 1024 * 1024
    && memoryRatio >= 0.35
    && p95FrameMs! <= frameBudget
    && p99FrameMs! <= frameBudget * 1.35
    && longestFrameMs! <= frameBudget * 3
    && missedRate <= 0.001
    && renderP95Ms! <= 80) target = 4;
  return target;
}

/** Move the idle render window one page at a time; never grow it during motion. */
export function nextAdaptivePrefetchAhead(current: number, pressure: PdfRenderPressure): number {
  const safeCurrent = Math.max(0, Math.min(4, Math.floor(Number.isFinite(current) ? current : 0)));
  const target = adaptivePrefetchTarget(pressure);
  if (safeCurrent < 1) return 1;
  if (safeCurrent > target) return target;
  return safeCurrent < target ? safeCurrent + 1 : safeCurrent;
}

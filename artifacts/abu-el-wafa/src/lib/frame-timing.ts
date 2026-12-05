/**
 * Frame timing for the reader, kept local.
 *
 * It only samples while the surface is scrolling: a rAF loop starts with the
 * first scroll event and stops shortly after the last one, so nothing runs while
 * the user is reading or writing. The summary is stored on this device and shown
 * in Settings > performance; nothing leaves the device.
 */
export const FRAME_TIMING_KEY = 'aew:frame-timing';

/** Reference thresholds for 60Hz; session metrics also adapt to observed cadence. */
export const FRAME_SLOW_MS = 20;
/** Reference threshold for a visible hitch at 60Hz. */
export const FRAME_JANK_MS = 33.4;
/** Sampling stops this long after the last scroll event. */
export const FRAME_TIMING_IDLE_MS = 260;
/** Do not count stationary frames after scrolling has paused. */
export const FRAME_TIMING_ACTIVE_WINDOW_MS = 50;

export interface FrameTimingSummary {
  /** When the sample was taken. */
  at: number;
  frames: number;
  /** Average requestAnimationFrame callbacks delivered per second while scrolling. */
  fps: number;
  p50: number;
  p95: number;
  max: number;
  /** Frame intervals substantially slower than the observed cadence. */
  slow: number;
  /** Hitching intervals substantially slower than the observed cadence. */
  jank: number;
  /** Estimated display refresh opportunities missed between callbacks. */
  missed: number;
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

/** Frame deltas from rAF timestamps, ignoring gaps that are not a frame at all. */
export function frameDeltas(timestamps: number[]): number[] {
  const deltas: number[] = [];
  for (let index = 1; index < timestamps.length; index += 1) {
    const delta = timestamps[index] - timestamps[index - 1];
    if (Number.isFinite(delta) && delta > 0 && delta < 1000) deltas.push(delta);
  }
  return deltas;
}

/** Percentile of an unsorted delta list, rounded to a tenth of a millisecond. */
export function framePercentile(deltas: number[], percentile: number): number {
  if (!deltas.length) return 0;
  const sorted = [...deltas].sort((a, b) => a - b);
  const clamped = Math.max(0, Math.min(1, Number.isFinite(percentile) ? percentile : 0));
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(clamped * sorted.length) - 1));
  return round(sorted[index]);
}

/** Summarise one scroll session. Returns null when there is not enough to report. */
export function summarizeFrameTimestamps(timestamps: number[], at = Date.now()): FrameTimingSummary | null {
  const deltas = frameDeltas(timestamps);
  if (deltas.length < 3) return null;
  const p50 = framePercentile(deltas, 0.5);
  const averageFrameMs = deltas.reduce((sum, delta) => sum + delta, 0) / deltas.length;
  const slowThreshold = p50 * 1.25;
  const jankThreshold = p50 * 1.5;
  return {
    at,
    frames: deltas.length,
    fps: Math.round(1000 / averageFrameMs),
    p50,
    p95: framePercentile(deltas, 0.95),
    max: round(Math.max(...deltas)),
    slow: deltas.filter((delta) => delta > slowThreshold).length,
    jank: deltas.filter((delta) => delta > jankThreshold).length,
    missed: deltas.reduce((count, delta) => count + Math.max(0, Math.round(delta / p50) - 1), 0),
  };
}

function finiteNumber(value: unknown): number | null {
  const number = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

export function normalizeFrameTimingSummary(value: unknown): FrameTimingSummary | null {
  if (!value || typeof value !== 'object') return null;
  const candidate = value as Partial<FrameTimingSummary>;
  const fields = ['at', 'frames', 'p50', 'p95', 'max', 'slow', 'jank'] as const;
  const numbers: Record<string, number> = {};
  for (const field of fields) {
    const number = finiteNumber(candidate[field]);
    if (number === null) return null;
    numbers[field] = number;
  }
  if (numbers.frames < 3) return null;
  const fps = finiteNumber(candidate.fps) ?? (numbers.p50 > 0 ? Math.round(1000 / numbers.p50) : 0);
  const missed = finiteNumber(candidate.missed) ?? numbers.jank;
  return {
    at: numbers.at,
    frames: Math.round(numbers.frames),
    fps: round(fps),
    p50: round(numbers.p50),
    p95: round(numbers.p95),
    max: round(numbers.max),
    slow: Math.round(numbers.slow),
    jank: Math.round(numbers.jank),
    missed: Math.round(missed),
  };
}

export function readFrameTiming(): FrameTimingSummary | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(FRAME_TIMING_KEY);
    if (!raw) return null;
    return normalizeFrameTimingSummary(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function writeFrameTiming(summary: FrameTimingSummary): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FRAME_TIMING_KEY, JSON.stringify(summary));
  } catch {
    // A full or blocked storage must never break scrolling.
  }
}

export function clearFrameTiming(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(FRAME_TIMING_KEY);
  } catch {
    // Nothing to do: the card simply keeps showing the previous sample.
  }
}

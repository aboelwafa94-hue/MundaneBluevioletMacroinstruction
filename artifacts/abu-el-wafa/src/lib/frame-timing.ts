/**
 * Frame timing for the reader, kept local and off by default.
 *
 * It only samples while the surface is scrolling: a rAF loop starts with the
 * first scroll event and stops shortly after the last one, so nothing runs while
 * the user is reading or writing. The summary is stored on this device and shown
 * in Settings > performance; nothing leaves the device.
 */
export const FRAME_TIMING_KEY = 'aew:frame-timing';

/** A frame slower than this misses the 60Hz budget. */
export const FRAME_SLOW_MS = 20;
/** A frame slower than this is a dropped frame, i.e. a visible hitch. */
export const FRAME_JANK_MS = 33.4;
/** Sampling stops this long after the last scroll event. */
export const FRAME_TIMING_IDLE_MS = 260;

export interface FrameTimingSummary {
  /** When the sample was taken. */
  at: number;
  frames: number;
  p50: number;
  p95: number;
  max: number;
  /** Frames slower than FRAME_SLOW_MS. */
  slow: number;
  /** Frames slower than FRAME_JANK_MS. */
  jank: number;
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
  return {
    at,
    frames: deltas.length,
    p50: framePercentile(deltas, 0.5),
    p95: framePercentile(deltas, 0.95),
    max: round(Math.max(...deltas)),
    slow: deltas.filter((delta) => delta > FRAME_SLOW_MS).length,
    jank: deltas.filter((delta) => delta > FRAME_JANK_MS).length,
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
  return {
    at: numbers.at,
    frames: Math.round(numbers.frames),
    p50: round(numbers.p50),
    p95: round(numbers.p95),
    max: round(numbers.max),
    slow: Math.round(numbers.slow),
    jank: Math.round(numbers.jank),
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

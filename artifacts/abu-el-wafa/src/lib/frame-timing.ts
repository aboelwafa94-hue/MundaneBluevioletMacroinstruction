/**
 * Frame timing for the reader, kept local.
 *
 * It only samples around scroll/input activity: desktop captures one short burst,
 * while Android aggregates active intervals for a fixed 30-second window. The rAF
 * loop stops between gestures. Results remain on-device and are shown in Settings.
 */
export const FRAME_TIMING_KEY = 'aew:frame-timing';
export const FRAME_TIMING_BY_QUALITY_KEY = 'aew:frame-timing-by-quality';
export const FRAME_TIMING_UPDATED_EVENT = 'aew:frame-timing-updated';
export type FrameTimingQuality = 'economy' | 'balanced';

export type FrameTimingByQuality = Partial<Record<FrameTimingQuality, FrameTimingSummary>>;

/** Relative to the best stable requestAnimationFrame cadence in this scroll sample. */
export const FRAME_SLOW_MULTIPLIER = 1.25;
export const FRAME_JANK_MULTIPLIER = 1.5;
const FRAME_JANK_BASELINE_WINDOW = 60;
const FRAME_JANK_MIN_BASELINE_SAMPLES = 30;
/** Sampling stops this long after the last scroll event. */
export const FRAME_TIMING_IDLE_MS = 260;
/** Do not count stationary frames after scrolling has paused. */
export const FRAME_TIMING_ACTIVE_WINDOW_MS = 50;
/** Android and mobile-browser samples span a fixed window instead of one short swipe. */
export const ANDROID_FRAME_SAMPLE_WINDOW_MS = 30_000;
/** A short burst is useful as a hint, but not as a device comparison. */
export const MIN_COMPARABLE_FRAME_COUNT = 600;
/** Long active stalls are retained; idle pauses are split out by the recorder. */
export const MAX_CAPTURED_FRAME_INTERVAL_MS = 10_000;

export interface FrameTimingSummary {
  /** When the sample was taken. */
  at: number;
  appRuntime: string | null;
  os: string | null;
  engine: string | null;
  engineVersion: string | null;
  pdfRenderSampleCount: number;
  pdfRenderP50Ms: number | null;
  pdfRenderP95Ms: number | null;
  pdfPreviewSampleCount: number;
  pdfPreviewP95Ms: number | null;
  /** Wall-clock length of the capture window; null for legacy/short desktop samples. */
  sampleDurationMs: number | null;
  /** True only for a long enough capture with enough active frames. */
  comparisonEligible: boolean;
  frames: number;
  /** Average requestAnimationFrame callbacks delivered per second while scrolling. */
  fps: number;
  /** Mean interval between delivered requestAnimationFrame callbacks. */
  averageFrameMs: number | null;
  p50: number;
  p95: number;
  p99: number | null;
  max: number;
  /** Best stable callback cadence observed during the sample, not a panel specification. */
  observedRafHz: number | null;
  /** Frame intervals substantially slower than the observed cadence. */
  slow: number;
  /** Hitching intervals substantially slower than the observed cadence. */
  jank: number;
  /** Estimated display refresh opportunities missed between callbacks. */
  missed: number;
  /** Input event to the next rAF callback. This is a proxy, not photon/display latency. */
  touchToRafP50Ms: number | null;
  touchToRafP95Ms: number | null;
  touchToRafP99Ms: number | null;
  touchSamples: number;
  touchPointerEvents: number;
  touchDomEvents: number;
  penEvents: number;
  penToRafP50Ms: number | null;
  penToRafP95Ms: number | null;
  penToRafP99Ms: number | null;
  touchActiveFrames: number;
  touchActiveStalls: number;
  penActiveFrames: number;
  penActiveStalls: number;
  slowScrollFrames: number;
  slowScrollStalls: number;
  fastScrollFrames: number;
  fastScrollStalls: number;
  longTaskObserverAvailable: boolean | null;
  longTaskCount: number;
  /** Byte estimates captured when the scroll sample ends. */
  pdfCacheBytes: number | null;
  pdfCacheBudgetBytes: number | null;
  liveCanvasBytes: number | null;
  jsHeapUsedBytes: number | null;
  androidAvailableBytes: number | null;
  androidTotalBytes: number | null;
  androidMemorySampleAgeMs: number | null;
}

export interface FrameTimingExtras {
  sampleDurationMs?: number;
  appRuntime?: string;
  os?: string;
  engine?: string;
  engineVersion?: string | null;
  pdfRenderSampleCount?: number;
  pdfRenderP50Ms?: number | null;
  pdfRenderP95Ms?: number | null;
  pdfPreviewSampleCount?: number;
  pdfPreviewP95Ms?: number | null;
  touchToRafMs?: number[];
  touchPointerEvents?: number;
  touchDomEvents?: number;
  penEvents?: number;
  penToRafMs?: number[];
  touchActiveFrames?: number;
  touchActiveStalls?: number;
  penActiveFrames?: number;
  penActiveStalls?: number;
  slowScrollFrames?: number;
  slowScrollStalls?: number;
  fastScrollFrames?: number;
  fastScrollStalls?: number;
  longTaskObserverAvailable?: boolean;
  longTaskCount?: number;
  pdfCacheBytes?: number;
  pdfCacheBudgetBytes?: number;
  liveCanvasBytes?: number;
  jsHeapUsedBytes?: number;
  androidAvailableBytes?: number;
  androidTotalBytes?: number;
  androidMemorySampleAgeMs?: number;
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

/** A rolling threshold for correlating visible stalls with page work during scroll. */
export function frameJankThresholdMs(intervals: number[]): number | null {
  const recent: number[] = [];
  for (let index = Math.max(0, intervals.length - FRAME_JANK_BASELINE_WINDOW); index < intervals.length; index += 1) {
    const delta = intervals[index];
    if (Number.isFinite(delta) && delta > 0 && delta <= MAX_CAPTURED_FRAME_INTERVAL_MS) recent.push(delta);
  }
  if (recent.length < FRAME_JANK_MIN_BASELINE_SAMPLES) return null;
  const cadence = framePercentile(recent, 0.2);
  return cadence > 0 ? round(cadence * FRAME_JANK_MULTIPLIER) : null;
}

/** Summarise one scroll session. Returns null when there is not enough to report. */
export function summarizeFrameTimestamps(
  timestamps: number[],
  at = Date.now(),
  extras: FrameTimingExtras = {},
): FrameTimingSummary | null {
  return summarizeFrameIntervals(frameDeltas(timestamps), at, extras);
}

/** Summarize measured frame intervals, retaining long active stalls up to a safety cap. */
export function summarizeFrameIntervals(
  intervals: number[],
  at = Date.now(),
  extras: FrameTimingExtras = {},
): FrameTimingSummary | null {
  const deltas = intervals.filter((delta) => Number.isFinite(delta)
    && delta > 0 && delta <= MAX_CAPTURED_FRAME_INTERVAL_MS);
  if (deltas.length < 3) return null;
  const p50 = framePercentile(deltas, 0.5);
  const averageFrameMs = deltas.reduce((sum, delta) => sum + delta, 0) / deltas.length;
  const cadenceFrameMs = framePercentile(deltas, 0.2);
  const slowThreshold = cadenceFrameMs * FRAME_SLOW_MULTIPLIER;
  const jankThreshold = cadenceFrameMs * FRAME_JANK_MULTIPLIER;
  const touchSamples = (extras.touchToRafMs ?? []).filter((sample) => Number.isFinite(sample) && sample >= 0);
  const penSamples = (extras.penToRafMs ?? []).filter((sample) => Number.isFinite(sample) && sample >= 0);
  const sampleDurationMs = Number.isFinite(extras.sampleDurationMs)
    ? Math.max(0, Math.round(Number(extras.sampleDurationMs))) : null;
  const comparisonEligible = sampleDurationMs != null
    && sampleDurationMs >= ANDROID_FRAME_SAMPLE_WINDOW_MS - 1000
    && deltas.length >= MIN_COMPARABLE_FRAME_COUNT;
  const optionalBytes = (value: number | undefined) => Number.isFinite(value) && Number(value) >= 0
    ? Math.round(Number(value)) : null;
  const count = (value: number | undefined) => Number.isFinite(value)
    ? Math.max(0, Math.min(1_000_000, Math.floor(Number(value))))
    : 0;
  return {
    at,
    appRuntime: extras.appRuntime ?? null,
    os: extras.os ?? null,
    engine: extras.engine ?? null,
    engineVersion: extras.engineVersion ?? null,
    pdfRenderSampleCount: Number.isFinite(extras.pdfRenderSampleCount)
      ? Math.max(0, Math.floor(Number(extras.pdfRenderSampleCount))) : 0,
    pdfRenderP50Ms: Number.isFinite(extras.pdfRenderP50Ms) ? round(Number(extras.pdfRenderP50Ms)) : null,
    pdfRenderP95Ms: Number.isFinite(extras.pdfRenderP95Ms) ? round(Number(extras.pdfRenderP95Ms)) : null,
    pdfPreviewSampleCount: Number.isFinite(extras.pdfPreviewSampleCount)
      ? Math.max(0, Math.floor(Number(extras.pdfPreviewSampleCount))) : 0,
    pdfPreviewP95Ms: Number.isFinite(extras.pdfPreviewP95Ms) ? round(Number(extras.pdfPreviewP95Ms)) : null,
    sampleDurationMs,
    comparisonEligible,
    frames: deltas.length,
    fps: Math.round(1000 / averageFrameMs),
    averageFrameMs: round(averageFrameMs),
    p50,
    p95: framePercentile(deltas, 0.95),
    p99: framePercentile(deltas, 0.99),
    max: round(Math.max(...deltas)),
    observedRafHz: cadenceFrameMs > 0 ? round(1000 / cadenceFrameMs) : null,
    slow: deltas.filter((delta) => delta > slowThreshold).length,
    jank: deltas.filter((delta) => delta > jankThreshold).length,
    missed: deltas.reduce((count, delta) => count + Math.max(0, Math.round(delta / cadenceFrameMs) - 1), 0),
    touchToRafP50Ms: touchSamples.length ? framePercentile(touchSamples, 0.5) : null,
    touchToRafP95Ms: touchSamples.length ? framePercentile(touchSamples, 0.95) : null,
    touchToRafP99Ms: touchSamples.length ? framePercentile(touchSamples, 0.99) : null,
    touchSamples: touchSamples.length,
    touchPointerEvents: count(extras.touchPointerEvents),
    touchDomEvents: count(extras.touchDomEvents),
    penEvents: count(extras.penEvents),
    penToRafP50Ms: penSamples.length ? framePercentile(penSamples, 0.5) : null,
    penToRafP95Ms: penSamples.length ? framePercentile(penSamples, 0.95) : null,
    penToRafP99Ms: penSamples.length ? framePercentile(penSamples, 0.99) : null,
    touchActiveFrames: count(extras.touchActiveFrames),
    touchActiveStalls: count(extras.touchActiveStalls),
    penActiveFrames: count(extras.penActiveFrames),
    penActiveStalls: count(extras.penActiveStalls),
    slowScrollFrames: count(extras.slowScrollFrames),
    slowScrollStalls: count(extras.slowScrollStalls),
    fastScrollFrames: count(extras.fastScrollFrames),
    fastScrollStalls: count(extras.fastScrollStalls),
    longTaskObserverAvailable: extras.longTaskObserverAvailable === true,
    longTaskCount: count(extras.longTaskCount),
    pdfCacheBytes: optionalBytes(extras.pdfCacheBytes),
    pdfCacheBudgetBytes: optionalBytes(extras.pdfCacheBudgetBytes),
    liveCanvasBytes: optionalBytes(extras.liveCanvasBytes),
    jsHeapUsedBytes: optionalBytes(extras.jsHeapUsedBytes),
    androidAvailableBytes: optionalBytes(extras.androidAvailableBytes),
    androidTotalBytes: optionalBytes(extras.androidTotalBytes),
    androidMemorySampleAgeMs: optionalBytes(extras.androidMemorySampleAgeMs),
  };
}

function finiteNumber(value: unknown): number | null {
  if (value == null) return null;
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
  const optional = (value: unknown) => finiteNumber(value);
  const optionalString = (value: unknown) => typeof value === 'string' && value.trim() ? value.trim() : null;
  return {
    at: numbers.at,
    appRuntime: optionalString(candidate.appRuntime),
    os: optionalString(candidate.os),
    engine: optionalString(candidate.engine),
    engineVersion: optionalString(candidate.engineVersion),
    pdfRenderSampleCount: Math.round(finiteNumber(candidate.pdfRenderSampleCount) ?? 0),
    pdfRenderP50Ms: optional(candidate.pdfRenderP50Ms),
    pdfRenderP95Ms: optional(candidate.pdfRenderP95Ms),
    pdfPreviewSampleCount: Math.round(finiteNumber(candidate.pdfPreviewSampleCount) ?? 0),
    pdfPreviewP95Ms: optional(candidate.pdfPreviewP95Ms),
    sampleDurationMs: optional(candidate.sampleDurationMs),
    comparisonEligible: candidate.comparisonEligible === true,
    frames: Math.round(numbers.frames),
    fps: round(fps),
    averageFrameMs: optional(candidate.averageFrameMs),
    p50: round(numbers.p50),
    p95: round(numbers.p95),
    p99: optional(candidate.p99),
    max: round(numbers.max),
    observedRafHz: optional(candidate.observedRafHz),
    slow: Math.round(numbers.slow),
    jank: Math.round(numbers.jank),
    missed: Math.round(missed),
    touchToRafP50Ms: optional(candidate.touchToRafP50Ms),
    touchToRafP95Ms: optional(candidate.touchToRafP95Ms),
    touchToRafP99Ms: optional(candidate.touchToRafP99Ms),
    touchSamples: Math.round(finiteNumber(candidate.touchSamples) ?? 0),
    touchPointerEvents: Math.round(finiteNumber(candidate.touchPointerEvents) ?? 0),
    touchDomEvents: Math.round(finiteNumber(candidate.touchDomEvents) ?? 0),
    penEvents: Math.round(finiteNumber(candidate.penEvents) ?? 0),
    penToRafP50Ms: optional(candidate.penToRafP50Ms),
    penToRafP95Ms: optional(candidate.penToRafP95Ms),
    penToRafP99Ms: optional(candidate.penToRafP99Ms),
    touchActiveFrames: Math.round(finiteNumber(candidate.touchActiveFrames) ?? 0),
    touchActiveStalls: Math.round(finiteNumber(candidate.touchActiveStalls) ?? 0),
    penActiveFrames: Math.round(finiteNumber(candidate.penActiveFrames) ?? 0),
    penActiveStalls: Math.round(finiteNumber(candidate.penActiveStalls) ?? 0),
    slowScrollFrames: Math.round(finiteNumber(candidate.slowScrollFrames) ?? 0),
    slowScrollStalls: Math.round(finiteNumber(candidate.slowScrollStalls) ?? 0),
    fastScrollFrames: Math.round(finiteNumber(candidate.fastScrollFrames) ?? 0),
    fastScrollStalls: Math.round(finiteNumber(candidate.fastScrollStalls) ?? 0),
    longTaskObserverAvailable: typeof candidate.longTaskObserverAvailable === 'boolean'
      ? candidate.longTaskObserverAvailable : null,
    longTaskCount: Math.round(finiteNumber(candidate.longTaskCount) ?? 0),
    pdfCacheBytes: optional(candidate.pdfCacheBytes),
    pdfCacheBudgetBytes: optional(candidate.pdfCacheBudgetBytes),
    liveCanvasBytes: optional(candidate.liveCanvasBytes),
    jsHeapUsedBytes: optional(candidate.jsHeapUsedBytes),
    androidAvailableBytes: optional(candidate.androidAvailableBytes),
    androidTotalBytes: optional(candidate.androidTotalBytes),
    androidMemorySampleAgeMs: optional(candidate.androidMemorySampleAgeMs),
  };
}

export function readFrameTiming(quality?: FrameTimingQuality): FrameTimingSummary | null {
  if (typeof window === 'undefined') return null;
  try {
    if (quality) return readFrameTimingByQuality()[quality] ?? null;
    const raw = window.localStorage.getItem(FRAME_TIMING_KEY);
    if (!raw) return null;
    return normalizeFrameTimingSummary(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function normalizeFrameTimingByQuality(value: unknown): FrameTimingByQuality {
  if (!value || typeof value !== 'object') return {};
  const candidate = value as Partial<Record<FrameTimingQuality, unknown>>;
  const result: FrameTimingByQuality = {};
  for (const quality of ['economy', 'balanced'] as const) {
    const summary = normalizeFrameTimingSummary(candidate[quality]);
    if (summary) result[quality] = summary;
  }
  return result;
}

export function readFrameTimingByQuality(): FrameTimingByQuality {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(FRAME_TIMING_BY_QUALITY_KEY);
    return raw ? normalizeFrameTimingByQuality(JSON.parse(raw)) : {};
  } catch {
    return {};
  }
}

export function readFrameTimingForQuality(
  quality: FrameTimingQuality,
): { summary: FrameTimingSummary | null; quality: FrameTimingQuality | null } {
  const byQuality = readFrameTimingByQuality();
  if (byQuality[quality]) return { summary: byQuality[quality]!, quality };
  // Preserve older installations' single saved sample without claiming its mode.
  if (!byQuality.economy && !byQuality.balanced) {
    return { summary: readFrameTiming(), quality: null };
  }
  return { summary: null, quality: null };
}

export function writeFrameTiming(summary: FrameTimingSummary, quality: FrameTimingQuality): void {
  if (typeof window === 'undefined') return;
  try {
    const byQuality = readFrameTimingByQuality();
    byQuality[quality] = summary;
    window.localStorage.setItem(FRAME_TIMING_BY_QUALITY_KEY, JSON.stringify(byQuality));
    // Keep the previous single-result key for existing readers and adaptive pressure logic.
    window.localStorage.setItem(FRAME_TIMING_KEY, JSON.stringify(summary));
    window.dispatchEvent(new Event(FRAME_TIMING_UPDATED_EVENT));
  } catch {
    // A full or blocked storage must never break scrolling.
  }
}

export function clearFrameTiming(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(FRAME_TIMING_KEY);
    window.localStorage.removeItem(FRAME_TIMING_BY_QUALITY_KEY);
  } catch {
    // Nothing to do: the card simply keeps showing the previous sample.
  }
}

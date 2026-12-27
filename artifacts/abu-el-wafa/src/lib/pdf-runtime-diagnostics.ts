import { MAX_CAPTURED_FRAME_INTERVAL_MS, type FrameTimingByQuality } from './frame-timing';
import type { PdfDiagnostics } from './pdf-performance';
import type { PerformanceSettings } from './performance-settings';
import { isAppScrollRenderHeld, subscribeAppRenderHolds } from './app-render-holds';

export const PDF_RUNTIME_DIAGNOSTICS_KEY = 'aew:pdf-runtime-diagnostics';
export const ANDROID_PDF_PAGE_RENDER_DIAGNOSTICS_KEY = 'aew:android-pdf-page-render-diagnostics';
export const ANDROID_PDF_CANVAS_BOUNDS_DIAGNOSTICS_KEY = 'aew:android-pdf-canvas-bounds-diagnostics';
export const ANDROID_PDF_MOTION_FRAME_TRACES_KEY = 'aew:android-pdf-motion-frame-traces';
const CHANGE_EVENT = 'aew:pdf-runtime-diagnostics-changed';
const FRAME_TRACE_CAPTURE_EVENT = 'aew:android-pdf-motion-frame-trace-capture-changed';
const MAX_EVENTS = 12;
const MAX_ANDROID_PAGE_RENDER_EVENTS = 120;
const MAX_ANDROID_PDF_CANVAS_BOUNDS_SAMPLES = 60;
const ANDROID_PAGE_RENDER_FLUSH_DELAY_MS = 180;
const ANDROID_PAGE_RENDER_IDLE_FLUSH_DELAY_MS = 140;
const MAX_ANDROID_PDF_MOTION_FRAME_TRACES = 2;
const MAX_ANDROID_PDF_MOTION_FRAME_SAMPLES = 3_000;
const ANDROID_PDF_MOTION_FRAME_IDLE_MS = 140;

export type AndroidPdfMotionFrameWorkKind =
  | 'touch-pan'
  | 'fling-measure'
  | 'scroll-measure'
  | 'range-sync'
  | 'page-slot-commit'
  | 'draw-image'
  | 'long-task'
  | 'pdfjs-continuation';

export interface AndroidPdfMotionFrameWorkMetric {
  count: number;
  totalMs: number;
  maxMs: number;
}

export interface AndroidPdfMotionFrameQueueSnapshot {
  activeSlots: number;
  activeFull: number;
  activePreview: number;
  activeTiles: number;
  queuedFull: number;
  queuedPreview: number;
  queuedTiles: number;
}

export interface AndroidPdfMotionFrameSample {
  elapsedMs: number;
  dtMs: number;
  scrollTop: number;
  deltaScrollTop: number;
  scrollLeft: number;
  deltaScrollLeft: number;
  motionSource: 'finger-drag' | 'js-fling' | 'other-scroll';
  touchActive: boolean;
  dragHeld: boolean;
  flingHeld: boolean;
  fastScroll: boolean;
  scrollHeld: boolean;
  previewOnlyExperiment: boolean;
  queue: AndroidPdfMotionFrameQueueSnapshot;
  work: Partial<Record<AndroidPdfMotionFrameWorkKind, AndroidPdfMotionFrameWorkMetric>>;
}

export interface AndroidPdfMotionFrameTrace {
  startedAt: string;
  durationMs: number;
  sampleCount: number;
  truncated: boolean;
  samples: AndroidPdfMotionFrameSample[];
}

interface ActiveAndroidPdfMotionFrameTrace {
  startedAt: string;
  startedAtMonotonicMs: number;
  lastSampleAtMonotonicMs: number;
  samples: AndroidPdfMotionFrameSample[];
  truncated: boolean;
}

let androidPdfMotionFrameTraceArmed = false;
let activeAndroidPdfMotionFrameTrace: ActiveAndroidPdfMotionFrameTrace | null = null;
let androidPdfFrameTraceFlushTimer: ReturnType<typeof setTimeout> | null = null;
let androidPdfFrameWorkSinceSample: Partial<Record<AndroidPdfMotionFrameWorkKind, AndroidPdfMotionFrameWorkMetric>> = {};

const ANDROID_PDF_FRAME_WORK_KINDS: AndroidPdfMotionFrameWorkKind[] = [
  'touch-pan', 'fling-measure', 'scroll-measure', 'range-sync', 'page-slot-commit', 'draw-image', 'long-task', 'pdfjs-continuation',
];

function dispatchAndroidPdfFrameTraceChange() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(FRAME_TRACE_CAPTURE_EVENT));
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function finiteNonNegative(value: unknown, maximum = 1_000_000) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(maximum, Math.max(0, value))
    : 0;
}

function finiteSigned(value: unknown, maximumMagnitude = 1_000_000) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(-maximumMagnitude, Math.min(maximumMagnitude, value))
    : 0;
}

function normalizedAndroidPdfMotionFrameSample(value: unknown): AndroidPdfMotionFrameSample | null {
  if (!value || typeof value !== 'object') return null;
  const sample = value as Partial<AndroidPdfMotionFrameSample>;
  if (sample.motionSource !== 'finger-drag' && sample.motionSource !== 'js-fling' && sample.motionSource !== 'other-scroll') return null;
  const bool = (item: unknown) => item === true;
  const queueValue = sample.queue && typeof sample.queue === 'object' ? sample.queue : {} as AndroidPdfMotionFrameQueueSnapshot;
  const queue: AndroidPdfMotionFrameQueueSnapshot = {
    activeSlots: finiteNonNegative(queueValue.activeSlots, 100),
    activeFull: finiteNonNegative(queueValue.activeFull, 100),
    activePreview: finiteNonNegative(queueValue.activePreview, 100),
    activeTiles: finiteNonNegative(queueValue.activeTiles, 100),
    queuedFull: finiteNonNegative(queueValue.queuedFull, 10_000),
    queuedPreview: finiteNonNegative(queueValue.queuedPreview, 10_000),
    queuedTiles: finiteNonNegative(queueValue.queuedTiles, 10_000),
  };
  const work: AndroidPdfMotionFrameSample['work'] = {};
  if (sample.work && typeof sample.work === 'object') {
    for (const kind of ANDROID_PDF_FRAME_WORK_KINDS) {
      const metric = sample.work[kind];
      if (!metric || typeof metric !== 'object') continue;
      work[kind] = {
        count: finiteNonNegative(metric.count, 100_000),
        totalMs: finiteNonNegative(metric.totalMs, 1_000_000),
        maxMs: finiteNonNegative(metric.maxMs, 1_000_000),
      };
    }
  }
  return {
    elapsedMs: finiteNonNegative(sample.elapsedMs),
    dtMs: finiteNonNegative(sample.dtMs),
    scrollTop: finiteSigned(sample.scrollTop),
    deltaScrollTop: typeof sample.deltaScrollTop === 'number' && Number.isFinite(sample.deltaScrollTop)
      ? Math.max(-1_000_000, Math.min(1_000_000, sample.deltaScrollTop))
      : 0,
    scrollLeft: finiteSigned(sample.scrollLeft),
    deltaScrollLeft: typeof sample.deltaScrollLeft === 'number' && Number.isFinite(sample.deltaScrollLeft)
      ? Math.max(-1_000_000, Math.min(1_000_000, sample.deltaScrollLeft))
      : 0,
    motionSource: sample.motionSource,
    touchActive: bool(sample.touchActive),
    dragHeld: bool(sample.dragHeld),
    flingHeld: bool(sample.flingHeld),
    fastScroll: bool(sample.fastScroll),
    scrollHeld: bool(sample.scrollHeld),
    previewOnlyExperiment: bool(sample.previewOnlyExperiment),
    queue,
    work,
  };
}

export function readAndroidPdfMotionFrameTraces(): AndroidPdfMotionFrameTrace[] {
  try {
    const raw = window.localStorage.getItem(ANDROID_PDF_MOTION_FRAME_TRACES_KEY);
    if (!raw) return [];
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value.slice(-MAX_ANDROID_PDF_MOTION_FRAME_TRACES).flatMap((entry) => {
      if (!entry || typeof entry !== 'object') return [];
      const trace = entry as Partial<AndroidPdfMotionFrameTrace>;
      if (typeof trace.startedAt !== 'string' || !Array.isArray(trace.samples)) return [];
      const samples = trace.samples
        .slice(-MAX_ANDROID_PDF_MOTION_FRAME_SAMPLES)
        .map(normalizedAndroidPdfMotionFrameSample)
        .filter((sample): sample is AndroidPdfMotionFrameSample => sample !== null);
      if (!samples.length) return [];
      return [{
        startedAt: trace.startedAt.slice(0, 40),
        durationMs: finiteNonNegative(trace.durationMs),
        sampleCount: samples.length,
        truncated: trace.truncated === true,
        samples,
      }];
    });
  } catch {
    return [];
  }
}

export function isAndroidPdfMotionFrameTraceCaptureArmed() {
  return androidPdfMotionFrameTraceArmed;
}

export function subscribeAndroidPdfMotionFrameTraceCapture(listener: () => void) {
  window.addEventListener(FRAME_TRACE_CAPTURE_EVENT, listener);
  return () => window.removeEventListener(FRAME_TRACE_CAPTURE_EVENT, listener);
}

export function startAndroidPdfMotionFrameTraceCapture() {
  if (androidPdfFrameTraceFlushTimer !== null) clearTimeout(androidPdfFrameTraceFlushTimer);
  androidPdfFrameTraceFlushTimer = null;
  activeAndroidPdfMotionFrameTrace = {
    startedAt: new Date().toISOString(),
    startedAtMonotonicMs: performance.now(),
    lastSampleAtMonotonicMs: performance.now(),
    samples: [],
    truncated: false,
  };
  androidPdfFrameWorkSinceSample = {};
  androidPdfMotionFrameTraceArmed = true;
  dispatchAndroidPdfFrameTraceChange();
}

export function cancelAndroidPdfMotionFrameTraceCapture() {
  if (androidPdfFrameTraceFlushTimer !== null) clearTimeout(androidPdfFrameTraceFlushTimer);
  androidPdfFrameTraceFlushTimer = null;
  activeAndroidPdfMotionFrameTrace = null;
  androidPdfFrameWorkSinceSample = {};
  androidPdfMotionFrameTraceArmed = false;
  dispatchAndroidPdfFrameTraceChange();
}

export function clearAndroidPdfMotionFrameTraces() {
  cancelAndroidPdfMotionFrameTraceCapture();
  try {
    window.localStorage.removeItem(ANDROID_PDF_MOTION_FRAME_TRACES_KEY);
  } catch {
    // The on-device report will show no stored trace if local storage is unavailable.
  }
  dispatchAndroidPdfFrameTraceChange();
}

export function recordAndroidPdfFrameWork(kind: AndroidPdfMotionFrameWorkKind, durationMs: number) {
  if (!androidPdfMotionFrameTraceArmed || !Number.isFinite(durationMs) || durationMs < 0) return;
  const metric = androidPdfFrameWorkSinceSample[kind] ?? { count: 0, totalMs: 0, maxMs: 0 };
  metric.count += 1;
  metric.totalMs += durationMs;
  metric.maxMs = Math.max(metric.maxMs, durationMs);
  androidPdfFrameWorkSinceSample[kind] = metric;
}

export function consumeAndroidPdfFrameWork() {
  const work = androidPdfFrameWorkSinceSample;
  androidPdfFrameWorkSinceSample = {};
  return work;
}

function finishAndroidPdfMotionFrameTraceIfIdle() {
  androidPdfFrameTraceFlushTimer = null;
  const trace = activeAndroidPdfMotionFrameTrace;
  if (!trace) return;
  const now = performance.now();
  const idleForMs = now - trace.lastSampleAtMonotonicMs;
  if (isAppScrollRenderHeld() || idleForMs < ANDROID_PDF_MOTION_FRAME_IDLE_MS) {
    androidPdfFrameTraceFlushTimer = setTimeout(
      finishAndroidPdfMotionFrameTraceIfIdle,
      Math.max(40, ANDROID_PDF_MOTION_FRAME_IDLE_MS - idleForMs),
    );
    return;
  }

  activeAndroidPdfMotionFrameTrace = null;
  androidPdfMotionFrameTraceArmed = false;
  androidPdfFrameWorkSinceSample = {};
  if (trace.samples.length) {
    const savedTrace: AndroidPdfMotionFrameTrace = {
      startedAt: trace.startedAt,
      durationMs: Math.max(0, trace.lastSampleAtMonotonicMs - trace.startedAtMonotonicMs),
      sampleCount: trace.samples.length,
      truncated: trace.truncated,
      samples: trace.samples,
    };
    try {
      window.localStorage.setItem(
        ANDROID_PDF_MOTION_FRAME_TRACES_KEY,
        JSON.stringify([...readAndroidPdfMotionFrameTraces(), savedTrace].slice(-MAX_ANDROID_PDF_MOTION_FRAME_TRACES)),
      );
    } catch {
      // Keep diagnostic failures out of the console and preserve normal scrolling.
    }
  }
  dispatchAndroidPdfFrameTraceChange();
}

function scheduleAndroidPdfMotionFrameTraceIdleCheck() {
  if (androidPdfFrameTraceFlushTimer !== null) return;
  androidPdfFrameTraceFlushTimer = setTimeout(
    finishAndroidPdfMotionFrameTraceIfIdle,
    ANDROID_PDF_MOTION_FRAME_IDLE_MS,
  );
}

export function recordAndroidPdfMotionFrameSample(
  sample: Omit<AndroidPdfMotionFrameSample, 'elapsedMs' | 'dtMs'> & {
    atMonotonicMs: number;
    frameDeltaMs: number;
  },
) {
  const trace = activeAndroidPdfMotionFrameTrace;
  if (!androidPdfMotionFrameTraceArmed || !trace) return;
  const atMonotonicMs = Number.isFinite(sample.atMonotonicMs) ? sample.atMonotonicMs : performance.now();
  const firstSample = trace.samples.length === 0;
  if (firstSample) {
    trace.startedAt = new Date().toISOString();
    trace.startedAtMonotonicMs = atMonotonicMs;
    trace.lastSampleAtMonotonicMs = atMonotonicMs;
  }
  const normalized = normalizedAndroidPdfMotionFrameSample({
    ...sample,
    elapsedMs: Math.max(0, atMonotonicMs - trace.startedAtMonotonicMs),
    dtMs: firstSample ? 0 : finiteNonNegative(sample.frameDeltaMs, MAX_CAPTURED_FRAME_INTERVAL_MS),
  });
  if (normalized) {
    trace.samples.push(normalized);
    trace.lastSampleAtMonotonicMs = atMonotonicMs;
    if (trace.samples.length >= MAX_ANDROID_PDF_MOTION_FRAME_SAMPLES) {
      trace.truncated = true;
      androidPdfMotionFrameTraceArmed = false;
      dispatchAndroidPdfFrameTraceChange();
    }
    scheduleAndroidPdfMotionFrameTraceIdleCheck();
  }
}

export interface PdfRuntimeInfo {
  appRuntime: 'tauri-android' | 'tauri-desktop' | 'web-preview';
  appVersion: string;
  os: string;
  engine: string;
  engineVersion: string | null;
  pdfjsVersion: string;
  nativeUint8ArrayToHex: boolean;
  effectiveUint8ArrayToHex: boolean;
  uint8ArrayToHexWorks: boolean;
  nativeMapGetOrInsertComputed: boolean;
  effectiveMapGetOrInsertComputed: boolean;
  mapGetOrInsertComputedWorks: boolean;
}

export interface PdfRuntimeReportPerformance {
  settings: PerformanceSettings;
  frameTimingByQuality: FrameTimingByQuality;
  pdfTimings: PdfDiagnostics;
}

export interface PdfCanvasBoundsRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface PdfCanvasBoundsElement {
  role: string;
  rect: PdfCanvasBoundsRect;
  overflow: string;
  overflowX: string;
  overflowY: string;
  transform: string;
  position: string;
  clipPath: string;
  clientWidth?: number;
  clientHeight?: number;
  pixelWidth?: number;
  pixelHeight?: number;
}

export interface PdfCanvasBoundsOverflow {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface PdfCanvasBoundsAdditionalCanvas {
  role: string;
  outsidePageSlot: PdfCanvasBoundsOverflow;
  outsidePageWrapper: PdfCanvasBoundsOverflow;
  outsideEffectiveClip: PdfCanvasBoundsOverflow;
}

export interface PdfCanvasBoundsGeometry {
  stage: 'before' | 'during' | 'after';
  scrollActive: boolean;
  scrollDirection?: 'up' | 'down' | 'left' | 'right' | 'mixed';
  scrollTop: number;
  scrollLeft: number;
  scrollViewport: PdfCanvasBoundsRect;
  effectiveClip?: PdfCanvasBoundsRect;
  elements: PdfCanvasBoundsElement[];
  outsidePageSlot?: PdfCanvasBoundsOverflow;
  outsidePageWrapper?: PdfCanvasBoundsOverflow;
  outsideEffectiveClip?: PdfCanvasBoundsOverflow;
  additionalCanvasOverflows?: PdfCanvasBoundsAdditionalCanvas[];
  clipPathPresent: boolean;
}

export interface AndroidPdfCanvasBoundsPageSample {
  pageNumber: number;
  geometry: PdfCanvasBoundsGeometry;
}

export interface AndroidPdfCanvasBoundsSample {
  occurredAt: string;
  monotonicMs: number;
  captureDurationMs?: number;
  pages: AndroidPdfCanvasBoundsPageSample[];
}

export type AndroidPdfPageRenderPhase =
  | 'active-page'
  | 'page-slot-commit'
  | 'page-canvas-mounted'
  | 'canvas-cleared'
  | 'blank-placeholder'
  | 'scroll-summary'
  | 'virtualization-check'
  | 'main-thread-longtask'
  | 'geometry-change'
  | 'placeholder-painted'
  | 'preview-read'
  | 'preview-decoded'
  | 'preview-decode-failed'
  | 'preview-painted'
  | 'quality-recovery'
  | 'frame-stall'
  | 'started'
  | 'render-complete'
  | 'rendered'
  | 'failed'
  | 'cancelled';
export type AndroidPdfPageRenderSource =
  | 'raster-cache'
  | 'memory-preview'
  | 'disk-preview'
  | 'disk-miss'
  | 'white-background'
  | 'generated-preview'
  | 'motion-preview';
export type AndroidPdfPageCancellationReason =
  | 'scroll-hold'
  | 'pinch-zoom-hold'
  | 'visible-page-priority'
  | 'component-replaced'
  | 'pdfjs-cancel';
export interface AndroidPdfPageRenderEvent {
  occurredAt: string;
  monotonicMs?: number;
  pageNumber: number;
  phase: AndroidPdfPageRenderPhase;
  scale?: number;
  renderScale?: number;
  devicePixelRatio?: number;
  maxDpr?: number;
  priority?: number;
  scrollHeld?: boolean;
  source?: AndroidPdfPageRenderSource;
  canvasWidth?: number;
  canvasHeight?: number;
  visibleCanvasWidth?: number;
  visibleCanvasHeight?: number;
  regionLeft?: number;
  regionTop?: number;
  regionRight?: number;
  regionBottom?: number;
  regionWidth?: number;
  regionHeight?: number;
  drawTargetReady?: boolean;
  cacheHit?: boolean;
  nonWhitePixelRatio?: number;
  durationMs?: number;
  fastScrollDrawImageCount?: number;
  fastScrollDrawImageTotalMs?: number;
  fastScrollDrawImageMaxMs?: number;
  fastScrollPreviewOnlyExperiment?: boolean;
  queueWaitMs?: number;
  pageLookupMs?: number;
  rasterDurationMs?: number;
  jsHeapUsedBytes?: number;
  startPageNumber?: number;
  scrollStartLeft?: number;
  scrollEndLeft?: number;
  scrollMinLeft?: number;
  scrollMaxLeft?: number;
  scrollStartTop?: number;
  scrollEndTop?: number;
  scrollEventCount?: number;
  pageLeftStart?: number;
  pageLeftEnd?: number;
  pageWidthStart?: number;
  pageWidthEnd?: number;
  pageHeightStart?: number;
  pageHeightEnd?: number;
  viewportWidth?: number;
  viewportHeight?: number;
  horizontalPanLocked?: boolean;
  dragHeld?: boolean;
  flingHeld?: boolean;
  previousPageWidth?: number;
  previousPageHeight?: number;
  pageWidth?: number;
  pageHeight?: number;
  previousPageLeft?: number;
  pageLeft?: number;
  scrollLeftBefore?: number;
  scrollLeftAfter?: number;
  scrollTopBefore?: number;
  scrollTopAfter?: number;
  errorName?: string;
  cancellationReason?: AndroidPdfPageCancellationReason;
  motionProfile?: 'slow' | 'fast' | 'mixed';
  scrollDirection?: 'up' | 'down' | 'left' | 'right' | 'mixed';
  maxScrollSpeedPxPerMs?: number;
  averageScrollSpeedPxPerMs?: number;
  slowScrollEventCount?: number;
  fastScrollEventCount?: number;
  rangeSyncCount?: number;
  rangeSyncTotalMs?: number;
  rangeSyncMaxMs?: number;
  currentPageNumber?: number;
  pageSlotRenderPhase?: 'mount' | 'update' | 'nested-update';
  pageSlotRenderDurationMs?: number;
  pageSlotIsCurrent?: boolean;
  pageSlotVisible?: boolean;
  pageSlotLive?: boolean;
  pageSlotSurface?: 'primary' | 'secondary' | 'floating';
  frameMeasureCount?: number;
  frameMeasureTotalMs?: number;
  frameMeasureMaxMs?: number;
  virtualizationCheckCount?: number;
  virtualizationMissingCheckCount?: number;
  virtualizationTransientMissingPages?: number;
  visiblePageFirst?: number;
  visiblePageLast?: number;
  visiblePageCount?: number;
  mountedVisiblePageCount?: number;
  missingVisiblePageCount?: number;
  virtualizationCheckDelayFrames?: number;
  activeRenderSlots?: number;
  activePdfjsTasks?: number;
  queuedRenderJobs?: number;
  activeFullRenders?: number;
  activePreviewRenders?: number;
  activeTileRenders?: number;
  queuedFullRenders?: number;
  queuedPreviewRenders?: number;
  queuedTileRenders?: number;
  touchActive?: boolean;
  penActive?: boolean;
  touchPointerEvents?: number;
  touchDomEvents?: number;
  penEvents?: number;
  penFrames?: number;
  penStalls?: number;
  longTaskCount?: number;
  workStartMonotonicMs?: number;
  qualityStartMonotonicMs?: number;
  qualityReadyMonotonicMs?: number;
}

type AndroidPdfQualityRecoveryProbe = {
  scope: string;
  pageNumber: number;
  scale: number;
  scrollStartedAtMs: number;
  scrollEndedAtMs: number;
  motionProfile: 'slow' | 'fast' | 'mixed';
};

const androidPdfQualityRecoveryProbes = new Map<string, AndroidPdfQualityRecoveryProbe>();
const androidPdfQualityReadyAt = new Map<string, { atMs: number; cacheHit: boolean }>();
const MAX_ANDROID_PDF_QUALITY_RECOVERY_PROBES = 32;
let fastScrollDrawImageMetrics = { count: 0, totalMs: 0, maxMs: 0 };

export function recordAndroidPdfFastScrollDrawImage(durationMs: number) {
  if (!Number.isFinite(durationMs) || durationMs < 0) return;
  fastScrollDrawImageMetrics.count += 1;
  fastScrollDrawImageMetrics.totalMs += durationMs;
  fastScrollDrawImageMetrics.maxMs = Math.max(fastScrollDrawImageMetrics.maxMs, durationMs);
}

export function consumeAndroidPdfFastScrollDrawImageMetrics() {
  const metrics = fastScrollDrawImageMetrics;
  fastScrollDrawImageMetrics = { count: 0, totalMs: 0, maxMs: 0 };
  return metrics;
}

function androidPdfQualityKey(scope: string, pageNumber: number, scale: number) {
  return `${scope}\u0000${pageNumber}\u0000${Math.round(scale * 1000) / 1000}`;
}

function finishAndroidPdfQualityRecovery(
  key: string,
  probe: AndroidPdfQualityRecoveryProbe,
  readyAtMs: number,
  cacheHit: boolean,
) {
  recordAndroidPdfPageRenderEvent({
    pageNumber: probe.pageNumber,
    phase: 'quality-recovery',
    durationMs: Math.max(0, readyAtMs - probe.scrollEndedAtMs),
    qualityStartMonotonicMs: probe.scrollEndedAtMs,
    qualityReadyMonotonicMs: readyAtMs,
    motionProfile: probe.motionProfile,
    cacheHit,
  });
  androidPdfQualityRecoveryProbes.delete(key);
}

/** Cancel a pending measurement when another scroll burst begins. */
export function cancelAndroidPdfQualityRecoveryProbe(scope: string) {
  for (const [key, probe] of androidPdfQualityRecoveryProbes) {
    if (probe.scope === scope) androidPdfQualityRecoveryProbes.delete(key);
  }
}

/** Start a local-only timer from the last scroll event to a full-quality paint. */
export function startAndroidPdfQualityRecoveryProbe(input: AndroidPdfQualityRecoveryProbe) {
  if (!isAndroidTauriRuntime()
    || !input.scope
    || !Number.isInteger(input.pageNumber) || input.pageNumber < 1
    || !Number.isFinite(input.scale) || input.scale <= 0
    || !Number.isFinite(input.scrollStartedAtMs)
    || !Number.isFinite(input.scrollEndedAtMs)) return;

  const key = androidPdfQualityKey(input.scope, input.pageNumber, input.scale);
  const probe = { ...input };
  androidPdfQualityRecoveryProbes.delete(key);
  androidPdfQualityRecoveryProbes.set(key, probe);
  while (androidPdfQualityRecoveryProbes.size > MAX_ANDROID_PDF_QUALITY_RECOVERY_PROBES) {
    const oldestKey = androidPdfQualityRecoveryProbes.keys().next().value;
    if (oldestKey == null) break;
    androidPdfQualityRecoveryProbes.delete(oldestKey);
  }
  const ready = androidPdfQualityReadyAt.get(key);
  if (ready && ready.atMs >= input.scrollStartedAtMs) {
    finishAndroidPdfQualityRecovery(key, probe, ready.atMs, ready.cacheHit);
  }
}

/** Called after a full-resolution raster or valid full-raster cache hit is painted. */
export function noteAndroidPdfFullQualityReady(
  scope: string,
  pageNumber: number,
  scale: number,
  cacheHit: boolean,
  readyAtMs = typeof performance !== 'undefined' ? performance.now() : 0,
) {
  if (!isAndroidTauriRuntime()
    || !scope
    || !Number.isInteger(pageNumber) || pageNumber < 1
    || !Number.isFinite(scale) || scale <= 0
    || !Number.isFinite(readyAtMs)) return;

  const key = androidPdfQualityKey(scope, pageNumber, scale);
  androidPdfQualityReadyAt.delete(key);
  androidPdfQualityReadyAt.set(key, { atMs: readyAtMs, cacheHit });
  while (androidPdfQualityReadyAt.size > 256) {
    const oldestKey = androidPdfQualityReadyAt.keys().next().value;
    if (oldestKey == null) break;
    androidPdfQualityReadyAt.delete(oldestKey);
  }

  const probe = androidPdfQualityRecoveryProbes.get(key);
  if (!probe || readyAtMs < probe.scrollStartedAtMs) return;
  finishAndroidPdfQualityRecovery(key, probe, readyAtMs, cacheHit);
}

export function isAndroidTauriRuntime(environment?: { tauri: boolean; userAgent: string }) {
  const tauri = environment?.tauri
    ?? (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window);
  const userAgent = environment?.userAgent
    ?? (typeof navigator === 'undefined' ? '' : navigator.userAgent);
  return tauri && isAndroidDeviceRuntime({ userAgent });
}

export function isAndroidDeviceRuntime(environment?: { userAgent: string }) {
  const userAgent = environment?.userAgent
    ?? (typeof navigator === 'undefined' ? '' : navigator.userAgent);
  return /Android/i.test(userAgent);
}

export interface PdfRuntimeEvent {
  occurredAt: string;
  source: 'library-import' | 'isolated-test' | 'workspace-open' | 'page-render' | 'tool-preferences' | 'pen-presets' | 'annotations';
  outcome: 'success' | 'error' | 'warning';
  code: string;
  errorName?: string;
  valueType?: string;
  count: number;
  runtime: PdfRuntimeInfo;
}

export function readPdfRuntimeEvents(): PdfRuntimeEvent[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(PDF_RUNTIME_DIAGNOSTICS_KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    const sources = new Set(['library-import', 'isolated-test', 'workspace-open', 'page-render', 'tool-preferences', 'pen-presets', 'annotations']);
    const outcomes = new Set(['success', 'error', 'warning']);
    return parsed.flatMap((item): PdfRuntimeEvent[] => {
      if (!item || typeof item !== 'object'
        || typeof item.occurredAt !== 'string'
        || !sources.has(item.source)
        || !outcomes.has(item.outcome)
        || typeof item.code !== 'string' || !/^[a-z0-9-]{1,64}$/i.test(item.code)
        || !Number.isFinite(item.count)
        || !item.runtime || typeof item.runtime !== 'object') return [];

      const runtime = item.runtime as Partial<PdfRuntimeInfo>;
      const allowedRuntime: PdfRuntimeInfo = {
        appRuntime: runtime.appRuntime === 'tauri-android' ? 'tauri-android'
          : runtime.appRuntime === 'tauri-desktop' ? 'tauri-desktop' : 'web-preview',
        appVersion: typeof runtime.appVersion === 'string' && /^\d+(?:\.\d+){1,2}$/.test(runtime.appVersion) ? runtime.appVersion : '0.0.0',
        os: typeof runtime.os === 'string' && /^(Android(?: [\d.]+)?|Windows NT \d+(?:\.\d+)?|macOS|Linux|Unknown)$/.test(runtime.os) ? runtime.os : 'Unknown',
        engine: typeof runtime.engine === 'string' && /^(WebView2 \/ Edge|Edge|Chromium|Firefox|Unknown)$/.test(runtime.engine) ? runtime.engine : 'Unknown',
        engineVersion: typeof runtime.engineVersion === 'string' && /^[\d.]{1,32}$/.test(runtime.engineVersion) ? runtime.engineVersion : null,
        pdfjsVersion: typeof runtime.pdfjsVersion === 'string' && /^[\d.]{1,32}$/.test(runtime.pdfjsVersion) ? runtime.pdfjsVersion : 'unknown',
        nativeUint8ArrayToHex: runtime.nativeUint8ArrayToHex === true,
        effectiveUint8ArrayToHex: runtime.effectiveUint8ArrayToHex === true,
        uint8ArrayToHexWorks: runtime.uint8ArrayToHexWorks === true,
        nativeMapGetOrInsertComputed: runtime.nativeMapGetOrInsertComputed === true,
        effectiveMapGetOrInsertComputed: runtime.effectiveMapGetOrInsertComputed === true,
        mapGetOrInsertComputedWorks: runtime.mapGetOrInsertComputedWorks === true,
      };
      const valueType = typeof item.valueType === 'string'
        && /^(Uint8Array PDF fingerprint bytes|Map PDF.js cache|toHex receiver type not identified|object|array|number|boolean|null|undefined|(?:ink|hl|[0-2]\.color):(?:string|object|array|number|boolean|null|undefined))$/.test(item.valueType)
        ? item.valueType : undefined;
      const errorName = typeof item.errorName === 'string' && /^[A-Za-z0-9_-]{1,60}$/.test(item.errorName) ? item.errorName : undefined;
      return [{
        occurredAt: /^\d{4}-\d\d-\d\dT/.test(item.occurredAt) ? item.occurredAt : new Date().toISOString(),
        source: item.source as PdfRuntimeEvent['source'],
        outcome: item.outcome as PdfRuntimeEvent['outcome'],
        code: item.code,
        ...(errorName ? { errorName } : {}),
        ...(valueType ? { valueType } : {}),
        count: Math.max(1, Math.min(100000, Math.floor(item.count))),
        runtime: allowedRuntime,
      }];
    }).slice(-MAX_EVENTS);
  } catch {
    return [];
  }
}

export function recordPdfRuntimeEvent(event: Omit<PdfRuntimeEvent, 'occurredAt' | 'count'>) {
  try {
    const events = readPdfRuntimeEvents();
    const previous = events.at(-1);
    const occurredAt = new Date().toISOString();
    const signatureMatches = previous
      && previous.source === event.source
      && previous.outcome === event.outcome
      && previous.code === event.code
      && previous.valueType === event.valueType;

    if (signatureMatches) {
      events[events.length - 1] = { ...event, occurredAt, count: previous.count + 1 };
    } else {
      events.push({ ...event, occurredAt, count: 1 });
    }
    localStorage.setItem(PDF_RUNTIME_DIAGNOSTICS_KEY, JSON.stringify(events.slice(-MAX_EVENTS)));
    window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // Diagnostics are optional and never block PDF use or change user data.
  }
}

function normalizePdfCanvasBoundsRect(value: unknown): PdfCanvasBoundsRect | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const candidate = value as Partial<PdfCanvasBoundsRect>;
  const keys = ['left', 'top', 'right', 'bottom', 'width', 'height'] as const;
  const rect = {} as PdfCanvasBoundsRect;
  for (const key of keys) {
    if (!Number.isFinite(candidate[key])) return undefined;
    rect[key] = Math.max(-100_000, Math.min(100_000, Math.round(Number(candidate[key]) * 10) / 10));
  }
  if (rect.width < 0 || rect.height < 0) return undefined;
  return rect;
}

function normalizePdfCanvasBoundsGeometry(value: unknown): PdfCanvasBoundsGeometry | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const item = value as Partial<PdfCanvasBoundsGeometry>;
  if (!['before', 'during', 'after'].includes(String(item.stage))
    || typeof item.scrollActive !== 'boolean'
    || !Number.isFinite(item.scrollTop)
    || !Number.isFinite(item.scrollLeft)
    || typeof item.clipPathPresent !== 'boolean'
    || !Array.isArray(item.elements)) return undefined;
  const scrollViewport = normalizePdfCanvasBoundsRect(item.scrollViewport);
  if (!scrollViewport) return undefined;
  const allowedDirections = ['up', 'down', 'left', 'right', 'mixed'];
  const normalizeOverflow = (candidate: unknown): PdfCanvasBoundsOverflow | undefined => {
    if (!candidate || typeof candidate !== 'object') return undefined;
    const overflow = candidate as Partial<PdfCanvasBoundsOverflow>;
    if (!['left', 'top', 'right', 'bottom'].every((key) => Number.isFinite(overflow[key as keyof PdfCanvasBoundsOverflow]))) {
      return undefined;
    }
    return {
      left: Math.max(0, Math.min(100_000, Math.round(Number(overflow.left) * 10) / 10)),
      top: Math.max(0, Math.min(100_000, Math.round(Number(overflow.top) * 10) / 10)),
      right: Math.max(0, Math.min(100_000, Math.round(Number(overflow.right) * 10) / 10)),
      bottom: Math.max(0, Math.min(100_000, Math.round(Number(overflow.bottom) * 10) / 10)),
    };
  };
  const elements = item.elements.slice(0, 16).flatMap((candidate): PdfCanvasBoundsElement[] => {
    if (!candidate || typeof candidate !== 'object') return [];
    const element = candidate as Partial<PdfCanvasBoundsElement>;
    const rect = normalizePdfCanvasBoundsRect(element.rect);
    if (!rect || typeof element.role !== 'string'
      || !/^(page-slot|page-wrapper|canvas-wrapper|canvas|scroll-viewport|clip-ancestor-\d{1,2}|tile-canvas-\d{1,2}|aux-canvas-\d{1,2})$/.test(element.role)) return [];
    const cssValue = (candidate: unknown, fallback = '') => typeof candidate === 'string'
      ? candidate.slice(0, 180) : fallback;
    const dimension = (candidate: unknown) => Number.isFinite(candidate)
      ? Math.max(0, Math.min(100_000, Math.round(Number(candidate)))) : undefined;
    return [{
      role: element.role,
      rect,
      overflow: cssValue(element.overflow, 'visible'),
      overflowX: cssValue(element.overflowX, 'visible'),
      overflowY: cssValue(element.overflowY, 'visible'),
      transform: cssValue(element.transform, 'none'),
      position: cssValue(element.position, 'static'),
      clipPath: cssValue(element.clipPath, 'none'),
      ...(dimension(element.clientWidth) != null ? { clientWidth: dimension(element.clientWidth) } : {}),
      ...(dimension(element.clientHeight) != null ? { clientHeight: dimension(element.clientHeight) } : {}),
      ...(dimension(element.pixelWidth) != null ? { pixelWidth: dimension(element.pixelWidth) } : {}),
      ...(dimension(element.pixelHeight) != null ? { pixelHeight: dimension(element.pixelHeight) } : {}),
    }];
  });
  if (!elements.some((element) => element.role === 'page-slot')
    || !elements.some((element) => element.role === 'page-wrapper')) return undefined;
  const effectiveClip = item.effectiveClip == null ? undefined : normalizePdfCanvasBoundsRect(item.effectiveClip);
  const additionalCanvasOverflows = Array.isArray(item.additionalCanvasOverflows)
    ? item.additionalCanvasOverflows.slice(0, 8).flatMap((candidate): PdfCanvasBoundsAdditionalCanvas[] => {
      if (!candidate || typeof candidate !== 'object') return [];
      const additionalCanvas = candidate as Partial<PdfCanvasBoundsAdditionalCanvas>;
      if (typeof additionalCanvas.role !== 'string'
        || !/^(tile-canvas-\d{1,2}|aux-canvas-\d{1,2})$/.test(additionalCanvas.role)) return [];
      const outsidePageSlot = normalizeOverflow(additionalCanvas.outsidePageSlot);
      const outsidePageWrapper = normalizeOverflow(additionalCanvas.outsidePageWrapper);
      const outsideEffectiveClip = normalizeOverflow(additionalCanvas.outsideEffectiveClip);
      return outsidePageSlot && outsidePageWrapper && outsideEffectiveClip
        ? [{ role: additionalCanvas.role, outsidePageSlot, outsidePageWrapper, outsideEffectiveClip }]
        : [];
    })
    : [];
  return {
    stage: item.stage as PdfCanvasBoundsGeometry['stage'],
    scrollActive: item.scrollActive,
    ...(allowedDirections.includes(String(item.scrollDirection))
      ? { scrollDirection: item.scrollDirection as PdfCanvasBoundsGeometry['scrollDirection'] } : {}),
    scrollTop: Math.max(0, Math.min(1_000_000_000, Math.round(Number(item.scrollTop) * 10) / 10)),
    scrollLeft: Math.max(0, Math.min(1_000_000_000, Math.round(Number(item.scrollLeft) * 10) / 10)),
    scrollViewport,
    ...(effectiveClip ? { effectiveClip } : {}),
    elements,
    ...(normalizeOverflow(item.outsidePageSlot) ? { outsidePageSlot: normalizeOverflow(item.outsidePageSlot) } : {}),
    ...(normalizeOverflow(item.outsidePageWrapper) ? { outsidePageWrapper: normalizeOverflow(item.outsidePageWrapper) } : {}),
    ...(normalizeOverflow(item.outsideEffectiveClip) ? { outsideEffectiveClip: normalizeOverflow(item.outsideEffectiveClip) } : {}),
    ...(additionalCanvasOverflows.length ? { additionalCanvasOverflows } : {}),
    clipPathPresent: item.clipPathPresent,
  };
}

function normalizeAndroidPdfPageRenderEvent(value: unknown): AndroidPdfPageRenderEvent | null {
  if (!value || typeof value !== 'object') return null;
  const item = value as Partial<AndroidPdfPageRenderEvent>;
  const phase = item.phase;
  const phases = [
    'active-page', 'page-slot-commit', 'page-canvas-mounted', 'canvas-cleared', 'blank-placeholder',
    'scroll-summary', 'virtualization-check', 'main-thread-longtask',
    'geometry-change', 'placeholder-painted', 'preview-read',
    'preview-decoded', 'preview-decode-failed', 'preview-painted', 'quality-recovery', 'frame-stall',
    'started', 'render-complete', 'rendered', 'failed', 'cancelled',
  ];
  const scaleIsValid = item.scale == null
    || (Number.isFinite(item.scale) && Number(item.scale) > 0 && Number(item.scale) <= 1000);
  const dprIsValid = item.devicePixelRatio == null
    || (Number.isFinite(item.devicePixelRatio) && Number(item.devicePixelRatio) > 0 && Number(item.devicePixelRatio) <= 10);
  const maxDprIsValid = item.maxDpr == null
    || (Number.isFinite(item.maxDpr) && Number(item.maxDpr) > 0 && Number(item.maxDpr) <= 10);
  if (!Number.isInteger(item.pageNumber) || Number(item.pageNumber) < 1
    || !phases.includes(String(phase))
    || !scaleIsValid || !dprIsValid || !maxDprIsValid) return null;
  const bounded = (number: unknown, max: number) => Number.isFinite(number)
    ? Math.max(0, Math.min(max, Math.round(Number(number))))
    : undefined;
  const boundedDuration = (number: unknown) => Number.isFinite(number)
    ? Math.max(0, Math.min(600_000, Math.round(Number(number) * 10) / 10))
    : undefined;
  const optionalSize = (number: unknown) => bounded(number, 100_000);
  const optionalCoordinate = (number: unknown) => Number.isFinite(number)
    ? Math.max(-100_000, Math.min(100_000, Math.round(Number(number) * 10) / 10))
    : undefined;
  const optionalPage = (number: unknown) => Number.isInteger(number)
    ? Math.max(1, Math.min(1_000_000, Math.floor(Number(number))))
    : undefined;
  const errorName = typeof item.errorName === 'string' && /^[A-Za-z0-9_-]{1,60}$/.test(item.errorName)
    ? item.errorName : undefined;
  const cancellationReason = ['scroll-hold', 'pinch-zoom-hold', 'visible-page-priority', 'component-replaced', 'pdfjs-cancel'].includes(String(item.cancellationReason))
    ? item.cancellationReason as AndroidPdfPageCancellationReason : undefined;
  const source = ['raster-cache', 'memory-preview', 'disk-preview', 'disk-miss', 'white-background', 'generated-preview', 'motion-preview'].includes(String(item.source))
    ? item.source as AndroidPdfPageRenderSource : undefined;
  const motionProfile = ['slow', 'fast', 'mixed'].includes(String(item.motionProfile))
    ? item.motionProfile as AndroidPdfPageRenderEvent['motionProfile'] : undefined;
  const scrollDirection = ['up', 'down', 'left', 'right', 'mixed'].includes(String(item.scrollDirection))
    ? item.scrollDirection as AndroidPdfPageRenderEvent['scrollDirection'] : undefined;
  const optionalSpeed = (number: unknown) => Number.isFinite(number)
    ? Math.max(0, Math.min(10_000, Math.round(Number(number) * 1000) / 1000))
    : undefined;
  const optionalMonotonicTime = (number: unknown) => Number.isFinite(number) && Number(number) >= 0
    ? Math.min(1_000_000_000_000, Math.round(Number(number) * 10) / 10) : undefined;
  return {
    occurredAt: typeof item.occurredAt === 'string' && /^\d{4}-\d\d-\d\dT/.test(item.occurredAt)
      ? item.occurredAt : new Date().toISOString(),
    ...(Number.isFinite(item.monotonicMs) && Number(item.monotonicMs) >= 0
      ? { monotonicMs: Math.round(Number(item.monotonicMs) * 10) / 10 } : {}),
    pageNumber: Math.min(1_000_000, Math.floor(Number(item.pageNumber))),
    phase: phase as AndroidPdfPageRenderPhase,
    ...(Number.isFinite(item.scale) && Number(item.scale) > 0
      ? { scale: Math.round(Number(item.scale) * 1000) / 1000 } : {}),
    ...(Number.isFinite(item.renderScale) && Number(item.renderScale) > 0
      ? { renderScale: Math.round(Number(item.renderScale) * 1000) / 1000 } : {}),
    ...(Number.isFinite(item.devicePixelRatio) && Number(item.devicePixelRatio) > 0
      ? { devicePixelRatio: Math.round(Number(item.devicePixelRatio) * 1000) / 1000 } : {}),
    ...(Number.isFinite(item.maxDpr) && Number(item.maxDpr) > 0
      ? { maxDpr: Math.round(Number(item.maxDpr) * 1000) / 1000 } : {}),
    ...(Number.isFinite(item.priority) && Number(item.priority) >= 0 && Number(item.priority) <= 10
      ? { priority: Math.round(Number(item.priority) * 10) / 10 } : {}),
    ...(typeof item.scrollHeld === 'boolean' ? { scrollHeld: item.scrollHeld } : {}),
    ...(source ? { source } : {}),
    ...(optionalSize(item.canvasWidth) != null ? { canvasWidth: optionalSize(item.canvasWidth) } : {}),
    ...(optionalSize(item.canvasHeight) != null ? { canvasHeight: optionalSize(item.canvasHeight) } : {}),
    ...(optionalSize(item.visibleCanvasWidth) != null ? { visibleCanvasWidth: optionalSize(item.visibleCanvasWidth) } : {}),
    ...(optionalSize(item.visibleCanvasHeight) != null ? { visibleCanvasHeight: optionalSize(item.visibleCanvasHeight) } : {}),
    ...(optionalCoordinate(item.regionLeft) != null ? { regionLeft: optionalCoordinate(item.regionLeft) } : {}),
    ...(optionalCoordinate(item.regionTop) != null ? { regionTop: optionalCoordinate(item.regionTop) } : {}),
    ...(optionalCoordinate(item.regionRight) != null ? { regionRight: optionalCoordinate(item.regionRight) } : {}),
    ...(optionalCoordinate(item.regionBottom) != null ? { regionBottom: optionalCoordinate(item.regionBottom) } : {}),
    ...(optionalSize(item.regionWidth) != null ? { regionWidth: optionalSize(item.regionWidth) } : {}),
    ...(optionalSize(item.regionHeight) != null ? { regionHeight: optionalSize(item.regionHeight) } : {}),
    ...(typeof item.drawTargetReady === 'boolean' ? { drawTargetReady: item.drawTargetReady } : {}),
    ...(typeof item.cacheHit === 'boolean' ? { cacheHit: item.cacheHit } : {}),
    ...(Number.isFinite(item.nonWhitePixelRatio) && Number(item.nonWhitePixelRatio) >= 0 && Number(item.nonWhitePixelRatio) <= 1
      ? { nonWhitePixelRatio: Math.round(Number(item.nonWhitePixelRatio) * 1000) / 1000 } : {}),
    ...(boundedDuration(item.durationMs) != null ? { durationMs: boundedDuration(item.durationMs) } : {}),
    ...(bounded(item.fastScrollDrawImageCount, 100_000) != null
      ? { fastScrollDrawImageCount: bounded(item.fastScrollDrawImageCount, 100_000) } : {}),
    ...(boundedDuration(item.fastScrollDrawImageTotalMs) != null
      ? { fastScrollDrawImageTotalMs: boundedDuration(item.fastScrollDrawImageTotalMs) } : {}),
    ...(boundedDuration(item.fastScrollDrawImageMaxMs) != null
      ? { fastScrollDrawImageMaxMs: boundedDuration(item.fastScrollDrawImageMaxMs) } : {}),
    ...(typeof item.fastScrollPreviewOnlyExperiment === 'boolean'
      ? { fastScrollPreviewOnlyExperiment: item.fastScrollPreviewOnlyExperiment } : {}),
    ...(boundedDuration(item.queueWaitMs) != null ? { queueWaitMs: boundedDuration(item.queueWaitMs) } : {}),
    ...(boundedDuration(item.pageLookupMs) != null ? { pageLookupMs: boundedDuration(item.pageLookupMs) } : {}),
    ...(boundedDuration(item.rasterDurationMs) != null ? { rasterDurationMs: boundedDuration(item.rasterDurationMs) } : {}),
    ...(bounded(item.jsHeapUsedBytes, 1_000_000_000_000) != null
      ? { jsHeapUsedBytes: bounded(item.jsHeapUsedBytes, 1_000_000_000_000) } : {}),
    ...(optionalPage(item.startPageNumber) != null ? { startPageNumber: optionalPage(item.startPageNumber) } : {}),
    ...(optionalPage(item.currentPageNumber) != null ? { currentPageNumber: optionalPage(item.currentPageNumber) } : {}),
    ...(item.pageSlotRenderPhase === 'mount' || item.pageSlotRenderPhase === 'update' || item.pageSlotRenderPhase === 'nested-update'
      ? { pageSlotRenderPhase: item.pageSlotRenderPhase } : {}),
    ...(boundedDuration(item.pageSlotRenderDurationMs) != null
      ? { pageSlotRenderDurationMs: boundedDuration(item.pageSlotRenderDurationMs) } : {}),
    ...(typeof item.pageSlotIsCurrent === 'boolean' ? { pageSlotIsCurrent: item.pageSlotIsCurrent } : {}),
    ...(typeof item.pageSlotVisible === 'boolean' ? { pageSlotVisible: item.pageSlotVisible } : {}),
    ...(typeof item.pageSlotLive === 'boolean' ? { pageSlotLive: item.pageSlotLive } : {}),
    ...(item.pageSlotSurface === 'primary' || item.pageSlotSurface === 'secondary' || item.pageSlotSurface === 'floating'
      ? { pageSlotSurface: item.pageSlotSurface } : {}),
    ...(optionalCoordinate(item.scrollStartLeft) != null ? { scrollStartLeft: optionalCoordinate(item.scrollStartLeft) } : {}),
    ...(optionalCoordinate(item.scrollEndLeft) != null ? { scrollEndLeft: optionalCoordinate(item.scrollEndLeft) } : {}),
    ...(optionalCoordinate(item.scrollMinLeft) != null ? { scrollMinLeft: optionalCoordinate(item.scrollMinLeft) } : {}),
    ...(optionalCoordinate(item.scrollMaxLeft) != null ? { scrollMaxLeft: optionalCoordinate(item.scrollMaxLeft) } : {}),
    ...(optionalCoordinate(item.scrollStartTop) != null ? { scrollStartTop: optionalCoordinate(item.scrollStartTop) } : {}),
    ...(optionalCoordinate(item.scrollEndTop) != null ? { scrollEndTop: optionalCoordinate(item.scrollEndTop) } : {}),
    ...(bounded(item.scrollEventCount, 100_000) != null ? { scrollEventCount: bounded(item.scrollEventCount, 100_000) } : {}),
    ...(optionalCoordinate(item.pageLeftStart) != null ? { pageLeftStart: optionalCoordinate(item.pageLeftStart) } : {}),
    ...(optionalCoordinate(item.pageLeftEnd) != null ? { pageLeftEnd: optionalCoordinate(item.pageLeftEnd) } : {}),
    ...(optionalSize(item.pageWidthStart) != null ? { pageWidthStart: optionalSize(item.pageWidthStart) } : {}),
    ...(optionalSize(item.pageWidthEnd) != null ? { pageWidthEnd: optionalSize(item.pageWidthEnd) } : {}),
    ...(optionalSize(item.pageHeightStart) != null ? { pageHeightStart: optionalSize(item.pageHeightStart) } : {}),
    ...(optionalSize(item.pageHeightEnd) != null ? { pageHeightEnd: optionalSize(item.pageHeightEnd) } : {}),
    ...(optionalSize(item.viewportWidth) != null ? { viewportWidth: optionalSize(item.viewportWidth) } : {}),
    ...(optionalSize(item.viewportHeight) != null ? { viewportHeight: optionalSize(item.viewportHeight) } : {}),
    ...(typeof item.horizontalPanLocked === 'boolean' ? { horizontalPanLocked: item.horizontalPanLocked } : {}),
    ...(typeof item.dragHeld === 'boolean' ? { dragHeld: item.dragHeld } : {}),
    ...(typeof item.flingHeld === 'boolean' ? { flingHeld: item.flingHeld } : {}),
    ...(optionalSize(item.previousPageWidth) != null ? { previousPageWidth: optionalSize(item.previousPageWidth) } : {}),
    ...(optionalSize(item.previousPageHeight) != null ? { previousPageHeight: optionalSize(item.previousPageHeight) } : {}),
    ...(optionalSize(item.pageWidth) != null ? { pageWidth: optionalSize(item.pageWidth) } : {}),
    ...(optionalSize(item.pageHeight) != null ? { pageHeight: optionalSize(item.pageHeight) } : {}),
    ...(optionalCoordinate(item.previousPageLeft) != null ? { previousPageLeft: optionalCoordinate(item.previousPageLeft) } : {}),
    ...(optionalCoordinate(item.pageLeft) != null ? { pageLeft: optionalCoordinate(item.pageLeft) } : {}),
    ...(optionalCoordinate(item.scrollLeftBefore) != null ? { scrollLeftBefore: optionalCoordinate(item.scrollLeftBefore) } : {}),
    ...(optionalCoordinate(item.scrollLeftAfter) != null ? { scrollLeftAfter: optionalCoordinate(item.scrollLeftAfter) } : {}),
    ...(optionalCoordinate(item.scrollTopBefore) != null ? { scrollTopBefore: optionalCoordinate(item.scrollTopBefore) } : {}),
    ...(optionalCoordinate(item.scrollTopAfter) != null ? { scrollTopAfter: optionalCoordinate(item.scrollTopAfter) } : {}),
    ...(errorName ? { errorName } : {}),
    ...(cancellationReason ? { cancellationReason } : {}),
    ...(motionProfile ? { motionProfile } : {}),
    ...(scrollDirection ? { scrollDirection } : {}),
    ...(optionalSpeed(item.maxScrollSpeedPxPerMs) != null
      ? { maxScrollSpeedPxPerMs: optionalSpeed(item.maxScrollSpeedPxPerMs) } : {}),
    ...(optionalSpeed(item.averageScrollSpeedPxPerMs) != null
      ? { averageScrollSpeedPxPerMs: optionalSpeed(item.averageScrollSpeedPxPerMs) } : {}),
    ...(bounded(item.slowScrollEventCount, 100_000) != null
      ? { slowScrollEventCount: bounded(item.slowScrollEventCount, 100_000) } : {}),
    ...(bounded(item.fastScrollEventCount, 100_000) != null
      ? { fastScrollEventCount: bounded(item.fastScrollEventCount, 100_000) } : {}),
    ...(bounded(item.rangeSyncCount, 100_000) != null
      ? { rangeSyncCount: bounded(item.rangeSyncCount, 100_000) } : {}),
    ...(boundedDuration(item.rangeSyncTotalMs) != null ? { rangeSyncTotalMs: boundedDuration(item.rangeSyncTotalMs) } : {}),
    ...(boundedDuration(item.rangeSyncMaxMs) != null ? { rangeSyncMaxMs: boundedDuration(item.rangeSyncMaxMs) } : {}),
    ...(bounded(item.frameMeasureCount, 100_000) != null
      ? { frameMeasureCount: bounded(item.frameMeasureCount, 100_000) } : {}),
    ...(boundedDuration(item.frameMeasureTotalMs) != null ? { frameMeasureTotalMs: boundedDuration(item.frameMeasureTotalMs) } : {}),
    ...(boundedDuration(item.frameMeasureMaxMs) != null ? { frameMeasureMaxMs: boundedDuration(item.frameMeasureMaxMs) } : {}),
    ...(bounded(item.virtualizationCheckCount, 100_000) != null
      ? { virtualizationCheckCount: bounded(item.virtualizationCheckCount, 100_000) } : {}),
    ...(bounded(item.virtualizationMissingCheckCount, 100_000) != null
      ? { virtualizationMissingCheckCount: bounded(item.virtualizationMissingCheckCount, 100_000) } : {}),
    ...(bounded(item.virtualizationTransientMissingPages, 100_000) != null
      ? { virtualizationTransientMissingPages: bounded(item.virtualizationTransientMissingPages, 100_000) } : {}),
    ...(optionalPage(item.visiblePageFirst) != null ? { visiblePageFirst: optionalPage(item.visiblePageFirst) } : {}),
    ...(optionalPage(item.visiblePageLast) != null ? { visiblePageLast: optionalPage(item.visiblePageLast) } : {}),
    ...(bounded(item.visiblePageCount, 100_000) != null
      ? { visiblePageCount: bounded(item.visiblePageCount, 100_000) } : {}),
    ...(bounded(item.mountedVisiblePageCount, 100_000) != null
      ? { mountedVisiblePageCount: bounded(item.mountedVisiblePageCount, 100_000) } : {}),
    ...(bounded(item.missingVisiblePageCount, 100_000) != null
      ? { missingVisiblePageCount: bounded(item.missingVisiblePageCount, 100_000) } : {}),
    ...(bounded(item.virtualizationCheckDelayFrames, 10) != null
      ? { virtualizationCheckDelayFrames: bounded(item.virtualizationCheckDelayFrames, 10) } : {}),
    ...(bounded(item.activeRenderSlots, 100) != null ? { activeRenderSlots: bounded(item.activeRenderSlots, 100) } : {}),
    ...(bounded(item.activePdfjsTasks, 100) != null ? { activePdfjsTasks: bounded(item.activePdfjsTasks, 100) } : {}),
    ...(bounded(item.queuedRenderJobs, 100_000) != null ? { queuedRenderJobs: bounded(item.queuedRenderJobs, 100_000) } : {}),
    ...(bounded(item.activeFullRenders, 100) != null ? { activeFullRenders: bounded(item.activeFullRenders, 100) } : {}),
    ...(bounded(item.activePreviewRenders, 100) != null ? { activePreviewRenders: bounded(item.activePreviewRenders, 100) } : {}),
    ...(bounded(item.activeTileRenders, 100) != null ? { activeTileRenders: bounded(item.activeTileRenders, 100) } : {}),
    ...(bounded(item.queuedFullRenders, 100_000) != null ? { queuedFullRenders: bounded(item.queuedFullRenders, 100_000) } : {}),
    ...(bounded(item.queuedPreviewRenders, 100_000) != null ? { queuedPreviewRenders: bounded(item.queuedPreviewRenders, 100_000) } : {}),
    ...(bounded(item.queuedTileRenders, 100_000) != null ? { queuedTileRenders: bounded(item.queuedTileRenders, 100_000) } : {}),
    ...(typeof item.touchActive === 'boolean' ? { touchActive: item.touchActive } : {}),
    ...(typeof item.penActive === 'boolean' ? { penActive: item.penActive } : {}),
    ...(bounded(item.touchPointerEvents, 100_000) != null ? { touchPointerEvents: bounded(item.touchPointerEvents, 100_000) } : {}),
    ...(bounded(item.touchDomEvents, 100_000) != null ? { touchDomEvents: bounded(item.touchDomEvents, 100_000) } : {}),
    ...(bounded(item.penEvents, 100_000) != null ? { penEvents: bounded(item.penEvents, 100_000) } : {}),
    ...(bounded(item.penFrames, 100_000) != null ? { penFrames: bounded(item.penFrames, 100_000) } : {}),
    ...(bounded(item.penStalls, 100_000) != null ? { penStalls: bounded(item.penStalls, 100_000) } : {}),
    ...(bounded(item.longTaskCount, 100_000) != null ? { longTaskCount: bounded(item.longTaskCount, 100_000) } : {}),
    ...(Number.isFinite(item.workStartMonotonicMs) && Number(item.workStartMonotonicMs) >= 0
      ? { workStartMonotonicMs: Math.min(86_400_000, Math.round(Number(item.workStartMonotonicMs) * 10) / 10) } : {}),
    ...(optionalMonotonicTime(item.qualityStartMonotonicMs) != null
      ? { qualityStartMonotonicMs: optionalMonotonicTime(item.qualityStartMonotonicMs) } : {}),
    ...(optionalMonotonicTime(item.qualityReadyMonotonicMs) != null
      ? { qualityReadyMonotonicMs: optionalMonotonicTime(item.qualityReadyMonotonicMs) } : {}),
  };
}

function normalizeAndroidPdfCanvasBoundsSample(value: unknown): AndroidPdfCanvasBoundsSample | null {
  if (!value || typeof value !== 'object') return null;
  const item = value as Partial<AndroidPdfCanvasBoundsSample>;
  if (!Array.isArray(item.pages) || !Number.isFinite(item.monotonicMs) || Number(item.monotonicMs) < 0) return null;
  const pages = item.pages.slice(0, 4).flatMap((candidate): AndroidPdfCanvasBoundsPageSample[] => {
    if (!candidate || typeof candidate !== 'object') return [];
    const page = candidate as Partial<AndroidPdfCanvasBoundsPageSample>;
    const geometry = normalizePdfCanvasBoundsGeometry(page.geometry);
    if (!Number.isInteger(page.pageNumber) || Number(page.pageNumber) < 1 || !geometry) return [];
    return [{ pageNumber: Math.min(1_000_000, Math.floor(Number(page.pageNumber))), geometry }];
  });
  if (!pages.length) return null;
  return {
    occurredAt: typeof item.occurredAt === 'string' && /^\d{4}-\d\d-\d\dT/.test(item.occurredAt)
      ? item.occurredAt : new Date().toISOString(),
    monotonicMs: Math.min(86_400_000, Math.round(Number(item.monotonicMs) * 10) / 10),
    ...(Number.isFinite(item.captureDurationMs) && Number(item.captureDurationMs) >= 0
      ? { captureDurationMs: Math.min(10_000, Math.round(Number(item.captureDurationMs) * 10) / 10) } : {}),
    pages,
  };
}

function readStoredAndroidPdfPageRenderEvents(): AndroidPdfPageRenderEvent[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(ANDROID_PDF_PAGE_RENDER_DIAGNOSTICS_KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item) => {
      const event = normalizeAndroidPdfPageRenderEvent(item);
      return event ? [event] : [];
    }).slice(-MAX_ANDROID_PAGE_RENDER_EVENTS);
  } catch {
    return [];
  }
}

function readStoredAndroidPdfCanvasBoundsSamples(): AndroidPdfCanvasBoundsSample[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(ANDROID_PDF_CANVAS_BOUNDS_DIAGNOSTICS_KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item) => {
      const sample = normalizeAndroidPdfCanvasBoundsSample(item);
      return sample ? [sample] : [];
    }).slice(-MAX_ANDROID_PDF_CANVAS_BOUNDS_SAMPLES);
  } catch {
    return [];
  }
}

let pendingAndroidPageRenderEvents: AndroidPdfPageRenderEvent[] = [];
let androidPageRenderFlushTimer: ReturnType<typeof setTimeout> | null = null;
let pendingAndroidPdfCanvasBoundsSamples: AndroidPdfCanvasBoundsSample[] = [];
let androidPdfCanvasBoundsFlushTimer: ReturnType<typeof setTimeout> | null = null;

function cancelAndroidPdfPageRenderFlush() {
  if (androidPageRenderFlushTimer !== null) clearTimeout(androidPageRenderFlushTimer);
  androidPageRenderFlushTimer = null;
}

function scheduleAndroidPdfPageRenderFlush(delayMs: number) {
  if (androidPageRenderFlushTimer !== null || isAppScrollRenderHeld()) return;
  androidPageRenderFlushTimer = setTimeout(() => {
    androidPageRenderFlushTimer = null;
    if (isAppScrollRenderHeld()) return;
    flushAndroidPdfPageRenderEvents();
  }, delayMs);
}

subscribeAppRenderHolds(() => {
  if (isAppScrollRenderHeld()) {
    cancelAndroidPdfPageRenderFlush();
    return;
  }
  if (pendingAndroidPageRenderEvents.length) {
    scheduleAndroidPdfPageRenderFlush(ANDROID_PAGE_RENDER_IDLE_FLUSH_DELAY_MS);
  }
});

function flushAndroidPdfPageRenderEvents() {
  cancelAndroidPdfPageRenderFlush();
  if (!pendingAndroidPageRenderEvents.length) return;
  const pending = pendingAndroidPageRenderEvents;
  pendingAndroidPageRenderEvents = [];
  try {
    const events = [...readStoredAndroidPdfPageRenderEvents(), ...pending].slice(-MAX_ANDROID_PAGE_RENDER_EVENTS);
    localStorage.setItem(ANDROID_PDF_PAGE_RENDER_DIAGNOSTICS_KEY, JSON.stringify(events));
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // Diagnostics are optional and must never block PDF rendering.
  }
}

export function flushAndroidPdfCanvasBoundsSamples() {
  if (androidPdfCanvasBoundsFlushTimer !== null) clearTimeout(androidPdfCanvasBoundsFlushTimer);
  androidPdfCanvasBoundsFlushTimer = null;
  if (!pendingAndroidPdfCanvasBoundsSamples.length) return;
  const pending = pendingAndroidPdfCanvasBoundsSamples;
  pendingAndroidPdfCanvasBoundsSamples = [];
  try {
    const samples = [...readStoredAndroidPdfCanvasBoundsSamples(), ...pending]
      .slice(-MAX_ANDROID_PDF_CANVAS_BOUNDS_SAMPLES);
    localStorage.setItem(ANDROID_PDF_CANVAS_BOUNDS_DIAGNOSTICS_KEY, JSON.stringify(samples));
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // Optional geometry traces must not affect PDF rendering or saved documents.
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flushAndroidPdfPageRenderEvents);
  window.addEventListener('pagehide', flushAndroidPdfCanvasBoundsSamples);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushAndroidPdfPageRenderEvents();
      flushAndroidPdfCanvasBoundsSamples();
    }
  });
}

export function readAndroidPdfPageRenderEvents(): AndroidPdfPageRenderEvent[] {
  if (isAppScrollRenderHeld()) {
    return [...readStoredAndroidPdfPageRenderEvents(), ...pendingAndroidPageRenderEvents]
      .slice(-MAX_ANDROID_PAGE_RENDER_EVENTS);
  }
  flushAndroidPdfPageRenderEvents();
  return readStoredAndroidPdfPageRenderEvents();
}

export function readAndroidPdfCanvasBoundsSamples(): AndroidPdfCanvasBoundsSample[] {
  flushAndroidPdfCanvasBoundsSamples();
  return readStoredAndroidPdfCanvasBoundsSamples();
}

export function recordAndroidPdfCanvasBoundsSample(
  sample: Omit<AndroidPdfCanvasBoundsSample, 'occurredAt' | 'monotonicMs'>
    & Partial<Pick<AndroidPdfCanvasBoundsSample, 'occurredAt' | 'monotonicMs'>>,
) {
  if (!isAndroidTauriRuntime()) return;
  try {
    const normalized = normalizeAndroidPdfCanvasBoundsSample({
      ...sample,
      occurredAt: sample.occurredAt ?? new Date().toISOString(),
      monotonicMs: sample.monotonicMs ?? performance.now(),
    });
    if (!normalized) return;
    pendingAndroidPdfCanvasBoundsSamples.push(normalized);
    if (pendingAndroidPdfCanvasBoundsSamples.length > MAX_ANDROID_PDF_CANVAS_BOUNDS_SAMPLES) {
      pendingAndroidPdfCanvasBoundsSamples.splice(
        0,
        pendingAndroidPdfCanvasBoundsSamples.length - MAX_ANDROID_PDF_CANVAS_BOUNDS_SAMPLES,
      );
    }
  } catch {
    // Diagnostics are optional and must never block PDF rendering.
  }
}

export function clearAndroidPdfCanvasBoundsSamples() {
  pendingAndroidPdfCanvasBoundsSamples = [];
  if (androidPdfCanvasBoundsFlushTimer !== null) clearTimeout(androidPdfCanvasBoundsFlushTimer);
  androidPdfCanvasBoundsFlushTimer = null;
  try {
    localStorage.removeItem(ANDROID_PDF_CANVAS_BOUNDS_DIAGNOSTICS_KEY);
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // Clearing optional geometry diagnostics must not affect PDF use.
  }
}

const crossRuntimeCanvasPhases: readonly AndroidPdfPageRenderPhase[] = [
  'page-canvas-mounted', 'canvas-cleared', 'preview-painted', 'render-complete',
];
const androidBrowserTracePhases: readonly AndroidPdfPageRenderPhase[] = [
  'page-slot-commit', 'blank-placeholder', 'placeholder-painted',
  'preview-read', 'preview-decoded', 'preview-decode-failed',
];

export function recordAndroidPdfPageRenderEvent(
  event: Omit<AndroidPdfPageRenderEvent, 'occurredAt' | 'monotonicMs'>,
) {
  if (!isAndroidTauriRuntime() && !crossRuntimeCanvasPhases.includes(event.phase)
    && !(isAndroidDeviceRuntime() && androidBrowserTracePhases.includes(event.phase))) return;
  try {
    const normalized = normalizeAndroidPdfPageRenderEvent({
      ...event,
      occurredAt: new Date().toISOString(),
      monotonicMs: performance.now(),
    });
    if (!normalized) return;
    pendingAndroidPageRenderEvents.push(normalized);
    if (pendingAndroidPageRenderEvents.length > MAX_ANDROID_PAGE_RENDER_EVENTS) {
      pendingAndroidPageRenderEvents.splice(0, pendingAndroidPageRenderEvents.length - MAX_ANDROID_PAGE_RENDER_EVENTS);
    }
    scheduleAndroidPdfPageRenderFlush(ANDROID_PAGE_RENDER_FLUSH_DELAY_MS);
  } catch {
    // Page diagnostics are optional and must never block PDF rendering.
  }
}

export function clearAndroidPdfPageRenderEvents() {
  pendingAndroidPageRenderEvents = [];
  fastScrollDrawImageMetrics = { count: 0, totalMs: 0, maxMs: 0 };
  androidPdfQualityRecoveryProbes.clear();
  androidPdfQualityReadyAt.clear();
  if (androidPageRenderFlushTimer !== null) clearTimeout(androidPageRenderFlushTimer);
  androidPageRenderFlushTimer = null;
  try {
    localStorage.removeItem(ANDROID_PDF_PAGE_RENDER_DIAGNOSTICS_KEY);
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(CHANGE_EVENT));
  } catch {
    // Clearing optional diagnostics must not affect PDF use.
  }
}

export function recordPdfImportFailure(error: unknown, source: 'library-import' | 'isolated-test' | 'workspace-open', runtime: PdfRuntimeInfo) {
  const errorName = error && typeof error === 'object' && 'name' in error && typeof error.name === 'string'
    ? error.name.slice(0, 60)
    : 'Error';
  const message = error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
    ? error.message
    : '';
  const hasToHexFailure = /toHex\s+is not a function|toHex.*undefined/i.test(message);
  const compatibilityFailure = /PDF_TOHEX_COMPATIBILITY_UNAVAILABLE/.test(message);
  // The only unguarded toHex call in PDF.js import processing formats
  // calculateMD5's Uint8Array fingerprint; color preferences never enter it.
  const pdfjsFingerprintCallsite = hasToHexFailure || compatibilityFailure;
  const code = pdfjsFingerprintCallsite ? 'pdfjs-fingerprint-tohex-unavailable' : 'pdf-import-failed';
  const valueType = pdfjsFingerprintCallsite ? 'Uint8Array PDF fingerprint bytes' : undefined;

  recordPdfRuntimeEvent({
    source,
    outcome: 'error',
    code,
    errorName,
    ...(valueType ? { valueType } : {}),
    runtime,
  });
  globalThis.console?.warn?.('[Abu El Wafa Studio] Local PDF import diagnostic', {
    source,
    code,
    errorName,
    ...(valueType ? { valueType } : {}),
    runtime,
  });
}

export function recordPdfRenderFailure(error: unknown, runtime: PdfRuntimeInfo) {
  const errorName = error && typeof error === 'object' && 'name' in error && typeof error.name === 'string'
    ? error.name.slice(0, 60)
    : 'Error';
  const message = error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
    ? error.message
    : '';
  const missingMapApi = /getOrInsertComputed\s+is not a function|PDF_MAP_GET_OR_INSERT_COMPUTED_COMPATIBILITY_UNAVAILABLE/i.test(message);
  const code = missingMapApi ? 'pdfjs-map-get-or-insert-computed-unavailable' : 'pdf-page-render-failed';
  const valueType = missingMapApi ? 'Map PDF.js cache' : undefined;

  recordPdfRuntimeEvent({
    source: 'page-render',
    outcome: 'error',
    code,
    errorName,
    ...(valueType ? { valueType } : {}),
    runtime,
  });
  globalThis.console?.warn?.('[Abu El Wafa Studio] Local PDF page-render diagnostic', {
    source: 'page-render',
    code,
    errorName,
    ...(valueType ? { valueType } : {}),
    runtime,
  });
}

export function subscribePdfRuntimeDiagnostics(listener: () => void) {
  window.addEventListener(CHANGE_EVENT, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(CHANGE_EVENT, listener);
    window.removeEventListener('storage', listener);
  };
}

export function pdfRuntimeReport(runtime: PdfRuntimeInfo, performanceSnapshot?: PdfRuntimeReportPerformance) {
  const pageCanvasLifecyclePhases = new Set<AndroidPdfPageRenderPhase>([
    'page-canvas-mounted', 'canvas-cleared', 'preview-painted', 'render-complete',
  ]);
  const allPageRenderEvents = readAndroidPdfPageRenderEvents();
  return {
    format: 'abu-el-wafa-pdf-runtime-diagnostics',
    version: performanceSnapshot ? 9 : 2,
    exportedAt: new Date().toISOString(),
    dataPolicy: 'Local report only. No filenames, document IDs, PDF content, raw stored colors, pointer IDs, or touch coordinates are included. Version 9 adds bounded Android frame samples with numeric scroll offsets, motion phase, render queue counts, and task durations; version 8 adds cross-runtime page-canvas lifecycle times and viewport bounds; version 7 adds scroll-to-full-quality recovery timing; version 6 added bounded page/canvas bounds and CSS clipping geometry samples.',
    runtime,
    ...(performanceSnapshot ? { performance: performanceSnapshot } : {}),
    events: readPdfRuntimeEvents(),
    pageCanvasLifecycle: allPageRenderEvents.filter((event) => pageCanvasLifecyclePhases.has(event.phase)),
    ...(runtime.appRuntime === 'tauri-android'
      ? {
        androidPageRenders: allPageRenderEvents,
        androidCanvasBounds: readAndroidPdfCanvasBoundsSamples(),
        androidPdfMotionFrameTraces: readAndroidPdfMotionFrameTraces(),
      }
      : {}),
  };
}

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { withTimeout } from '@/lib/with-timeout';
import { friendlyPdfError, getPdfRuntimeInfo, type PDFDocumentProxy } from '@/lib/pdf';
import { registerPdfCacheInvalidator } from '@/lib/pdf-cache-events';
import { quantizePdfRasterScale } from '@/lib/pdf-raster-scale';
import {
  pdfPageQuadFromBoundingRect, pdfTileScaleForZoom, planVisiblePdfTiles, visiblePdfCanvasRect,
  type PdfPageQuad, type PdfVisibleTile,
} from '@/lib/pdf-viewport-tiles';
import {
  ANDROID_MOTION_PREVIEW_MAX_WIDTH, androidMotionPreviewScale, previewRenderPriority,
  settledPreviewRenderPriority, shouldGeneratePdfQuickPreview,
} from '@/lib/scroll-render-window';
import { SCROLL_SETTLE_IDLE_MS, deferredRenderDelay, installScrollActivityListener, scrollIdleFor, shouldDeferVisiblePageRaster, shouldUseRenderedPageCache } from '@/lib/scroll-settle';
import {
  cachePdfPreview, cachePdfRaster, cachePdfTile, currentPdfCacheGeneration, fullPdfImageKey,
  getCachedPdfPreview, getCachedPdfRaster, getCachedPdfTile, getPdfImageCacheBudgetBytes,
  invalidatePdfImageCache, pdfTileImageKey, previewPdfImageKey,
  retainPdfImageCacheKey, setPdfImageCacheMaximumBytes,
  subscribePdfCacheInvalidation,
} from '@/lib/pdf-render-cache';
import {
  PDF_DISK_PREVIEW_MAX_WIDTH, pdfPreviewDiskKey, persistPdfPreviewCanvas, readPdfPreviewDiskEntry,
} from '@/lib/pdf-preview-storage';
import {
  PDF_QUALITY_PREVIEW_MAX_PIXELS, PDF_QUALITY_PREVIEW_MAX_WIDTH,
  persistPdfQualityPreviewCanvas, readPdfQualityPreviewDiskEntry,
} from '@/lib/pdf-quality-preview-storage';
import {
  isAppFastScrollActive, isAppInteractionRenderHeld, isAppPinchZoomActive,
  isAppScrollRenderHeld, setAppScrollRenderHold, setAppScrollRenderHoldForSource,
  subscribeAppRenderHolds,
} from '@/lib/app-render-holds';
import { retainAndroidPdfMemoryMonitor } from '@/lib/pdf-memory-monitor';
import { ANDROID_PDF_CACHE_MAX_BYTES } from '@/lib/pdf-memory-budget';
import {
  isAndroidTauriRuntime, noteAndroidPdfFullQualityReady, recordAndroidPdfPageRenderEvent,
  isAndroidPdfMotionFrameTraceCaptureArmed, recordAndroidPdfFastScrollDrawImage,
  recordAndroidPdfFrameWork, recordPdfRenderFailure, type AndroidPdfPageCancellationReason,
} from '@/lib/pdf-runtime-diagnostics';
import { recordPdfRenderDuration } from '@/lib/pdf-render-pressure';
import { joinPdfRenderFlight, type PdfRenderFlight } from '@/lib/pdf-render-inflight';
import {
  ANDROID_FAST_SCROLL_PREVIEW_ONLY_KEY, readAndroidFastScrollPreviewOnlyExperiment,
} from '@/lib/pdf-motion-experiment';
import {
  schedulePdfRenderContinuation, shouldPauseFastScrollExperimentRaster, shouldPausePdfRender,
  shouldPreemptPdfRenderForVisiblePage, shouldThrottleSettledFullRasterStart,
  type PdfRenderKind,
} from '@/lib/pdf-render-scheduling';
import {
  androidPdfRasterPixelLimit, shouldUseAndroidLandscapeFullPageRaster,
} from '@/lib/android-landscape-raster-policy';

const MAX_DPR = isAndroidTauriRuntime() ? 2.5 : 2;
const MAX_PIXELS = 6_000_000; // bounded backing store per page; several pages may be live
const ANDROID_MAX_PIXELS = 6_000_000;
const MAX_BITMAP_CACHE_BYTES = 384 * 1024 * 1024;
const ANDROID_MAX_BITMAP_CACHE_BYTES = ANDROID_PDF_CACHE_MAX_BYTES;
const TILE_PREFETCH_STEP_TIMEOUT_MS = 20_000;
// Keep pinch zoom visually immediate through CSS layout, but wait for a real
// pause before starting another expensive PDF raster on Android WebView.
const ANDROID_SCALE_RENDER_SETTLE_MS = 220;
// Keep Android to one PDF.js task at a time; desktop retains two render slots.
// A page that never finishes would hold one of the few global render slots forever and
// block every other page and file, so each step gives up and frees its slot.
const PAGE_STEP_TIMEOUT_MS = 45_000;
const PREVIEW_STEP_TIMEOUT_MS = 15_000;
const PAGE_TIMEOUT_MESSAGE = 'انتهت مهلة عرض الصفحة. أعد المحاولة أو حرّك الصفحة.';
const MAX_CONCURRENT = typeof window !== 'undefined' && isAndroidTauriRuntime() ? 1 : 2;
// Full rasters and small previews share one memory-aware LRU budget.
const THUMB_MAX_WIDTH = 320;
const PIXEL_DIAGNOSTIC_SIZE = 48;
/** Set the local experiment flag and reload to run the reversible Android trial. */
export { ANDROID_FAST_SCROLL_PREVIEW_ONLY_KEY };
const ANDROID_FAST_SCROLL_PREVIEW_ONLY_EXPERIMENT = readAndroidFastScrollPreviewOnlyExperiment();
let settledFullRasterStartFramePending = false;

export function isAndroidFastScrollPreviewOnlyExperimentEnabled() {
  return isAndroidTauriRuntime() && ANDROID_FAST_SCROLL_PREVIEW_ONLY_EXPERIMENT;
}

function isFastScrollPreviewOnlyActive(androidRuntime = isAndroidTauriRuntime()) {
  return shouldPauseFastScrollExperimentRaster(
    ANDROID_FAST_SCROLL_PREVIEW_ONLY_EXPERIMENT,
    androidRuntime,
    isAppFastScrollActive(),
    true,
  );
}

function drawVisiblePdfImage(
  context: CanvasRenderingContext2D,
  source: CanvasImageSource,
  dx: number,
  dy: number,
  dWidth?: number,
  dHeight?: number,
) {
  const traceMeasure = isAndroidTauriRuntime() && isAndroidPdfMotionFrameTraceCaptureArmed();
  const fastMeasure = isAndroidTauriRuntime() && isAppFastScrollActive();
  const startedAt = traceMeasure || fastMeasure ? performance.now() : 0;
  try {
    if (dWidth != null && dHeight != null) context.drawImage(source, dx, dy, dWidth, dHeight);
    else context.drawImage(source, dx, dy);
  } finally {
    if (traceMeasure || fastMeasure) {
      const durationMs = performance.now() - startedAt;
      if (traceMeasure) recordAndroidPdfFrameWork('draw-image', durationMs);
      if (fastMeasure) recordAndroidPdfFastScrollDrawImage(durationMs);
    }
  }
}

export type PdfPageSizeOptions = {
  waitForLayout?: boolean;
  allowDuringMotion?: boolean;
  signal?: AbortSignal;
};
const livePdfCanvases = new Set<HTMLCanvasElement>();
const indexedPreviewFlights = new Set<string>();

type PdfTileView = {
  key: string;
  image: CanvasImageSource;
  width: number;
  height: number;
  pageX: number;
  pageY: number;
  pageWidth: number;
  pageHeight: number;
  scaleX: number;
  scaleY: number;
};

function PdfTileCanvas({ tile, scaleX, scaleY }: {
  tile: PdfTileView; scaleX: number; scaleY: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    livePdfCanvases.add(canvas);
    return () => { livePdfCanvases.delete(canvas); };
  }, []);
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context || !tile.width || !tile.height) return;
    try {
      context.clearRect(0, 0, canvas.width, canvas.height);
      drawVisiblePdfImage(context, tile.image, 0, 0, canvas.width, canvas.height);
    } catch {
      // A cache trim can release a source image between lookup and React commit.
    }
  }, [tile.image, tile.width, tile.height]);
  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      width={tile.width}
      height={tile.height}
      className="pointer-events-none absolute z-[1]"
      style={{
        left: tile.pageX * scaleX,
        top: tile.pageY * scaleY,
        width: tile.pageWidth * scaleX,
        height: tile.pageHeight * scaleY,
      }}
    />
  );
}

function getVisibleRectInPdfCanvas(canvas: HTMLCanvasElement, rotation: number) {
  const scroll = canvas.closest<HTMLElement>('[data-testid="workspace-scroll"]');
  const canvasRect = canvas.getBoundingClientRect();
  const viewportRect = scroll
    ? (() => {
      const rect = scroll.getBoundingClientRect();
      const left = rect.left + scroll.clientLeft;
      const top = rect.top + scroll.clientTop;
      return { left, top, right: left + scroll.clientWidth, bottom: top + scroll.clientHeight };
    })()
    : { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };
  const quadCanvas = canvas as HTMLCanvasElement & {
    getBoxQuads?: () => Array<PdfPageQuad>;
  };
  let quad: PdfPageQuad | undefined;
  try { quad = quadCanvas.getBoxQuads?.()[0]; } catch { /* Some WebViews reject geometry queries. */ }
  quad ??= pdfPageQuadFromBoundingRect({
    rect: {
      left: canvasRect.left,
      top: canvasRect.top,
      right: canvasRect.right,
      bottom: canvasRect.bottom,
    },
    localWidth: canvas.clientWidth,
    localHeight: canvas.clientHeight,
    rotation,
  });
  return visiblePdfCanvasRect({
    quad,
    viewport: viewportRect,
    localWidth: canvas.clientWidth,
    localHeight: canvas.clientHeight,
  });
}

/** Estimate only the visible PDF canvas backing stores; it excludes PDF.js and GPU allocations. */
export function getPdfLiveCanvasBytes(): number {
  let bytes = 0;
  for (const canvas of livePdfCanvases) bytes += canvas.width * canvas.height * 4;
  return bytes;
}

/** Store only an aggregate shade ratio; never retain sampled PDF pixels. */
function sampleNonWhitePixelRatio(source: HTMLCanvasElement): number | undefined {
  const sample = document.createElement('canvas');
  sample.width = PIXEL_DIAGNOSTIC_SIZE;
  sample.height = PIXEL_DIAGNOSTIC_SIZE;
  try {
    const context = sample.getContext('2d', { willReadFrequently: true });
    if (!context || !source.width || !source.height) return undefined;
    context.fillStyle = '#fff';
    context.fillRect(0, 0, PIXEL_DIAGNOSTIC_SIZE, PIXEL_DIAGNOSTIC_SIZE);
    context.drawImage(source, 0, 0, PIXEL_DIAGNOSTIC_SIZE, PIXEL_DIAGNOSTIC_SIZE);
    const { data } = context.getImageData(0, 0, PIXEL_DIAGNOSTIC_SIZE, PIXEL_DIAGNOSTIC_SIZE);
    let nonWhite = 0;
    for (let index = 0; index < data.length; index += 4) {
      if (data[index + 3] > 16 && (data[index] < 248 || data[index + 1] < 248 || data[index + 2] < 248)) nonWhite++;
    }
    return Math.round(nonWhite / (PIXEL_DIAGNOSTIC_SIZE * PIXEL_DIAGNOSTIC_SIZE) * 1000) / 1000;
  } catch {
    return undefined;
  } finally {
    sample.width = 0;
    sample.height = 0;
  }
}

type RenderJob = {
  priority: () => number;
  kind: PdfRenderKind;
  fullRaster: boolean;
  sequence: number;
  cancelled: boolean;
  start: () => void;
  cancel: () => void;
};
type ActivePageRender = {
  priority: () => number;
  kind: PdfRenderKind;
  fullRaster: boolean;
  cancelForHold: () => void;
  cancelForPriority?: () => void;
};
let active = 0;
const queue: RenderJob[] = [];
const activePageRenders = new Set<ActivePageRender>();
let queueSequence = 0;
let queueDraining = false;
let queueDrainRequested = false;
function pauseRenderJob(priority: number, kind: PdfRenderKind, fullRaster: boolean, androidRuntime: boolean) {
  return shouldPausePdfRender(priority, androidRuntime, kind)
    || shouldPauseFastScrollExperimentRaster(
      ANDROID_FAST_SCROLL_PREVIEW_ONLY_EXPERIMENT,
      androidRuntime,
      isAppFastScrollActive(),
      fullRaster,
    );
}

export function getPdfRenderQueueSnapshot() {
  const activeKinds = [...activePageRenders].map((task) => task.kind);
  const queuedKinds = queue.filter((job) => !job.cancelled).map((job) => job.kind);
  const count = (kinds: PdfRenderKind[], predicate: (kind: PdfRenderKind) => boolean) =>
    kinds.filter(predicate).length;
  const isPreview = (kind: PdfRenderKind) =>
    kind === 'preview' || kind === 'motion-preview' || kind === 'page-jump';
  return {
    activeRenderSlots: active,
    activePdfjsTasks: activeKinds.length,
    queuedRenderJobs: queuedKinds.length,
    activeFullRenders: count(activeKinds, (kind) => kind === 'full'),
    activePreviewRenders: count(activeKinds, isPreview),
    activeTileRenders: count(activeKinds, (kind) => kind === 'tile'),
    queuedFullRenders: count(queuedKinds, (kind) => kind === 'full'),
    queuedPreviewRenders: count(queuedKinds, isPreview),
    queuedTileRenders: count(queuedKinds, (kind) => kind === 'tile'),
  };
}
/** Full rasters at this priority are offscreen prefetch; previews use distinct motion rules. */
export function setPdfRenderHold(hold: boolean, fast?: boolean) {
  setAppScrollRenderHold(hold, fast);
}
export function setPdfRenderHoldForSource(hold: boolean, fast: boolean | undefined, sourceId: string) {
  setAppScrollRenderHoldForSource(sourceId, hold, fast);
}

function drainQueue() {
  if (queueDraining) {
    queueDrainRequested = true;
    return;
  }
  queueDraining = true;
  try {
    do {
      queueDrainRequested = false;
      const androidRuntime = isAndroidTauriRuntime();
      if (androidRuntime) {
        const scrollHeld = isAppScrollRenderHeld();
        const visibleFullRasterWaiting = !scrollHeld && queue.some((job) => !job.cancelled
          && job.kind === 'full'
          && job.priority() === 0
          && !shouldPausePdfRender(job.priority(), androidRuntime, job.kind));
        const urgentPreviewWaiting = scrollHeld
          ? queue.find((job) => !job.cancelled
            && (job.kind === 'motion-preview' || job.kind === 'page-jump')
            && job.priority() === 0
            && !pauseRenderJob(job.priority(), job.kind, job.fullRaster, androidRuntime))
          : undefined;
        if (visibleFullRasterWaiting || urgentPreviewWaiting) {
          for (const render of activePageRenders) {
            if (!render.cancelForPriority) continue;
            const activeRender = { kind: render.kind, priority: render.priority() };
            const preemptForFullRaster = visibleFullRasterWaiting
              && shouldPreemptPdfRenderForVisiblePage(
                activeRender,
                { kind: 'full', priority: 0 },
              );
            const preemptForTargetPreview = urgentPreviewWaiting
              && shouldPreemptPdfRenderForVisiblePage(
                activeRender,
                { kind: urgentPreviewWaiting.kind, priority: urgentPreviewWaiting.priority() },
              );
            if (preemptForFullRaster || preemptForTargetPreview) {
              render.cancelForPriority();
            }
          }
        }
      }
      for (const render of activePageRenders) {
        if (pauseRenderJob(render.priority(), render.kind, render.fullRaster, androidRuntime)) render.cancelForHold();
      }
      // Android drag/fling holds cancel queued rasters and previews. A direct
      // jump may finish its current page; other new page work waits for settle.
      if (isAppScrollRenderHeld()) {
        for (const job of [...queue]) {
          if (pauseRenderJob(job.priority(), job.kind, job.fullRaster, androidRuntime)) job.cancel();
        }
      }
      queue.sort((left, right) => left.priority() - right.priority() || left.sequence - right.sequence);
      while (active < MAX_CONCURRENT && queue.length) {
        const nextIndex = queue.findIndex((job) => !job.cancelled
          && !pauseRenderJob(job.priority(), job.kind, job.fullRaster, androidRuntime));
        if (nextIndex < 0) break;
        const next = queue[nextIndex]!;
        const throttleVisibleRaster = androidRuntime
          && ANDROID_FAST_SCROLL_PREVIEW_ONLY_EXPERIMENT
          && next.fullRaster
          && next.priority() <= 1
          && !isAppScrollRenderHeld();
        if (shouldThrottleSettledFullRasterStart({
          experimentEnabled: ANDROID_FAST_SCROLL_PREVIEW_ONLY_EXPERIMENT,
          androidRuntime,
          scrollHeld: isAppScrollRenderHeld(),
          fullRaster: next.fullRaster,
          priority: next.priority(),
          frameGatePending: settledFullRasterStartFramePending,
        })) break;
        const job = queue.splice(nextIndex, 1)[0]!;
        job.start();
        if (throttleVisibleRaster) {
          settledFullRasterStartFramePending = true;
          window.requestAnimationFrame(() => {
            settledFullRasterStartFramePending = false;
            drainQueue();
          });
          break;
        }
      }
    } while (queueDrainRequested);
  } finally {
    queueDraining = false;
  }
}

subscribeAppRenderHolds(drainQueue);

function acquire(
  priority: () => number,
  signal: AbortSignal,
  onScrollHoldCancel?: () => void,
  kind: PdfRenderKind = 'full',
  fullRaster = false,
): Promise<() => void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('PDF rendering was cancelled', 'AbortError'));
      return;
    }
    const sequence = queueSequence++;
    const job: RenderJob = {
      priority,
      kind,
      fullRaster,
      sequence,
      cancelled: false,
      start: () => {
        if (signal.aborted) { job.cancel(); return; }
        signal.removeEventListener('abort', job.cancel);
        active++;
        let done = false;
        resolve(() => {
          if (done) return;
          done = true;
          active--;
          drainQueue();
        });
      },
      cancel: () => {
        if (job.cancelled) return;
        job.cancelled = true;
        // A scroll hold may remove a waiting render from the queue before it
        // ever becomes an ActivePageRender. Mark that work for retry when the
        // hold ends; component cleanup must not schedule a replacement.
        if (!signal.aborted && isAppScrollRenderHeld()
          && pauseRenderJob(priority(), kind, fullRaster, isAndroidTauriRuntime())) {
          onScrollHoldCancel?.();
        }
        const index = queue.indexOf(job);
        if (index >= 0) queue.splice(index, 1);
        signal.removeEventListener('abort', job.cancel);
        reject(new DOMException('PDF rendering was cancelled', 'AbortError'));
        drainQueue();
      },
    };
    signal.addEventListener('abort', job.cancel, { once: true });
    const routeThroughExperimentQueue = ANDROID_FAST_SCROLL_PREVIEW_ONLY_EXPERIMENT && fullRaster;
    if (active < MAX_CONCURRENT
      && !routeThroughExperimentQueue
      && !pauseRenderJob(priority(), kind, fullRaster, isAndroidTauriRuntime())) job.start();
    else {
      queue.push(job);
      queue.sort((a, b) => a.priority() - b.priority() || a.sequence - b.sequence);
      drainQueue();
    }
  });
}

/** Whole-page preview work shares the reader queue and yields to touch input. */
export async function renderAndroidIndexedPdfPreview(input: {
  pdf: PDFDocumentProxy;
  docId: string;
  contentVersion: string;
  pageNumber: number;
  rotation: number;
  signal: AbortSignal;
  qualityPreview?: boolean;
}): Promise<boolean> {
  const { pdf, docId, contentVersion, pageNumber, rotation, signal, qualityPreview = false } = input;
  if (!isAndroidTauriRuntime() || signal.aborted || !Number.isInteger(pageNumber)
    || pageNumber < 1 || pageNumber > pdf.numPages) return false;

  const generation = currentPdfCacheGeneration(docId);
  const targetMaxWidth = qualityPreview ? PDF_QUALITY_PREVIEW_MAX_WIDTH : PDF_DISK_PREVIEW_MAX_WIDTH;
  const key = previewPdfImageKey({
    docId, generation, contentVersion, pageNumber, rotation, previewSize: targetMaxWidth,
  });
  const hasStoredVersion = async () => qualityPreview
    ? !!(await readPdfQualityPreviewDiskEntry(docId, contentVersion, pageNumber, rotation))
    : !!(await readPdfPreviewDiskEntry(docId, contentVersion, pageNumber, rotation));
  if (await hasStoredVersion()) return true;
  const cachedPreview = getCachedPdfPreview(key);
  if (cachedPreview && (!qualityPreview || cachedPreview.width >= targetMaxWidth)) {
    const snapshot = document.createElement('canvas');
    const ratio = Math.min(1, targetMaxWidth / Math.max(1, cachedPreview.width));
    snapshot.width = Math.max(1, Math.round(cachedPreview.width * ratio));
    snapshot.height = Math.max(1, Math.round(cachedPreview.height * ratio));
    try {
      const context = snapshot.getContext('2d');
      if (!context) return false;
      context.drawImage(cachedPreview.image, 0, 0, snapshot.width, snapshot.height);
      const smallSaved = await persistPdfPreviewCanvas({
        docId,
        contentVersion,
        pageNumber,
        rotation,
        source: snapshot,
        baseWidth: cachedPreview.baseWidth,
        baseHeight: cachedPreview.baseHeight,
      });
      if (!qualityPreview) return smallSaved;
      return await persistPdfQualityPreviewCanvas({
        docId,
        contentVersion,
        pageNumber,
        rotation,
        source: snapshot,
        baseWidth: cachedPreview.baseWidth,
        baseHeight: cachedPreview.baseHeight,
      });
    } finally {
      snapshot.width = 0;
      snapshot.height = 0;
    }
  }
  if (signal.aborted) return false;
  const flightKey = pdfPreviewDiskKey(
    docId, contentVersion, pageNumber, rotation, qualityPreview ? PDF_QUALITY_PREVIEW_MAX_WIDTH : PDF_DISK_PREVIEW_MAX_WIDTH,
  );
  if (indexedPreviewFlights.has(flightKey)) return false;
  indexedPreviewFlights.add(flightKey);

  const canvas = document.createElement('canvas');
  let page: Awaited<ReturnType<PDFDocumentProxy['getPage']>> | null = null;
  let task: ReturnType<Awaited<ReturnType<PDFDocumentProxy['getPage']>>['render']> | null = null;
  let release: (() => void) | null = null;
  let activeTask: ActivePageRender | null = null;
  let cancelledForHold = false;
  let cached = false;
  const priority = () => 3;

  try {
    release = await acquire(priority, signal, () => { cancelledForHold = true; }, 'preview');
    if (signal.aborted) return false;
    if (await hasStoredVersion()) return true;
    const cachedAfterQueue = getCachedPdfPreview(key);
    if (cachedAfterQueue && (!qualityPreview || cachedAfterQueue.width >= targetMaxWidth)) {
      const snapshot = document.createElement('canvas');
      const ratio = Math.min(1, targetMaxWidth / Math.max(1, cachedAfterQueue.width));
      snapshot.width = Math.max(1, Math.round(cachedAfterQueue.width * ratio));
      snapshot.height = Math.max(1, Math.round(cachedAfterQueue.height * ratio));
      try {
        const context = snapshot.getContext('2d');
        if (!context) return false;
        context.drawImage(cachedAfterQueue.image, 0, 0, snapshot.width, snapshot.height);
        const smallSaved = await persistPdfPreviewCanvas({
          docId,
          contentVersion,
          pageNumber,
          rotation,
          source: snapshot,
          baseWidth: cachedAfterQueue.baseWidth,
          baseHeight: cachedAfterQueue.baseHeight,
        });
        if (!qualityPreview) return smallSaved;
        return await persistPdfQualityPreviewCanvas({
          docId,
          contentVersion,
          pageNumber,
          rotation,
          source: snapshot,
          baseWidth: cachedAfterQueue.baseWidth,
          baseHeight: cachedAfterQueue.baseHeight,
        });
      } finally {
        snapshot.width = 0;
        snapshot.height = 0;
      }
    }
    if (signal.aborted) return false;
    page = await withTimeout(pdf.getPage(pageNumber), PAGE_STEP_TIMEOUT_MS, PAGE_TIMEOUT_MESSAGE);
    // The page slot applies user rotation with CSS, just like the main PDF
    // raster path; rotating the preview bitmap here would rotate it twice.
    const base = page.getViewport({ scale: 1 });
    const ratio = qualityPreview
      ? Math.min(
        1,
        targetMaxWidth / Math.max(1, base.width),
        Math.sqrt(PDF_QUALITY_PREVIEW_MAX_PIXELS / (base.width * base.height)),
      )
      : Math.min(1, targetMaxWidth / Math.max(1, base.width));
    const viewport = page.getViewport({ scale: ratio });
    canvas.width = Math.max(1, Math.ceil(viewport.width));
    canvas.height = Math.max(1, Math.ceil(viewport.height));
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) return false;

    const renderTask = page.render({ canvas: null, canvasContext: context, viewport, background: '#ffffff' });
    task = renderTask;
    renderTask.onContinue = (continueRendering: () => void) => schedulePdfRenderContinuation(
      continueRendering,
      {
        androidRuntime: true,
        motionActive: isAppScrollRenderHeld() || isAppPinchZoomActive()
          || isAppInteractionRenderHeld() || scrollIdleFor(performance.now()) < SCROLL_SETTLE_IDLE_MS,
        isAborted: () => signal.aborted || cancelledForHold,
        requestFrame: (callback) => { window.requestAnimationFrame(callback); },
        scheduleTask: (callback) => { window.setTimeout(callback, 0); },
      },
    );
    activeTask = {
      priority,
      kind: 'preview',
      fullRaster: false,
      cancelForHold: () => {
        if (cancelledForHold) return;
        cancelledForHold = true;
        try { renderTask.cancel(); } catch { /* Rendering may have completed already. */ }
      },
    };
    activePageRenders.add(activeTask);
    await withTimeout(renderTask.promise, PREVIEW_STEP_TIMEOUT_MS, PAGE_TIMEOUT_MESSAGE, () => renderTask.cancel());
    if (signal.aborted || cancelledForHold || currentPdfCacheGeneration(docId) !== generation) return false;

    activePageRenders.delete(activeTask);
    activeTask = null;
    release?.();
    release = null;
    cached = cachePdfPreview(key, {
      kind: 'preview',
      docId,
      generation,
      pageNumber,
      rotation,
      scale: null,
      dpr: null,
      image: canvas,
      width: canvas.width,
      height: canvas.height,
      baseWidth: base.width,
      baseHeight: base.height,
      bytes: canvas.width * canvas.height * 4,
    });
    const persisted = await persistPdfPreviewCanvas({
      docId,
      contentVersion,
      pageNumber,
      rotation,
      source: canvas,
      baseWidth: base.width,
      baseHeight: base.height,
    });
    if (!qualityPreview) return persisted;
    return await persistPdfQualityPreviewCanvas({
      docId,
      contentVersion,
      pageNumber,
      rotation,
      source: canvas,
      baseWidth: base.width,
      baseHeight: base.height,
    });
  } catch (error) {
    const name = (error as { name?: string })?.name;
    if (!signal.aborted && !cancelledForHold && name !== 'AbortError'
      && name !== 'RenderingCancelledException') {
      recordPdfRenderFailure(error, getPdfRuntimeInfo());
    }
    return false;
  } finally {
    indexedPreviewFlights.delete(flightKey);
    if (activeTask) activePageRenders.delete(activeTask);
    page?.cleanup();
    release?.();
    if (!cached) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}

function storePreview(
  key: string,
  source: HTMLCanvasElement,
  metadata: {
    docId: string;
    generation: string;
    contentVersion: string;
    pageNumber: number;
    rotation: number;
    baseWidth: number;
    baseHeight: number;
  },
  memoryMaxWidth?: number,
) {
  if (!source.width || !source.height) return;
  const previewWidth = memoryMaxWidth
    ?? (isAndroidTauriRuntime() ? PDF_DISK_PREVIEW_MAX_WIDTH : THUMB_MAX_WIDTH);
  const ratio = Math.min(1, previewWidth / source.width);
  const preview = document.createElement('canvas');
  preview.width = Math.max(1, Math.round(source.width * ratio));
  preview.height = Math.max(1, Math.round(source.height * ratio));
  const context = preview.getContext('2d');
  if (!context) {
    preview.width = 0;
    preview.height = 0;
    return;
  }
  context.drawImage(source, 0, 0, preview.width, preview.height);
  cachePdfPreview(key, {
    kind: 'preview',
    ...metadata,
    scale: null,
    dpr: null,
    image: preview,
    width: preview.width,
    height: preview.height,
    bytes: preview.width * preview.height * 4,
  });
  void persistPdfPreviewCanvas({
    docId: metadata.docId,
    contentVersion: metadata.contentVersion,
    pageNumber: metadata.pageNumber,
    rotation: metadata.rotation,
    source,
    baseWidth: metadata.baseWidth,
    baseHeight: metadata.baseHeight,
  });
}

if (typeof window !== 'undefined') {
  setPdfImageCacheMaximumBytes(isAndroidTauriRuntime() ? ANDROID_MAX_BITMAP_CACHE_BYTES : MAX_BITMAP_CACHE_BYTES);
}
registerPdfCacheInvalidator(invalidatePdfImageCache);

/**
 * Renders one page at a bounded resolution. Re-renders are debounced, renders
 * are queued globally, stale tasks are cancelled and page resources released.
 */
export function PdfCanvas({ pdf, docId, contentVersion = docId, pageNumber, scale, rotation = 0, priority = 1, motionPreviewPriority = priority, pageJumpPreview = false, maxDpr = MAX_DPR, landscapePageCache = false, onError, onSize, onRendered, onCanvasRendered }: {
  pdf: PDFDocumentProxy; docId: string; contentVersion?: string; pageNumber: number; scale: number; rotation?: number;
  priority?: number; motionPreviewPriority?: number; pageJumpPreview?: boolean; maxDpr?: number;
  landscapePageCache?: boolean;
  onError: (msg: string) => void;
  onSize?: (page: number, w: number, h: number, options?: PdfPageSizeOptions) => void | Promise<void>;
  onRendered?: (page: number) => void;
  onCanvasRendered?: (page: number, canvas: HTMLCanvasElement) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const androidRuntime = isAndroidTauriRuntime();
  const priorityRef = useRef(priority);
  priorityRef.current = priority;
  const motionPreviewPriorityRef = useRef(motionPreviewPriority);
  motionPreviewPriorityRef.current = motionPreviewPriority;
  const pageJumpPreviewRef = useRef(pageJumpPreview);
  pageJumpPreviewRef.current = pageJumpPreview;
  const lastPage = useRef<number | null>(null);
  const lastDocId = useRef<string | null>(null);
  const lastContentVersion = useRef<string | null>(null);
  const lastScale = useRef<number | null>(null);
  const lastRotation = useRef<number | null>(null);
  const lastCacheRevision = useRef(0);
  const [cacheRevision, setCacheRevision] = useState(0);
  const [busy, setBusy] = useState(true);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const onSizeRef = useRef(onSize);
  onSizeRef.current = onSize;
  const onRenderedRef = useRef(onRendered);
  onRenderedRef.current = onRendered;
  const onCanvasRenderedRef = useRef(onCanvasRendered);
  onCanvasRenderedRef.current = onCanvasRendered;
  const retryAfterHoldRef = useRef(false);
  const pageJumpPreviewRequestRef = useRef<(() => void) | null>(null);
  const motionPreviewRequestRef = useRef<(() => void) | null>(null);
  const previewInFlightRef = useRef<{ key: string; token: object } | null>(null);
  const paintedRasterKeyRef = useRef<string | null>(null);
  const paintedFrameRef = useRef<'empty' | 'preview' | 'raster'>('empty');
  const activePageEffectCancelRef = useRef<(() => void) | null>(null);
  const [renderRetry, setRenderRetry] = useState(0);
  const [tileViews, setTileViews] = useState<PdfTileView[]>([]);
  const tileViewsRef = useRef<PdfTileView[]>([]);
  tileViewsRef.current = tileViews;
  const tileRefreshRef = useRef<(() => void) | null>(null);
  const scaleRef = useRef(scale);
  scaleRef.current = scale;
  const rasterScale = quantizePdfRasterScale(scale);
  const canvasRegion = () => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return {};
    return {
      regionLeft: rect.left,
      regionTop: rect.top,
      regionRight: rect.right,
      regionBottom: rect.bottom,
      regionWidth: rect.width,
      regionHeight: rect.height,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
    };
  };

  useLayoutEffect(() => {
    const canvas = ref.current;
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
    paintedRasterKeyRef.current = null;
    paintedFrameRef.current = 'empty';
    recordAndroidPdfPageRenderEvent({
      pageNumber,
      phase: 'page-canvas-mounted',
      scale: rasterScale,
      devicePixelRatio: window.devicePixelRatio || 1,
      maxDpr,
      priority: priorityRef.current,
      scrollHeld: isAppScrollRenderHeld(),
      ...canvasRegion(),
    });
    return () => {
      activePageEffectCancelRef.current?.();
      recordAndroidPdfPageRenderEvent({
        pageNumber,
        phase: 'canvas-cleared',
        scale: rasterScale,
        devicePixelRatio: window.devicePixelRatio || 1,
        maxDpr,
        priority: priorityRef.current,
        scrollHeld: isAppScrollRenderHeld(),
        ...canvasRegion(),
      });
      const currentCanvas = ref.current;
      if (currentCanvas) {
        currentCanvas.width = 0;
        currentCanvas.height = 0;
      }
      paintedRasterKeyRef.current = null;
      paintedFrameRef.current = 'empty';
    };
  }, [androidRuntime, contentVersion, docId, pageNumber]);

  const pageRasterPixelLimit = androidPdfRasterPixelLimit({
    androidRuntime,
    landscape: landscapePageCache,
    scale: rasterScale,
    cacheBudgetBytes: getPdfImageCacheBudgetBytes(),
  });

  useEffect(() => {
    // Keep the current page and its immediate neighbors recent in the shared
    // LRU. Android additionally protects its last three completed page rasters
    // for backward navigation; memory-pressure trimming still has final say.
    if (priority > 1) return;
    const generation = currentPdfCacheGeneration(docId);
    const effectiveDpr = Math.min(window.devicePixelRatio || 1, MAX_DPR, Math.max(0.75, maxDpr));
    const rasterKey = fullPdfImageKey({
      docId, generation, pageNumber, scale: rasterScale, dpr: effectiveDpr, rotation,
      ...(landscapePageCache ? { pixelLimit: pageRasterPixelLimit } : {}),
    });
    const previewKey = previewPdfImageKey({
      docId, generation, contentVersion, pageNumber, rotation, previewSize: PDF_DISK_PREVIEW_MAX_WIDTH,
    });
    const releaseRaster = retainPdfImageCacheKey(rasterKey);
    const releasePreview = retainPdfImageCacheKey(previewKey);
    getCachedPdfRaster(rasterKey, androidRuntime);
    getCachedPdfPreview(previewKey);
    return () => {
      releaseRaster();
      releasePreview();
    };
  }, [docId, contentVersion, pageNumber, priority, rasterScale, maxDpr, rotation, landscapePageCache, pageRasterPixelLimit, cacheRevision]);

  useEffect(() => {
    const canvases = [ref.current].filter(
      (canvas): canvas is HTMLCanvasElement => !!canvas,
    );
    canvases.forEach((canvas) => livePdfCanvases.add(canvas));
    return () => canvases.forEach((canvas) => livePdfCanvases.delete(canvas));
  }, []);

  useEffect(() => { drainQueue(); }, [priority, motionPreviewPriority, pageJumpPreview]);

  useEffect(() => retainAndroidPdfMemoryMonitor(), []);

  useEffect(() => subscribeAppRenderHolds(() => {
    const androidRuntime = isAndroidTauriRuntime();
    if (isAppScrollRenderHeld() && motionPreviewPriorityRef.current <= 1) {
      motionPreviewRequestRef.current?.();
    }
    if (!isAppInteractionRenderHeld('split-divider-resize')) tileRefreshRef.current?.();
    if (!shouldPausePdfRender(1, androidRuntime) && retryAfterHoldRef.current) {
      retryAfterHoldRef.current = false;
      setRenderRetry((revision) => revision + 1);
    }
  }), []);
  useEffect(() => { drainQueue(); }, [priority, motionPreviewPriority, pageJumpPreview]);

  useEffect(() => subscribePdfCacheInvalidation((invalidatedDocId) => {
    if (!invalidatedDocId || invalidatedDocId === docId) {
      setCacheRevision((revision) => revision + 1);
    }
  }), [docId]);

  useEffect(() => {
    if (!androidRuntime) {
      setTileViews([]);
      return;
    }
    const controller = new AbortController();
    const inFlight = new Set<string>();
    const tileControllers = new Map<string, AbortController>();
    const staleTileKeys = new Set<string>();
    const wantedTileKeys = new Set<string>();
    const activeTileTasks = new Map<string, { cancel: () => void }>();
    let scheduledFrame = 0;
    let scanRunning = false;
    let scanAgain = false;
    let pageProxyPromise: ReturnType<PDFDocumentProxy['getPage']> | null = null;

    const updateViews = (
      cachedViews: PdfTileView[],
      plans: PdfVisibleTile[],
      scaleX: number,
      scaleY: number,
    ) => {
      if (!plans.length) {
        setTileViews((current) => current.length ? [] : current);
        return;
      }
      const minX = Math.min(...plans.map((plan) => plan.pageX));
      const minY = Math.min(...plans.map((plan) => plan.pageY));
      const maxX = Math.max(...plans.map((plan) => plan.pageX + plan.pageWidth));
      const maxY = Math.max(...plans.map((plan) => plan.pageY + plan.pageHeight));
      const nextByKey = new Map<string, PdfTileView>();
      for (const previous of tileViewsRef.current) {
        const overlapsWindow = previous.pageX < maxX && previous.pageX + previous.pageWidth > minX
          && previous.pageY < maxY && previous.pageY + previous.pageHeight > minY;
        if (overlapsWindow) nextByKey.set(previous.key, previous);
      }
      const previousViews = [...nextByKey.values()];
      for (const view of cachedViews) nextByKey.set(view.key, view);
      const orderedViews = [
        ...previousViews
          .filter((view) => !cachedViews.some((next) => next.key === view.key))
          .map((view) => ({ ...view, scaleX, scaleY })),
        ...cachedViews,
      ];
      const same = tileViewsRef.current.length === orderedViews.length
        && tileViewsRef.current.every((view, index) => view.key === orderedViews[index]?.key
          && view.scaleX === orderedViews[index]?.scaleX
          && view.scaleY === orderedViews[index]?.scaleY);
      if (!same) setTileViews(orderedViews);
    };

    const scheduleScan = () => {
      if (controller.signal.aborted || isAppInteractionRenderHeld('split-divider-resize') || scheduledFrame) return;
      scheduledFrame = window.requestAnimationFrame(() => {
        scheduledFrame = 0;
        if (isAppInteractionRenderHeld('split-divider-resize')) return;
        void scan();
      });
    };

    const cancelUnwantedTileWork = () => {
      for (const [key, tileController] of tileControllers) {
        if (wantedTileKeys.has(key)) continue;
        staleTileKeys.add(key);
        tileController.abort();
        try { activeTileTasks.get(key)?.cancel(); } catch { /* The tile may have completed already. */ }
      }
    };

    const renderTile = async (
      page: Awaited<ReturnType<PDFDocumentProxy['getPage']>>,
      plan: PdfVisibleTile,
      tileScale: number,
      effectiveDpr: number,
      key: string,
      generation: string,
    ) => {
      if (!wantedTileKeys.has(key) || inFlight.has(key) || controller.signal.aborted) return;
      inFlight.add(key);
      const tileController = new AbortController();
      tileControllers.set(key, tileController);
      const abortWithPageEffect = () => tileController.abort();
      controller.signal.addEventListener('abort', abortWithPageEffect, { once: true });
      let release: (() => void) | null = null;
      let task: ReturnType<typeof page.render> | null = null;
      let activeTask: ActivePageRender | null = null;
      let cancelledForHold = false;
      const canvas = document.createElement('canvas');
      try {
        const priority = () => pageJumpPreviewRef.current
          ? 2
          : Math.max(0, priorityRef.current - 0.25);
        release = await acquire(priority, tileController.signal, undefined, 'tile');
        if (controller.signal.aborted || tileController.signal.aborted
          || isAppInteractionRenderHeld('split-divider-resize') || !wantedTileKeys.has(key)) return;
        const outputWidth = Math.max(1, Math.ceil(plan.pageWidth * tileScale * effectiveDpr));
        const outputHeight = Math.max(1, Math.ceil(plan.pageHeight * tileScale * effectiveDpr));
        canvas.width = outputWidth;
        canvas.height = outputHeight;
        const context = canvas.getContext('2d', { alpha: false });
        if (!context) return;
        const viewport = page.getViewport({ scale: tileScale });
        const offsetX = plan.pageX * tileScale * effectiveDpr;
        const offsetY = plan.pageY * tileScale * effectiveDpr;
        const renderTask = page.render({
          canvas: null,
          canvasContext: context,
          viewport,
          transform: [effectiveDpr, 0, 0, effectiveDpr, -offsetX, -offsetY],
          background: '#ffffff',
        });
        task = renderTask;
        renderTask.onContinue = (continueRendering: () => void) => schedulePdfRenderContinuation(
          continueRendering,
          {
            androidRuntime: true,
            motionActive: isAppScrollRenderHeld() || isAppPinchZoomActive()
              || scrollIdleFor(performance.now()) < SCROLL_SETTLE_IDLE_MS,
            isAborted: () => controller.signal.aborted || tileController.signal.aborted || cancelledForHold,
            requestFrame: (callback) => { window.requestAnimationFrame(callback); },
            scheduleTask: (callback) => { window.setTimeout(callback, 0); },
          },
        );
        activeTask = {
          priority,
          kind: 'tile',
          fullRaster: false,
          cancelForHold: () => {
            if (cancelledForHold) return;
            cancelledForHold = true;
            try { renderTask.cancel(); } catch { /* The tile may have completed already. */ }
          },
        };
        activePageRenders.add(activeTask);
        activeTileTasks.set(key, renderTask);
        await withTimeout(
          renderTask.promise,
          TILE_PREFETCH_STEP_TIMEOUT_MS,
          PAGE_TIMEOUT_MESSAGE,
          () => renderTask.cancel(),
        );
        if (controller.signal.aborted || tileController.signal.aborted || cancelledForHold || !wantedTileKeys.has(key)
          || currentPdfCacheGeneration(docId) !== generation) return;
        cachePdfTile(key, {
          kind: 'tile',
          docId,
          generation,
          pageNumber,
          rotation,
          scale: tileScale,
          dpr: effectiveDpr,
          image: canvas,
          width: canvas.width,
          height: canvas.height,
          baseWidth: page.getViewport({ scale: 1 }).width,
          baseHeight: page.getViewport({ scale: 1 }).height,
          tileXIndex: plan.xIndex,
          tileYIndex: plan.yIndex,
          bytes: canvas.width * canvas.height * 4,
        });
        scheduleScan();
      } catch (error) {
        const name = (error as { name?: string })?.name;
        if (!controller.signal.aborted && !cancelledForHold
          && name !== 'AbortError' && name !== 'RenderingCancelledException') {
          recordPdfRenderFailure(error, getPdfRuntimeInfo());
        }
      } finally {
        if (activeTask) activePageRenders.delete(activeTask);
        if (activeTileTasks.get(key) === task) activeTileTasks.delete(key);
        release?.();
        inFlight.delete(key);
        tileControllers.delete(key);
        controller.signal.removeEventListener('abort', abortWithPageEffect);
        if (controller.signal.aborted || !getCachedPdfTile(key)) {
          canvas.width = 0;
          canvas.height = 0;
        }
        const wasStale = staleTileKeys.delete(key);
        if ((cancelledForHold || wasStale) && !controller.signal.aborted) scheduleScan();
      }
    };

    const scan = async () => {
      if (isAppInteractionRenderHeld('split-divider-resize')) return;
      if (scanRunning) {
        scanAgain = true;
        return;
      }
      scanRunning = true;
      try {
        wantedTileKeys.clear();
        const canvas = ref.current;
        if (!canvas || priorityRef.current > 1 || !canvas.clientWidth || !canvas.clientHeight) {
          setTileViews((current) => current.length ? [] : current);
          cancelUnwantedTileWork();
          return;
        }
        const page = pageProxyPromise
          ? await pageProxyPromise
          : await (pageProxyPromise = pdf.getPage(pageNumber));
        if (controller.signal.aborted || isAppInteractionRenderHeld('split-divider-resize')) return;
        const baseViewport = page.getViewport({ scale: 1 });
        const scaleX = canvas.clientWidth / Math.max(1, baseViewport.width);
        const scaleY = canvas.clientHeight / Math.max(1, baseViewport.height);
        const layoutScale = Math.max(scaleX, scaleY, scaleRef.current);
        const effectiveDpr = Math.min(window.devicePixelRatio || 1, MAX_DPR, Math.max(0.75, maxDpr));
        const fullPagePixelDemand = baseViewport.width * baseViewport.height
          * scaleX * scaleY * effectiveDpr * effectiveDpr;
        const landscapeFullPageReady = shouldUseAndroidLandscapeFullPageRaster({
          landscape: landscapePageCache,
          scale: layoutScale,
          requestedPixels: fullPagePixelDemand,
          cacheBudgetBytes: getPdfImageCacheBudgetBytes(),
        });
        const tileMode = isAppPinchZoomActive()
          || (landscapePageCache && layoutScale <= 2.5
            ? !landscapeFullPageReady
            : fullPagePixelDemand > ANDROID_MAX_PIXELS);
        if (!tileMode) {
          setTileViews((current) => current.length ? [] : current);
          cancelUnwantedTileWork();
          return;
        }
        const visible = getVisibleRectInPdfCanvas(canvas, rotation);
        if (!visible) {
          setTileViews((current) => current.length ? [] : current);
          cancelUnwantedTileWork();
          return;
        }
        const tileScale = pdfTileScaleForZoom(layoutScale);
        const plans = planVisiblePdfTiles({
          pageWidth: baseViewport.width,
          pageHeight: baseViewport.height,
          scaleX,
          scaleY,
          tileScale,
          visible,
        });
        if (isAppInteractionRenderHeld('split-divider-resize')) return;
        const generation = currentPdfCacheGeneration(docId);
        const cachedViews: PdfTileView[] = [];
        const requests: Array<{ plan: PdfVisibleTile; key: string }> = [];
        for (const plan of plans) {
          const key = pdfTileImageKey({
            docId, generation, pageNumber, rotation, scale: tileScale, dpr: effectiveDpr,
            xIndex: plan.xIndex, yIndex: plan.yIndex,
          });
          wantedTileKeys.add(key);
          const cached = getCachedPdfTile(key);
          if (cached?.width) {
            cachedViews.push({
              key,
              image: cached.image,
              width: cached.width,
              height: cached.height,
              pageX: plan.pageX,
              pageY: plan.pageY,
              pageWidth: plan.pageWidth,
              pageHeight: plan.pageHeight,
              scaleX,
              scaleY,
            });
          } else requests.push({ plan, key });
        }
        updateViews(cachedViews, plans, scaleX, scaleY);

        const fastScroll = isAppFastScrollActive();
        const allowTileWork = !fastScroll && !pageJumpPreviewRef.current;
        if (!allowTileWork) wantedTileKeys.clear();
        cancelUnwantedTileWork();
        if (allowTileWork) {
          for (const { plan, key } of requests) {
            void renderTile(page, plan, tileScale, effectiveDpr, key, generation);
          }
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          recordPdfRenderFailure(error, getPdfRuntimeInfo());
        }
      } finally {
        scanRunning = false;
        if (scanAgain) {
          scanAgain = false;
          scheduleScan();
        }
      }
    };

    const onScroll = () => scheduleScan();
    const resizeObserver = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(scheduleScan)
      : null;
    if (ref.current) resizeObserver?.observe(ref.current);
    const scrollRoot = ref.current?.closest<HTMLElement>('[data-testid="workspace-scroll"]');
    if (scrollRoot) resizeObserver?.observe(scrollRoot);
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    tileRefreshRef.current = scheduleScan;
    scheduleScan();
    return () => {
      tileRefreshRef.current = null;
      resizeObserver?.disconnect();
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
      if (scheduledFrame) window.cancelAnimationFrame(scheduledFrame);
      for (const task of activeTileTasks.values()) {
        try { task.cancel(); } catch { /* Component cleanup cancels pending tiles. */ }
      }
      activeTileTasks.clear();
      for (const tileController of tileControllers.values()) tileController.abort();
      tileControllers.clear();
      controller.abort();
      setTileViews([]);
    };
  }, [androidRuntime, pdf, docId, pageNumber, rotation, maxDpr, landscapePageCache, cacheRevision]);

  useEffect(() => {
    if (!androidRuntime || tileViews.length === 0) return;
    const releases = tileViews.map((tile) => retainPdfImageCacheKey(tile.key));
    return () => releases.forEach((release) => release());
  }, [androidRuntime, tileViews]);

  useEffect(() => {
    tileRefreshRef.current?.();
  }, [scale, priority, motionPreviewPriority, pageJumpPreview, busy]);

  useEffect(() => {
    let task: { cancel: () => void; promise: Promise<void> } | null = null;
    const controller = new AbortController();
    const cancelOwnedPageEffect = () => {
      controller.abort();
      task?.cancel();
    };
    activePageEffectCancelRef.current = cancelOwnedPageEffect;
    const androidDiagnosticsEnabled = isAndroidTauriRuntime();
    const generation = currentPdfCacheGeneration(docId);
    const effectiveDpr = Math.min(window.devicePixelRatio || 1, MAX_DPR, Math.max(0.75, maxDpr));
    const key = fullPdfImageKey({
      docId, generation, pageNumber, scale: rasterScale, dpr: effectiveDpr, rotation,
      ...(landscapePageCache ? { pixelLimit: pageRasterPixelLimit } : {}),
    });
    const previewKey = previewPdfImageKey({
      docId, generation, contentVersion, pageNumber, rotation, previewSize: PDF_DISK_PREVIEW_MAX_WIDTH,
    });
    const waitForPageSize = async (
      width: number,
      height: number,
      signal: AbortSignal,
      allowDuringMotion = false,
    ) => {
      if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) {
        throw new Error(`PDF_PAGE_SIZE_INVALID: page ${pageNumber} (${width}x${height})`);
      }
      await onSizeRef.current?.(pageNumber, width, height, {
        waitForLayout: true,
        allowDuringMotion,
        signal,
      });
      return !signal.aborted;
    };
    const waitForCachedRasterGeometry = async (width: number, height: number, signal: AbortSignal) => {
      // A cache hit was rendered only after its PDF geometry was measured. Reuse
      // it during scrolling without waiting on DOM measurement or relayout.
      if (isAppScrollRenderHeld() && !isAppPinchZoomActive()) return !signal.aborted;
      return waitForPageSize(width, height, signal);
    };
    const canUseFullRasterCache = () => shouldUseRenderedPageCache();
    const documentChanged = lastDocId.current !== docId || lastContentVersion.current !== contentVersion;
    const pageChanged = documentChanged || lastPage.current !== pageNumber;
    const scaleChanged = lastScale.current !== null && lastScale.current !== rasterScale;
    const rotationChanged = lastRotation.current !== null && lastRotation.current !== rotation;
    const cacheInvalidated = lastCacheRevision.current !== cacheRevision;
    const androidScaleOnlyChange = androidDiagnosticsEnabled
      && !pageChanged && scaleChanged;
    if (pageChanged || scaleChanged || rotationChanged || cacheInvalidated) {
      // Keep the last complete raster on the canvas while zoom/rotation
      // replacement renders offscreen. Clearing it here caused a blank flash
      // during pinch and page adjustments. Identity changes are cleared in a
      // layout effect before paint; a same-page invalidation clears here.
      if (cacheInvalidated && !pageChanged
        && !(isFastScrollPreviewOnlyActive(androidDiagnosticsEnabled) && paintedFrameRef.current === 'raster')) {
        const c = ref.current;
        if (c) { c.width = 0; c.height = 0; }
        paintedRasterKeyRef.current = null;
        paintedFrameRef.current = 'empty';
        if (androidDiagnosticsEnabled) {
          recordAndroidPdfPageRenderEvent({
            pageNumber,
            phase: 'canvas-cleared',
            scale: rasterScale,
            devicePixelRatio: window.devicePixelRatio || 1,
            maxDpr,
            priority: priorityRef.current,
            scrollHeld: isAppScrollRenderHeld(),
            ...canvasRegion(),
          });
        }
      }
      setBusy(true);
    }
    const paintPlaceholder = async () => {
      const canvas = ref.current;
      if (!canvas || (androidRuntime
        ? paintedFrameRef.current !== 'empty'
        : canvas.width > 0 && canvas.height > 0)) return;
      const placeholderStartedAt = performance.now();
      const cacheAllowed = canUseFullRasterCache();
      const cached = cacheAllowed && !ANDROID_FAST_SCROLL_PREVIEW_ONLY_EXPERIMENT
        ? getCachedPdfRaster(key, true)
        : undefined;
      if (cached) {
        if (!await waitForCachedRasterGeometry(cached.baseWidth, cached.baseHeight, controller.signal)) return;
        if (!isFastScrollPreviewOnlyActive(androidDiagnosticsEnabled)) {
          canvas.width = cached.width;
          canvas.height = cached.height;
          const context = canvas.getContext('2d');
          if (context) {
            drawVisiblePdfImage(context, cached.image, 0, 0);
            paintedRasterKeyRef.current = key;
            paintedFrameRef.current = 'raster';
            setBusy(false);
            if (androidDiagnosticsEnabled) {
              recordAndroidPdfPageRenderEvent({
                pageNumber,
                phase: 'placeholder-painted',
                scale: rasterScale,
                devicePixelRatio: window.devicePixelRatio || 1,
                maxDpr,
                priority: priorityRef.current,
                scrollHeld: isAppScrollRenderHeld(),
                source: 'raster-cache',
                durationMs: performance.now() - placeholderStartedAt,
              });
            }
          }
          return;
        }
      }
      const thumb = getCachedPdfPreview(previewKey);
      if (thumb?.width) {
        const visiblePreviewDuringMotion = isAppScrollRenderHeld()
          && motionPreviewPriorityRef.current <= 1
          && !isAppInteractionRenderHeld()
          && !isAppPinchZoomActive();
        if (!await waitForPageSize(
          thumb.baseWidth,
          thumb.baseHeight,
          controller.signal,
          visiblePreviewDuringMotion,
        )) return;
        canvas.width = thumb.width;
        canvas.height = thumb.height;
        const context = canvas.getContext('2d');
        if (context) {
          drawVisiblePdfImage(context, thumb.image, 0, 0);
          paintedRasterKeyRef.current = null;
          paintedFrameRef.current = 'preview';
          setBusy(false);
          if (androidDiagnosticsEnabled) {
            recordAndroidPdfPageRenderEvent({
              pageNumber,
              phase: 'placeholder-painted',
              scale: rasterScale,
              devicePixelRatio: window.devicePixelRatio || 1,
              maxDpr,
              priority: priorityRef.current,
              scrollHeld: isAppScrollRenderHeld(),
              source: 'memory-preview',
              durationMs: performance.now() - placeholderStartedAt,
            });
          }
        }
        if (!androidRuntime || thumb.width >= PDF_QUALITY_PREVIEW_MAX_WIDTH) return;
      }
      if (androidDiagnosticsEnabled) {
        recordAndroidPdfPageRenderEvent({
          pageNumber,
          phase: 'blank-placeholder',
          scale: rasterScale,
          devicePixelRatio: window.devicePixelRatio || 1,
          maxDpr,
          priority: priorityRef.current,
          scrollHeld: isAppScrollRenderHeld(),
          source: 'white-background',
        });
      }
      if (!androidRuntime || typeof createImageBitmap !== 'function') return;
      const previewReadStartedAt = performance.now();
      void (async () => {
        let stored = await readPdfQualityPreviewDiskEntry(docId, contentVersion, pageNumber, rotation)
          ?? await readPdfPreviewDiskEntry(docId, contentVersion, pageNumber, rotation);
        if (stored) {
          let expectedBaseSize: { width: number; height: number } | null = null;
          try {
            const sourcePage = await pdf.getPage(pageNumber);
            const baseViewport = sourcePage.getViewport({ scale: 1 });
            expectedBaseSize = { width: baseViewport.width, height: baseViewport.height };
            sourcePage.cleanup();
          } catch {
            expectedBaseSize = null;
          }
          if (!expectedBaseSize) {
            stored = null;
          } else if (Math.abs(stored.entry.baseWidth - expectedBaseSize.width) > Math.max(0.75, expectedBaseSize.width * 0.001)
            || Math.abs(stored.entry.baseHeight - expectedBaseSize.height) > Math.max(0.75, expectedBaseSize.height * 0.001)) {
            stored = await readPdfQualityPreviewDiskEntry(docId, contentVersion, pageNumber, rotation, expectedBaseSize)
              ?? await readPdfPreviewDiskEntry(docId, contentVersion, pageNumber, rotation, expectedBaseSize);
          }
          if (expectedBaseSize && stored
            && !await waitForPageSize(expectedBaseSize.width, expectedBaseSize.height, controller.signal)) return;
        }
        if (controller.signal.aborted || currentPdfCacheGeneration(docId) !== generation) return;
        recordAndroidPdfPageRenderEvent({
          pageNumber,
          phase: 'preview-read',
          scale: rasterScale,
          devicePixelRatio: window.devicePixelRatio || 1,
          maxDpr,
          priority: priorityRef.current,
          scrollHeld: isAppScrollRenderHeld(),
          source: stored ? 'disk-preview' : 'disk-miss',
          durationMs: performance.now() - previewReadStartedAt,
        });
        if (!stored) return;
        let image: ImageBitmap;
        const decodeStartedAt = performance.now();
        try {
          image = await createImageBitmap(stored.blob);
        } catch (error) {
          const errorName = error && typeof error === 'object' && 'name' in error && typeof error.name === 'string'
            ? error.name.slice(0, 60) : 'Error';
          recordAndroidPdfPageRenderEvent({
            pageNumber,
            phase: 'preview-decode-failed',
            scale: rasterScale,
            devicePixelRatio: window.devicePixelRatio || 1,
            maxDpr,
            priority: priorityRef.current,
            scrollHeld: isAppScrollRenderHeld(),
            source: 'disk-preview',
            durationMs: performance.now() - decodeStartedAt,
            errorName,
          });
          return;
        }
        recordAndroidPdfPageRenderEvent({
          pageNumber,
          phase: 'preview-decoded',
          scale: rasterScale,
          devicePixelRatio: window.devicePixelRatio || 1,
          maxDpr,
          priority: priorityRef.current,
          scrollHeld: isAppScrollRenderHeld(),
          source: 'disk-preview',
          durationMs: performance.now() - decodeStartedAt,
        });
        try {
          const currentFrame = paintedFrameRef.current;
          if (controller.signal.aborted || ref.current !== canvas
            || currentFrame === 'raster'
            || (currentFrame === 'preview' && image.width <= canvas.width)
            || currentPdfCacheGeneration(docId) !== generation) {
            image.close();
            return;
          }
          canvas.width = image.width;
          canvas.height = image.height;
          const context = canvas.getContext('2d');
          if (!context) {
            image.close();
            return;
          }
          const previewDrawStartedAt = performance.now();
          drawVisiblePdfImage(context, image, 0, 0);
          paintedRasterKeyRef.current = null;
          paintedFrameRef.current = 'preview';
          setBusy(false);
          cachePdfPreview(previewKey, {
            kind: 'preview',
            docId,
            generation,
            pageNumber,
            rotation,
            scale: null,
            dpr: null,
            image,
            width: image.width,
            height: image.height,
            baseWidth: stored.entry.baseWidth,
            baseHeight: stored.entry.baseHeight,
            bytes: image.width * image.height * 4,
          });
          recordAndroidPdfPageRenderEvent({
            pageNumber,
            phase: 'preview-painted',
            scale: rasterScale,
            devicePixelRatio: window.devicePixelRatio || 1,
            maxDpr,
            priority: priorityRef.current,
            scrollHeld: isAppScrollRenderHeld(),
            source: 'disk-preview',
            durationMs: performance.now() - previewDrawStartedAt,
            ...canvasRegion(),
          });
        } catch {
          image.close();
        }
      })().catch((error: unknown) => {
        if (!controller.signal.aborted) console.warn('Could not restore a PDF disk preview.', error);
      });
    };
    void paintPlaceholder().catch((error: unknown) => {
      const name = (error as { name?: string })?.name ?? 'Error';
      if (!controller.signal.aborted && name !== 'AbortError' && name !== 'RenderingCancelledException') {
        console.error(`[PDF placeholder] page ${pageNumber} failed (${name}).`, error);
        recordPdfRenderFailure(error, getPdfRuntimeInfo());
      }
    });
    lastPage.current = pageNumber;
    lastDocId.current = docId;
    lastContentVersion.current = contentVersion;
    lastScale.current = rasterScale;
    lastRotation.current = rotation;
    lastCacheRevision.current = cacheRevision;

    const render = async () => {
      const renderStartedAt = performance.now();
      const devicePixelRatio = window.devicePixelRatio || 1;
      const effectiveDpr = Math.min(devicePixelRatio, MAX_DPR, Math.max(0.75, maxDpr));
      let actualRenderScale = rasterScale * effectiveDpr;
      let queueWaitMs: number | undefined;
      let pageLookupMs: number | undefined;
      let rasterDurationMs: number | undefined;
      let cancellationReason: AndroidPdfPageCancellationReason | undefined;
      let rasterSucceeded = false;
      let cacheReady = false;
      let flight: PdfRenderFlight | null = null;
      const recordAndroidPageEvent = (event: {
        phase: 'started' | 'rendered' | 'failed' | 'cancelled';
        renderScale?: number;
        queueWaitMs?: number;
        pageLookupMs?: number;
        rasterDurationMs?: number;
        canvasWidth?: number;
        canvasHeight?: number;
        visibleCanvasWidth?: number;
        visibleCanvasHeight?: number;
        pageWidth?: number;
        pageHeight?: number;
        regionLeft?: number;
        regionTop?: number;
        regionRight?: number;
        regionBottom?: number;
        regionWidth?: number;
        regionHeight?: number;
        viewportWidth?: number;
        viewportHeight?: number;
        drawTargetReady?: boolean;
        cacheHit?: boolean;
        nonWhitePixelRatio?: number;
        errorName?: string;
        cancellationReason?: AndroidPdfPageCancellationReason;
      }) => {
        if (!androidDiagnosticsEnabled && event.phase !== 'rendered') return;
        const performanceWithMemory = performance as Performance & { memory?: { usedJSHeapSize?: number } };
        let heapUsed: number | undefined;
        try { heapUsed = performanceWithMemory.memory?.usedJSHeapSize; } catch { /* Optional WebView metric. */ }
        recordAndroidPdfPageRenderEvent({
          pageNumber,
          scale, devicePixelRatio, maxDpr,
          priority: priorityRef.current,
          scrollHeld: isAppScrollRenderHeld(),
          durationMs: performance.now() - renderStartedAt,
          ...(Number.isFinite(heapUsed) ? { jsHeapUsedBytes: heapUsed } : {}),
          ...event,
          phase: event.phase === 'rendered' ? 'render-complete' : event.phase,
          ...canvasRegion(),
        });
        if (androidDiagnosticsEnabled && event.phase === 'rendered' && event.drawTargetReady === true) {
          requestAnimationFrame((readyAtMs) => {
            noteAndroidPdfFullQualityReady(docId, pageNumber, scale, event.cacheHit === true, readyAtMs);
          });
        }
      };
      let release: (() => void) | null = null;
      let page: Awaited<ReturnType<PDFDocumentProxy['getPage']>> | null = null;
      let off: HTMLCanvasElement | null = null;
      let bitmapSnapshot: Promise<ImageBitmap> | null = null;
      let unregisterActiveTask: (() => void) | null = null;
      let rasterStartedAt: number | null = null;
      let cancelledForPriority = false;
      let pageLookupStartedAt: number | null = null;
      let baseWidth = 0;
      let baseHeight = 0;
      try {
        const drawCached = async () => {
          if (isFastScrollPreviewOnlyActive(androidDiagnosticsEnabled)) return false;
          const cached = getCachedPdfRaster(key, true);
          const canvas = ref.current;
          if (!cached || !canvas) return false;
          if (!await waitForCachedRasterGeometry(cached.baseWidth, cached.baseHeight, controller.signal)) return false;
          if (isFastScrollPreviewOnlyActive(androidDiagnosticsEnabled)) return false;
          const alreadyPainted = androidDiagnosticsEnabled
            && paintedRasterKeyRef.current === key
            && canvas.width === cached.width
            && canvas.height === cached.height;
          let context = canvas.getContext('2d');
          if (!alreadyPainted) {
            canvas.width = cached.width;
            canvas.height = cached.height;
            context = canvas.getContext('2d');
            if (!context) return false;
            drawVisiblePdfImage(context, cached.image, 0, 0);
            paintedRasterKeyRef.current = key;
          }
          paintedFrameRef.current = 'raster';
          if (context) onCanvasRenderedRef.current?.(pageNumber, canvas);
          recordAndroidPageEvent({
            phase: 'rendered',
            canvasWidth: cached.width,
            canvasHeight: cached.height,
            visibleCanvasWidth: canvas.width,
            visibleCanvasHeight: canvas.height,
            drawTargetReady: !!context,
            cacheHit: true,
            ...(androidDiagnosticsEnabled && canvas ? { nonWhitePixelRatio: sampleNonWhitePixelRatio(canvas) } : {}),
          });
          onSizeRef.current?.(pageNumber, cached.baseWidth, cached.baseHeight);
          setBusy(false);
          onRenderedRef.current?.(pageNumber);
          return true;
        };
        if (isFastScrollPreviewOnlyActive(androidDiagnosticsEnabled)) {
          retryAfterHoldRef.current = true;
          return;
        }
        if (!ANDROID_FAST_SCROLL_PREVIEW_ONLY_EXPERIMENT
          && canUseFullRasterCache() && await drawCached()) return;
        if (controller.signal.aborted) return;
        flight = joinPdfRenderFlight(key);
        while (!flight.owner) {
          const sharedRasterReady = await flight.wait;
          if (controller.signal.aborted) return;
          if (!ANDROID_FAST_SCROLL_PREVIEW_ONLY_EXPERIMENT
            && sharedRasterReady
            && canUseFullRasterCache()
            && await drawCached()) return;
          if (controller.signal.aborted) return;
          flight = joinPdfRenderFlight(key);
        }
        const queuedAt = performance.now();
        const renderKind = pageJumpPreviewRef.current ? 'page-jump' : 'full';
        release = await acquire(
          () => priorityRef.current,
          controller.signal,
          () => {
            cancellationReason = 'scroll-hold';
            retryAfterHoldRef.current = true;
          },
          renderKind,
          true,
        );
        queueWaitMs = performance.now() - queuedAt;
        if (controller.signal.aborted) {
          cancellationReason ??= 'component-replaced';
          recordAndroidPageEvent({
            phase: 'cancelled',
            renderScale: actualRenderScale,
            queueWaitMs,
            cancellationReason,
          });
          return;
        }
        if (canUseFullRasterCache() && await drawCached()) {
          cacheReady = true;
          return;
        }
        if (controller.signal.aborted) return;
        pageLookupStartedAt = performance.now();
        page = await withTimeout(pdf.getPage(pageNumber), PAGE_STEP_TIMEOUT_MS, PAGE_TIMEOUT_MESSAGE);
        pageLookupMs = performance.now() - pageLookupStartedAt;
        if (controller.signal.aborted) {
          cancellationReason ??= 'component-replaced';
          recordAndroidPageEvent({
            phase: 'cancelled',
            renderScale: actualRenderScale,
            queueWaitMs,
            pageLookupMs,
            cancellationReason,
          });
          return;
        }
        const base = page.getViewport({ scale: 1 });
        baseWidth = base.width;
        baseHeight = base.height;
        if (!await waitForPageSize(baseWidth, baseHeight, controller.signal)) return;
        if (isFastScrollPreviewOnlyActive(androidDiagnosticsEnabled)) {
          retryAfterHoldRef.current = true;
          return;
        }
        let renderScale = rasterScale * effectiveDpr;
        const maxPixels = androidDiagnosticsEnabled
          ? pageRasterPixelLimit
          : MAX_PIXELS;
        const pixels = baseWidth * baseHeight * renderScale * renderScale;
        if (pixels > maxPixels) renderScale *= Math.sqrt(maxPixels / pixels);
        actualRenderScale = renderScale;
        const viewport = page.getViewport({ scale: renderScale });
        // Always raster into an offscreen buffer and blit the result: rendering
        // straight into the visible canvas resizes it, which wipes the page for
        // the whole render and showed up as a blank / low-res flash on Android
        // while zooming. The visible canvas keeps the previous frame meanwhile.
        const renderCanvas = (off = document.createElement('canvas'));
        if (!renderCanvas) throw new Error('PDF_CANVAS_TARGET_NOT_READY');
        renderCanvas.width = Math.floor(viewport.width);
        renderCanvas.height = Math.floor(viewport.height);
        rasterStartedAt = performance.now();
        recordAndroidPageEvent({
          phase: 'started',
          renderScale: actualRenderScale,
          pageWidth: baseWidth,
          pageHeight: baseHeight,
          queueWaitMs,
          pageLookupMs,
        });
        const mainTask = page.render({ canvas: renderCanvas, viewport });
        mainTask.onContinue = (continueRendering: () => void) => schedulePdfRenderContinuation(
          continueRendering,
          {
            androidRuntime: androidDiagnosticsEnabled,
            // Visible quality upgrades also yield after touch-up; otherwise
            // the final high-resolution pass can block the frame that reveals it.
            motionActive: androidDiagnosticsEnabled
              && (priorityRef.current <= 1 || scrollIdleFor(performance.now()) < SCROLL_SETTLE_IDLE_MS),
            isAborted: () => controller.signal.aborted || cancelledForHold,
            requestFrame: (callback) => { window.requestAnimationFrame(callback); },
            scheduleTask: (callback) => { window.setTimeout(callback, 0); },
          },
        );
        task = mainTask;
        let cancelledForHold = false;
        const activeTask: ActivePageRender = {
          priority: () => priorityRef.current,
          kind: renderKind,
          fullRaster: true,
          cancelForPriority: () => {
            if (cancelledForPriority || controller.signal.aborted) return;
            cancelledForPriority = true;
            cancellationReason = 'visible-page-priority';
            try { mainTask.cancel(); } catch { /* A higher-priority page has already taken over. */ }
          },
          cancelForHold: () => {
            if (cancelledForHold) return;
            cancelledForHold = true;
            cancellationReason = isAppPinchZoomActive() ? 'pinch-zoom-hold' : 'scroll-hold';
            retryAfterHoldRef.current = true;
            try { mainTask.cancel(); } catch { /* The render may have completed already. */ }
          },
        };
        activePageRenders.add(activeTask);
        unregisterActiveTask = () => activePageRenders.delete(activeTask);
        if (androidDiagnosticsEnabled) drainQueue();
        await withTimeout(mainTask.promise, PAGE_STEP_TIMEOUT_MS, PAGE_TIMEOUT_MESSAGE, () => mainTask.cancel());
        if (rasterStartedAt !== null) {
          rasterDurationMs = performance.now() - rasterStartedAt;
          recordPdfRenderDuration(rasterDurationMs);
        }
        rasterSucceeded = true;
        if (controller.signal.aborted) {
          cancellationReason ??= 'component-replaced';
          recordAndroidPageEvent({
            phase: 'cancelled',
            renderScale: actualRenderScale,
            queueWaitMs,
            pageLookupMs,
            rasterDurationMs,
            cancellationReason,
          });
          return;
        }
        const c = ref.current;
        let drawTargetReady = !!c && c === renderCanvas;
        if (c && c !== renderCanvas) {
          c.width = renderCanvas.width;
          c.height = renderCanvas.height;
          const context = c.getContext('2d');
          if (context) {
            drawVisiblePdfImage(context, renderCanvas, 0, 0);
            drawTargetReady = true;
          }
        }
        if (c && drawTargetReady) {
          paintedRasterKeyRef.current = key;
          paintedFrameRef.current = 'raster';
          onCanvasRenderedRef.current?.(pageNumber, c);
        }
        const nonWhitePixelRatio = androidDiagnosticsEnabled && c ? sampleNonWhitePixelRatio(c) : undefined;
        recordAndroidPageEvent({
          phase: 'rendered',
          renderScale,
          queueWaitMs,
          pageLookupMs,
          rasterDurationMs,
          canvasWidth: renderCanvas.width,
          canvasHeight: renderCanvas.height,
          visibleCanvasWidth: c?.width ?? 0,
          visibleCanvasHeight: c?.height ?? 0,
          drawTargetReady,
          cacheHit: false,
          ...(nonWhitePixelRatio != null ? { nonWhitePixelRatio } : {}),
        });
        setBusy(false);
        onRenderedRef.current?.(pageNumber);
        if (!getCachedPdfPreview(previewKey)) {
          try {
            storePreview(previewKey, renderCanvas, {
              docId, generation, contentVersion, pageNumber, rotation, baseWidth, baseHeight,
            });
          } catch { /* Preview only. */ }
        }
        if (androidDiagnosticsEnabled) {
          void persistPdfQualityPreviewCanvas({
            docId,
            contentVersion,
            pageNumber,
            rotation,
            source: renderCanvas,
            baseWidth,
            baseHeight,
          });
        }
        const bitmapCacheBudget = getPdfImageCacheBudgetBytes();
        if (off
          && off.width * off.height * 4 <= bitmapCacheBudget && typeof createImageBitmap === 'function') {
          try { bitmapSnapshot = createImageBitmap(off); } catch { bitmapSnapshot = null; }
        }
      } catch (error) {
        const name = (error as { name?: string })?.name;
        const cancelled = controller.signal.aborted || name === 'AbortError' || name === 'RenderingCancelledException';
        if (cancelled) cancellationReason ??= controller.signal.aborted ? 'component-replaced' : 'pdfjs-cancel';
        recordAndroidPageEvent({
          phase: cancelled ? 'cancelled' : 'failed',
          renderScale: actualRenderScale,
          queueWaitMs,
          pageLookupMs,
          rasterDurationMs,
          errorName: typeof name === 'string' ? name : undefined,
          ...(cancellationReason ? { cancellationReason } : {}),
        });
        if (!cancelled) {
          console.error(`[PDF render] page ${pageNumber} failed (${name ?? 'Error'}).`, error);
          recordPdfRenderFailure(error, getPdfRuntimeInfo());
          onErrorRef.current(friendlyPdfError(error) || 'تعذر عرض الصفحة');
        }
      } finally {
        unregisterActiveTask?.();
        page?.cleanup();
        release?.();
        release = null;
        if (off) {
          const renderedCanvas = off;
          if (bitmapSnapshot) {
            try {
              const bitmap = await bitmapSnapshot;
              if (currentPdfCacheGeneration(docId) === generation && !controller.signal.aborted) {
                cacheReady = cachePdfRaster(key, {
                  kind: 'raster',
                  docId,
                  generation,
                  pageNumber,
                  rotation,
                  scale: rasterScale,
                  dpr: effectiveDpr,
                  image: bitmap,
                  width: bitmap.width,
                  height: bitmap.height,
                  baseWidth,
                  baseHeight,
                  bytes: bitmap.width * bitmap.height * 4,
                }, true);
              } else bitmap.close();
            } catch { /* The completed raster can still be shown without caching. */ }
            renderedCanvas.width = 0;
            renderedCanvas.height = 0;
          } else {
            off = null;
            if (rasterSucceeded && currentPdfCacheGeneration(docId) === generation && !controller.signal.aborted) {
              cacheReady = cachePdfRaster(key, {
                kind: 'raster',
                docId,
                generation,
                pageNumber,
                rotation,
                scale: rasterScale,
                dpr: effectiveDpr,
                image: renderedCanvas,
                width: renderedCanvas.width,
                height: renderedCanvas.height,
                baseWidth,
                baseHeight,
                bytes: renderedCanvas.width * renderedCanvas.height * 4,
              }, true);
            } else {
              renderedCanvas.width = 0;
              renderedCanvas.height = 0;
            }
          }
        }
        flight?.complete(cacheReady);
        if (cancelledForPriority && !controller.signal.aborted) {
          window.setTimeout(() => {
            if (!controller.signal.aborted) setRenderRetry((revision) => revision + 1);
          }, 0);
        }
      }
    };
    let previewFlightToken: object | null = null;
    // A page with no cached pixels may get a small preview while idle. During
    // Android drag/fling, allow a bounded detail preview for visible cache misses;
    // keep full-quality and offscreen raster work paused.
    const quickPreview = async (motionRequested = false) => {
      const canvas = ref.current;
      const directPageJumpPreview = androidDiagnosticsEnabled && pageJumpPreviewRef.current;
      const visiblePreviewDuringMotion = (motionRequested || isAppScrollRenderHeld())
        && motionPreviewPriorityRef.current <= 1
        && !isAppInteractionRenderHeld()
        && !isAppPinchZoomActive();
      const visibleMotionPreview = androidDiagnosticsEnabled
        && visiblePreviewDuringMotion;
      const canUpgradeMotionPreview = visibleMotionPreview
        && paintedFrameRef.current === 'preview'
        && paintedRasterKeyRef.current === null;
      if (!canvas || (androidDiagnosticsEnabled
        ? paintedFrameRef.current !== 'empty' && !canUpgradeMotionPreview
        : canvas.width > 0 || canvas.height > 0)
        || (androidDiagnosticsEnabled
          ? previewInFlightRef.current?.key === previewKey
          : previewInFlightRef.current !== null)) return;
      const allowMotionPreview = directPageJumpPreview || visibleMotionPreview;
      if (androidDiagnosticsEnabled && isAppScrollRenderHeld() && !allowMotionPreview) return;
      const flightToken = {};
      previewFlightToken = flightToken;
      previewInFlightRef.current = { key: previewKey, token: flightToken };
      let release: (() => void) | null = null;
      let cancelledForHold = false;
      let cancelledForPriority = false;
      let page: Awaited<ReturnType<PDFDocumentProxy['getPage']>> | null = null;
      let unregisterActiveTask: (() => void) | null = null;
      const small = document.createElement('canvas');
      try {
        // The active page gets the first preview slot. Other visible pages
        // follow it before background pages can use a slot.
        const previewQueuePriority = () => {
          if (!androidDiagnosticsEnabled) return previewRenderPriority(priorityRef.current);
          return isAppScrollRenderHeld()
            ? motionPreviewPriorityRef.current
            : settledPreviewRenderPriority(priorityRef.current);
        };
        release = await acquire(previewQueuePriority, controller.signal, () => {
          cancelledForHold = true;
          retryAfterHoldRef.current = true;
        }, directPageJumpPreview ? 'page-jump' : visibleMotionPreview ? 'motion-preview' : 'preview');
        if (controller.signal.aborted) return;
        page = await withTimeout(pdf.getPage(pageNumber), PREVIEW_STEP_TIMEOUT_MS, PAGE_TIMEOUT_MESSAGE);
        if (controller.signal.aborted
          || (androidDiagnosticsEnabled && isAppScrollRenderHeld() && !allowMotionPreview)) return;
        const base = page.getViewport({ scale: 1 });
        if (!await waitForPageSize(
          base.width,
          base.height,
          controller.signal,
          visiblePreviewDuringMotion,
        )) return;
        const motionPreviewScale = visibleMotionPreview
          ? androidMotionPreviewScale(base.width, base.height)
          : null;
        const previewScale = motionPreviewScale
          ?? Math.min(1, (androidDiagnosticsEnabled ? PDF_DISK_PREVIEW_MAX_WIDTH : THUMB_MAX_WIDTH) / Math.max(1, base.width));
        const viewport = page.getViewport({ scale: previewScale });
        small.width = Math.max(1, Math.floor(viewport.width));
        small.height = Math.max(1, Math.floor(viewport.height));
        const previewStartedAt = performance.now();
        const previewTask = page.render({ canvas: small, viewport });
        previewTask.onContinue = (continueRendering: () => void) => schedulePdfRenderContinuation(
          continueRendering,
          {
            androidRuntime: androidDiagnosticsEnabled,
            motionActive: visiblePreviewDuringMotion
              || (androidDiagnosticsEnabled
                && scrollIdleFor(performance.now()) < SCROLL_SETTLE_IDLE_MS),
            yieldDuringMotion: visiblePreviewDuringMotion,
            isAborted: () => controller.signal.aborted || cancelledForHold,
            requestFrame: (callback) => { window.requestAnimationFrame(callback); },
            scheduleTask: (callback) => { window.setTimeout(callback, 0); },
          },
        );
        task = previewTask;
        const activeTask: ActivePageRender = {
          priority: previewQueuePriority,
          kind: directPageJumpPreview ? 'page-jump' : visibleMotionPreview ? 'motion-preview' : 'preview',
          fullRaster: false,
          cancelForPriority: () => {
            if (cancelledForPriority || controller.signal.aborted) return;
            cancelledForPriority = true;
            retryAfterHoldRef.current = true;
            try { previewTask.cancel(); } catch { /* The current page raster now owns the render slot. */ }
          },
          cancelForHold: () => {
            if (cancelledForHold) return;
            cancelledForHold = true;
            retryAfterHoldRef.current = true;
            try { previewTask.cancel(); } catch { /* The preview may have completed already. */ }
          },
        };
        activePageRenders.add(activeTask);
        unregisterActiveTask = () => activePageRenders.delete(activeTask);
        if (androidDiagnosticsEnabled) drainQueue();
        await withTimeout(previewTask.promise, PREVIEW_STEP_TIMEOUT_MS, PAGE_TIMEOUT_MESSAGE, () => previewTask.cancel());
        recordPdfRenderDuration(performance.now() - previewStartedAt, 'preview');
        const target = ref.current;
        const canReplaceMotionPreview = visibleMotionPreview
          && paintedFrameRef.current === 'preview'
          && paintedRasterKeyRef.current === null;
        if (controller.signal.aborted || !target || (androidDiagnosticsEnabled
          ? paintedFrameRef.current !== 'empty' && !canReplaceMotionPreview
          : target.width > 0 || target.height > 0)) return;
        target.width = small.width;
        target.height = small.height;
        const context = target.getContext('2d');
        if (context) {
          drawVisiblePdfImage(context, small, 0, 0);
          paintedRasterKeyRef.current = null;
          paintedFrameRef.current = 'preview';
          setBusy(false);
          recordAndroidPdfPageRenderEvent({
            pageNumber,
            phase: 'preview-painted',
            scale: rasterScale,
            pageWidth: base.width,
            pageHeight: base.height,
            devicePixelRatio: window.devicePixelRatio || 1,
            maxDpr,
            priority: priorityRef.current,
            scrollHeld: isAppScrollRenderHeld(),
            source: visibleMotionPreview ? 'motion-preview' : 'generated-preview',
            durationMs: performance.now() - previewStartedAt,
            ...canvasRegion(),
          });
        }
        storePreview(previewKey, small, {
          docId,
          generation,
          contentVersion,
          pageNumber,
          rotation,
          baseWidth: base.width,
          baseHeight: base.height,
        }, visibleMotionPreview ? ANDROID_MOTION_PREVIEW_MAX_WIDTH : undefined);
      } catch (error) {
        const name = (error as { name?: string })?.name ?? 'Error';
        const cancelled = controller.signal.aborted
          || name === 'AbortError'
          || name === 'RenderingCancelledException';
        if (!cancelled) {
          console.error(`[PDF preview] page ${pageNumber} failed (${name}).`, error);
          recordPdfRenderFailure(error, getPdfRuntimeInfo());
        }
      } finally {
        if (previewInFlightRef.current?.token === flightToken) {
          previewInFlightRef.current = null;
          previewFlightToken = null;
        }
        unregisterActiveTask?.();
        page?.cleanup();
        release?.();
        small.width = 0;
        small.height = 0;
        if (cancelledForPriority && !controller.signal.aborted) {
          window.setTimeout(() => {
            if (controller.signal.aborted) return;
            if (isAppScrollRenderHeld()
              && motionPreviewPriorityRef.current <= 1
              && !isAppInteractionRenderHeld()
              && !isAppPinchZoomActive()) {
              motionPreviewRequestRef.current?.();
            }
          }, 0);
        }
      }
    };
    // During Android motion, fill visible cache misses with bounded previews.
    const shouldGenerateNewPreview = !androidDiagnosticsEnabled
      || pageJumpPreviewRef.current
      || (isAppScrollRenderHeld()
        ? motionPreviewPriorityRef.current <= 1
          && !isAppInteractionRenderHeld()
          && !isAppPinchZoomActive()
        : shouldGeneratePdfQuickPreview(priorityRef.current));
    if ((pageChanged || scaleChanged || rotationChanged || cacheInvalidated)
      && shouldGenerateNewPreview) void quickPreview();
    const requestPageJumpPreview = () => {
      if (controller.signal.aborted || !androidDiagnosticsEnabled || !pageJumpPreviewRef.current) return;
      void quickPreview();
    };
    const requestVisibleMotionPreview = () => {
      if (controller.signal.aborted || !isAppScrollRenderHeld()
        || motionPreviewPriorityRef.current > 1
        || isAppInteractionRenderHeld() || isAppPinchZoomActive()) return;
      void quickPreview(true);
    };
    pageJumpPreviewRequestRef.current = requestPageJumpPreview;
    motionPreviewRequestRef.current = requestVisibleMotionPreview;
    requestPageJumpPreview();
    // Reuse cached pixels during motion; visible cache misses get a bounded
    // preview while the full-quality raster waits for drag/fling to settle.
    installScrollActivityListener();
    let timer = 0;
    const scheduleRender = () => {
      if (androidDiagnosticsEnabled && isAppScrollRenderHeld() && !pageJumpPreviewRef.current) {
        retryAfterHoldRef.current = true;
        return;
      }
      const now = performance.now();
      const currentPriority = priorityRef.current;
      const normalDelay = androidDiagnosticsEnabled && currentPriority <= 1
        ? 0
        : currentPriority === 0 ? 0 : currentPriority === 1 ? 30 : 120;
      const renderDelay = androidScaleOnlyChange
        ? Math.max(ANDROID_SCALE_RENDER_SETTLE_MS, normalDelay)
        : normalDelay;
      const deferVisibleRaster = !androidDiagnosticsEnabled && shouldDeferVisiblePageRaster(
        currentPriority,
        pageChanged,
        scrollIdleFor(now),
      );
      const deferForMotion = androidDiagnosticsEnabled
        ? priorityRef.current > 1
        : currentPriority !== 0 || deferVisibleRaster;
      const delay = deferForMotion
        ? deferredRenderDelay(now, currentPriority === 0 ? renderDelay : normalDelay)
        : renderDelay;
      timer = window.setTimeout(() => {
        if (androidDiagnosticsEnabled && isAppScrollRenderHeld() && !pageJumpPreviewRef.current) {
          retryAfterHoldRef.current = true;
          return;
        }
        if (androidDiagnosticsEnabled && isAppPinchZoomActive()) {
          scheduleRender();
          return;
        }
        const priorityNow = priorityRef.current;
        const idleNow = scrollIdleFor(performance.now());
        const deferNow = androidDiagnosticsEnabled
          ? priorityNow > 1
          : priorityNow !== 0 || shouldDeferVisiblePageRaster(priorityNow, pageChanged, idleNow);
        if (deferNow && idleNow < SCROLL_SETTLE_IDLE_MS) {
          scheduleRender();
          return;
        }
        void render();
      }, delay);
    };
    scheduleRender();
    return () => {
      if (pageJumpPreviewRequestRef.current === requestPageJumpPreview) pageJumpPreviewRequestRef.current = null;
      if (motionPreviewRequestRef.current === requestVisibleMotionPreview) motionPreviewRequestRef.current = null;
      if (previewFlightToken && previewInFlightRef.current?.token === previewFlightToken) {
        previewInFlightRef.current = null;
      }
      if (activePageEffectCancelRef.current === cancelOwnedPageEffect) {
        activePageEffectCancelRef.current = null;
      }
      cancelOwnedPageEffect();
      window.clearTimeout(timer);
    };
  }, [pdf, docId, contentVersion, pageNumber, rasterScale, maxDpr, rotation, landscapePageCache, pageRasterPixelLimit, cacheRevision, renderRetry]);

  useEffect(() => {
    if (pageJumpPreview) pageJumpPreviewRequestRef.current?.();
  }, [pageJumpPreview]);

  useEffect(() => {
    if (isAppScrollRenderHeld() && motionPreviewPriority <= 1) {
      motionPreviewRequestRef.current?.();
    }
  }, [motionPreviewPriority, priority]);

  return (
    <>
      <canvas
        ref={ref}
        width={androidRuntime ? 0 : undefined}
        height={androidRuntime ? 0 : undefined}
        data-testid={`canvas-pdf-page-${pageNumber}`}
        className="absolute inset-0 w-full h-full bg-white"
      />
      {androidRuntime && tileViews.map((tile) => (
        <PdfTileCanvas key={tile.key} tile={tile} scaleX={tile.scaleX} scaleY={tile.scaleY} />
      ))}
      {busy && !androidRuntime && <div className="pointer-events-none absolute inset-0 z-[1] shimmer bg-[hsl(40_20%_93%)]" aria-hidden />}
    </>
  );
}

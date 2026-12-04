import { useEffect, useRef, useState } from 'react';
import { withTimeout } from '@/lib/with-timeout';
import { friendlyPdfError, getPdfRuntimeInfo, type PDFDocumentProxy } from '@/lib/pdf';
import { registerPdfCacheInvalidator } from '@/lib/pdf-cache-events';
import { quantizePdfRasterScale } from '@/lib/pdf-raster-scale';
import { previewRenderPriority } from '@/lib/scroll-render-window';
import { SCROLL_SETTLE_IDLE_MS, deferredRenderDelay, installScrollActivityListener, scrollIdleFor, shouldDeferVisiblePageRaster } from '@/lib/scroll-settle';
import {
  isAndroidTauriRuntime, recordAndroidPdfPageRenderEvent, recordPdfRenderFailure,
} from '@/lib/pdf-runtime-diagnostics';

const MAX_DPR = 2;
const MAX_PIXELS = 6_000_000; // bounded backing store per page; several pages may be live
const ANDROID_MAX_PIXELS = 2_500_000;
// Keep pinch zoom visually immediate through CSS layout, but wait for a real
// pause before starting another expensive PDF raster on Android WebView.
const ANDROID_SCALE_RENDER_SETTLE_MS = 220;
// Two renders at a time suits an old desktop CPU; the Android tablet can take three.
// A page that never finishes would hold one of the few global render slots forever and
// block every other page and file, so each step gives up and frees its slot.
const PAGE_STEP_TIMEOUT_MS = 45_000;
const PREVIEW_STEP_TIMEOUT_MS = 15_000;
const PAGE_TIMEOUT_MESSAGE = 'انتهت مهلة عرض الصفحة. أعد المحاولة أو حرّك الصفحة.';
const MAX_CONCURRENT = typeof window !== 'undefined' && isAndroidTauriRuntime() ? 3 : 2;
const MAX_BITMAP_CACHE_BYTES = 64 * 1024 * 1024;
// Tiny per-page previews: shown at once (blurred by upscaling) while a page is
// still rendering, then replaced by the sharp render. Plain small canvases, so
// they are safe on Android where the full ImageBitmap cache stays off.
const THUMB_MAX_WIDTH = 320;
const THUMB_MAX_COUNT = 64;
const MAX_THUMB_CACHE_BYTES = 48 * 1024 * 1024;
const thumbnails = new Map<string, HTMLCanvasElement>();
let thumbnailCacheBytes = 0;
function thumbKey(docId: string, generation: number, pageNumber: number) { return `${docId}:${generation}:${pageNumber}`; }
function storeThumbnail(key: string, source: HTMLCanvasElement) {
  if (!source.width || !source.height) return;
  const ratio = Math.min(1, THUMB_MAX_WIDTH / source.width);
  const thumb = document.createElement('canvas');
  thumb.width = Math.max(1, Math.round(source.width * ratio));
  thumb.height = Math.max(1, Math.round(source.height * ratio));
  const context = thumb.getContext('2d');
  if (!context) return;
  context.drawImage(source, 0, 0, thumb.width, thumb.height);
  const old = thumbnails.get(key);
  if (old) {
    thumbnailCacheBytes -= old.width * old.height * 4;
    old.width = 0; old.height = 0;
    thumbnails.delete(key);
  }
  const bytes = thumb.width * thumb.height * 4;
  if (bytes > MAX_THUMB_CACHE_BYTES) {
    thumb.width = 0; thumb.height = 0;
    return;
  }
  thumbnails.set(key, thumb);
  thumbnailCacheBytes += bytes;
  while (thumbnails.size > THUMB_MAX_COUNT || thumbnailCacheBytes > MAX_THUMB_CACHE_BYTES) {
    const oldestKey = thumbnails.keys().next().value as string | undefined;
    if (!oldestKey) break;
    const oldest = thumbnails.get(oldestKey)!;
    thumbnails.delete(oldestKey);
    thumbnailCacheBytes -= oldest.width * oldest.height * 4;
    oldest.width = 0; oldest.height = 0;
  }
}
const PIXEL_DIAGNOSTIC_SIZE = 48;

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

type RenderJob = { priority: number; sequence: number; cancelled: boolean; start: () => void; cancel: () => void };
let active = 0;
const queue: RenderJob[] = [];
let queueSequence = 0;
/** Full rasters at this priority are offscreen prefetch; quick previews use a higher priority. */
const OFFSCREEN_PRIORITY = 2;
// Android only: while a fling owns the frames, full offscreen rasters wait.
// Small previews inside the bounded render window can still prepare nearby pages.
let holdOffscreenRenders = false;

export function setPdfRenderHold(hold: boolean) {
  if (holdOffscreenRenders === hold) return;
  holdOffscreenRenders = hold;
  if (!hold) drainQueue();
}

function drainQueue() {
  while (active < MAX_CONCURRENT && queue.length) {
    if (holdOffscreenRenders && queue[0].priority >= OFFSCREEN_PRIORITY) return;
    const job = queue.shift()!;
    if (!job.cancelled) job.start();
  }
}

function acquire(priority: number, signal: AbortSignal): Promise<() => void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('PDF rendering was cancelled', 'AbortError'));
      return;
    }
    const sequence = queueSequence++;
    const job: RenderJob = {
      priority,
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
        const index = queue.indexOf(job);
        if (index >= 0) queue.splice(index, 1);
        signal.removeEventListener('abort', job.cancel);
        reject(new DOMException('PDF rendering was cancelled', 'AbortError'));
        drainQueue();
      },
    };
    signal.addEventListener('abort', job.cancel, { once: true });
    if (active < MAX_CONCURRENT && !(holdOffscreenRenders && priority >= OFFSCREEN_PRIORITY)) job.start();
    else {
      queue.push(job);
      queue.sort((a, b) => a.priority - b.priority || a.sequence - b.sequence);
    }
  });
}

type CachedPage = { bitmap: ImageBitmap; width: number; height: number; bytes: number };
const renderedPages = new Map<string, CachedPage>();
const cacheGenerations = new Map<string, number>();
let cachedBytes = 0;

function generationFor(docId: string) { return cacheGenerations.get(docId) ?? 0; }

function bitmapKey(docId: string, generation: number, pageNumber: number, scale: number, maxDpr: number) {
  const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR, Math.max(0.75, maxDpr));
  return `${docId}:${generation}:${pageNumber}:${Math.round(scale * 100)}:${Math.round(dpr * 100)}`;
}

/** Largest cached bitmap for a page at any scale, used as a zoom placeholder. */
function nearestRenderedPage(docId: string, generation: number, pageNumber: number) {
  const prefix = `${docId}:${generation}:${pageNumber}:`;
  let best: CachedPage | null = null;
  for (const [key, entry] of renderedPages) {
    if (!key.startsWith(prefix)) continue;
    if (!best || entry.bitmap.width * entry.bitmap.height > best.bitmap.width * best.bitmap.height) best = entry;
  }
  return best;
}

function getRenderedPage(key: string) {
  const entry = renderedPages.get(key);
  if (!entry) return null;
  renderedPages.delete(key);
  renderedPages.set(key, entry);
  return entry;
}

function storeRenderedPage(key: string, entry: CachedPage) {
  if (entry.bytes > MAX_BITMAP_CACHE_BYTES) { entry.bitmap.close(); return; }
  const old = renderedPages.get(key);
  if (old) { cachedBytes -= old.bytes; old.bitmap.close(); renderedPages.delete(key); }
  renderedPages.set(key, entry);
  cachedBytes += entry.bytes;
  while (cachedBytes > MAX_BITMAP_CACHE_BYTES && renderedPages.size) {
    const oldestKey = renderedPages.keys().next().value as string | undefined;
    if (!oldestKey) break;
    const oldest = renderedPages.get(oldestKey)!;
    renderedPages.delete(oldestKey);
    cachedBytes -= oldest.bytes;
    oldest.bitmap.close();
  }
}

function invalidateRenderedPages(docId?: string) {
  for (const [key, thumb] of thumbnails) {
    if (docId && !key.startsWith(`${docId}:`)) continue;
    thumbnails.delete(key);
    thumbnailCacheBytes -= thumb.width * thumb.height * 4;
    thumb.width = 0; thumb.height = 0;
  }
  if (docId) cacheGenerations.set(docId, generationFor(docId) + 1);
  for (const [key, entry] of renderedPages) {
    if (docId && !key.startsWith(`${docId}:`)) continue;
    renderedPages.delete(key);
    cachedBytes -= entry.bytes;
    entry.bitmap.close();
  }
}

registerPdfCacheInvalidator(invalidateRenderedPages);

/**
 * Renders one page at a bounded resolution. Re-renders are debounced, renders
 * are queued globally, stale tasks are cancelled and page resources released.
 */
export function PdfCanvas({ pdf, docId, pageNumber, scale, priority = 1, maxDpr = MAX_DPR, onError, onSize, onRendered }: {
  pdf: PDFDocumentProxy; docId: string; pageNumber: number; scale: number; priority?: number; maxDpr?: number;
  onError: (msg: string) => void; onSize?: (page: number, w: number, h: number) => void; onRendered?: (page: number) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const priorityRef = useRef(priority);
  priorityRef.current = priority;
  const lastPage = useRef<number | null>(null);
  const lastScale = useRef<number | null>(null);
  const [busy, setBusy] = useState(true);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const onSizeRef = useRef(onSize);
  onSizeRef.current = onSize;
  const onRenderedRef = useRef(onRendered);
  onRenderedRef.current = onRendered;

  const rasterScale = quantizePdfRasterScale(scale);

  useEffect(() => {
    let task: { cancel: () => void; promise: Promise<void> } | null = null;
    const controller = new AbortController();
    const androidDiagnosticsEnabled = isAndroidTauriRuntime();
    const generation = generationFor(docId);
    const key = bitmapKey(docId, generation, pageNumber, rasterScale, maxDpr);
    const pageChanged = lastPage.current !== pageNumber;
    const deferVisibleRaster = shouldDeferVisiblePageRaster(
      priorityRef.current,
      pageChanged,
      scrollIdleFor(performance.now()),
    );
    const androidScaleOnlyChange = androidDiagnosticsEnabled
      && !pageChanged && lastScale.current !== null && lastScale.current !== rasterScale;
    if (pageChanged) {
      const c = ref.current;
      if (c) { c.width = 0; c.height = 0; }
      lastPage.current = pageNumber;
      setBusy(true);
    }
    const paintPlaceholder = () => {
      const canvas = ref.current;
      if (!canvas || (canvas.width > 0 && canvas.height > 0)) return;
      // While the reader is moving, copying a full-resolution cached page onto
      // a freshly mounted canvas is a measured stall cost. Show the tiny
      // thumbnail instead; the deferred render sharpens the page when
      // scrolling settles. With no thumbnail, fall back to today's copy so a
      // page never goes blanker than it does today.
      const motionActive = scrollIdleFor(performance.now()) < SCROLL_SETTLE_IDLE_MS;
      const thumb = thumbnails.get(thumbKey(docId, generation, pageNumber));
      if (motionActive && thumb && thumb.width) {
        canvas.width = thumb.width;
        canvas.height = thumb.height;
        const context = canvas.getContext('2d');
        if (context) {
          context.drawImage(thumb, 0, 0);
          setBusy(false);
        }
        return;
      }
      const cached = nearestRenderedPage(docId, generation, pageNumber);
      if (!cached) {
        if (!thumb || !thumb.width) return;
        canvas.width = thumb.width;
        canvas.height = thumb.height;
        const context = canvas.getContext('2d');
        if (context) {
          context.drawImage(thumb, 0, 0);
          setBusy(false);
        }
        return;
      }
      canvas.width = cached.bitmap.width;
      canvas.height = cached.bitmap.height;
      const context = canvas.getContext('2d');
      if (context) {
        context.drawImage(cached.bitmap, 0, 0);
        setBusy(false);
      }
    };
    paintPlaceholder();
    lastPage.current = pageNumber;
    lastScale.current = rasterScale;

    const render = async () => {
      const renderStartedAt = performance.now();
      const devicePixelRatio = window.devicePixelRatio || 1;
      const effectiveDpr = Math.min(devicePixelRatio, MAX_DPR, Math.max(0.75, maxDpr));
      let actualRenderScale = rasterScale * effectiveDpr;
      const recordAndroidPageEvent = (event: {
        phase: 'started' | 'rendered' | 'failed' | 'cancelled';
        renderScale?: number;
        canvasWidth?: number;
        canvasHeight?: number;
        visibleCanvasWidth?: number;
        visibleCanvasHeight?: number;
        drawTargetReady?: boolean;
        cacheHit?: boolean;
        nonWhitePixelRatio?: number;
        errorName?: string;
      }) => {
        if (!androidDiagnosticsEnabled) return;
        const performanceWithMemory = performance as Performance & { memory?: { usedJSHeapSize?: number } };
        let heapUsed: number | undefined;
        try { heapUsed = performanceWithMemory.memory?.usedJSHeapSize; } catch { /* Optional WebView metric. */ }
        recordAndroidPdfPageRenderEvent({
          pageNumber, scale, devicePixelRatio, maxDpr,
          durationMs: performance.now() - renderStartedAt,
          ...(Number.isFinite(heapUsed) ? { jsHeapUsedBytes: heapUsed } : {}),
          ...event,
        });
      };
      recordAndroidPageEvent({ phase: 'started', renderScale: actualRenderScale });
      let release: (() => void) | null = null;
      let page: Awaited<ReturnType<PDFDocumentProxy['getPage']>> | null = null;
      let off: HTMLCanvasElement | null = null;
      let bitmapSnapshot: Promise<ImageBitmap> | null = null;
      let baseWidth = 0;
      let baseHeight = 0;
      try {
        const drawCached = () => {
          const cached = getRenderedPage(key);
          const canvas = ref.current;
          if (!cached || !canvas) return false;
          canvas.width = cached.bitmap.width;
          canvas.height = cached.bitmap.height;
          const context = canvas.getContext('2d');
          if (context) context.drawImage(cached.bitmap, 0, 0);
          recordAndroidPageEvent({
            phase: 'rendered',
            canvasWidth: cached.bitmap.width,
            canvasHeight: cached.bitmap.height,
            visibleCanvasWidth: canvas.width,
            visibleCanvasHeight: canvas.height,
            drawTargetReady: !!context,
            cacheHit: true,
            ...(androidDiagnosticsEnabled && canvas ? { nonWhitePixelRatio: sampleNonWhitePixelRatio(canvas) } : {}),
          });
          onSizeRef.current?.(pageNumber, cached.width, cached.height);
          setBusy(false);
          onRenderedRef.current?.(pageNumber);
          return true;
        };
        if (!androidDiagnosticsEnabled && drawCached()) return;
        release = await acquire(priorityRef.current, controller.signal);
        if (controller.signal.aborted) {
          recordAndroidPageEvent({ phase: 'cancelled', renderScale: actualRenderScale });
          return;
        }
        if (!androidDiagnosticsEnabled && drawCached()) return;
        page = await withTimeout(pdf.getPage(pageNumber), PAGE_STEP_TIMEOUT_MS, PAGE_TIMEOUT_MESSAGE);
        if (controller.signal.aborted) {
          recordAndroidPageEvent({ phase: 'cancelled', renderScale: actualRenderScale });
          return;
        }
        const base = page.getViewport({ scale: 1 });
        baseWidth = base.width;
        baseHeight = base.height;
        onSizeRef.current?.(pageNumber, baseWidth, baseHeight);
        let renderScale = rasterScale * effectiveDpr;
        const maxPixels = androidDiagnosticsEnabled ? ANDROID_MAX_PIXELS : MAX_PIXELS;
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
        const mainTask = page.render({ canvas: renderCanvas, viewport });
        task = mainTask;
        await withTimeout(mainTask.promise, PAGE_STEP_TIMEOUT_MS, PAGE_TIMEOUT_MESSAGE, () => mainTask.cancel());
        if (controller.signal.aborted) {
          recordAndroidPageEvent({ phase: 'cancelled', renderScale: actualRenderScale });
          return;
        }
        const c = ref.current;
        let drawTargetReady = !!c && c === renderCanvas;
        if (c && c !== renderCanvas) {
          c.width = renderCanvas.width;
          c.height = renderCanvas.height;
          const context = c.getContext('2d');
          if (context) {
            context.drawImage(renderCanvas, 0, 0);
            drawTargetReady = true;
          }
        }
        const nonWhitePixelRatio = androidDiagnosticsEnabled && c ? sampleNonWhitePixelRatio(c) : undefined;
        recordAndroidPageEvent({
          phase: 'rendered',
          renderScale,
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
        try { storeThumbnail(thumbKey(docId, generation, pageNumber), renderCanvas); } catch { /* Preview only. */ }
        if (!androidDiagnosticsEnabled && off
          && off.width * off.height * 4 <= MAX_BITMAP_CACHE_BYTES && typeof createImageBitmap === 'function') {
          bitmapSnapshot = createImageBitmap(off);
        }
      } catch (error) {
        const name = (error as { name?: string })?.name;
        const cancelled = controller.signal.aborted || name === 'AbortError' || name === 'RenderingCancelledException';
        recordAndroidPageEvent({
          phase: cancelled ? 'cancelled' : 'failed',
          renderScale: actualRenderScale,
          errorName: typeof name === 'string' ? name : undefined,
        });
        if (!cancelled) {
          recordPdfRenderFailure(error, getPdfRuntimeInfo());
          onErrorRef.current(friendlyPdfError(error) || 'تعذر عرض الصفحة');
        }
      } finally {
        page?.cleanup();
        release?.();
        if (off) {
          if (bitmapSnapshot) {
            void bitmapSnapshot.then((bitmap) => {
              if (generationFor(docId) === generation && !controller.signal.aborted) {
                storeRenderedPage(key, { bitmap, width: baseWidth, height: baseHeight, bytes: bitmap.width * bitmap.height * 4 });
              } else bitmap.close();
            }).catch(() => undefined).finally(() => { off!.width = 0; off!.height = 0; });
          } else {
            off.width = 0;
            off.height = 0;
          }
        }
      }
    };
    // A page that has nothing to show yet gets a tiny, very fast first raster so
    // fast scrolling never shows an empty slot; the full render sharpens it.
    const quickPreview = async () => {
      const canvas = ref.current;
      if (!canvas || canvas.width > 0 || canvas.height > 0) return;
      let release: (() => void) | null = null;
      let page: Awaited<ReturnType<PDFDocumentProxy['getPage']>> | null = null;
      const small = document.createElement('canvas');
      try {
        // The active page gets the first preview slot. Nearby pages get a
        // lightweight preview before any full offscreen raster can use a slot.
        const previewPriority = previewRenderPriority(priorityRef.current);
        release = await acquire(previewPriority, controller.signal);
        if (controller.signal.aborted) return;
        page = await withTimeout(pdf.getPage(pageNumber), PREVIEW_STEP_TIMEOUT_MS, PAGE_TIMEOUT_MESSAGE);
        if (controller.signal.aborted) return;
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: Math.min(1, THUMB_MAX_WIDTH / Math.max(1, base.width)) });
        small.width = Math.max(1, Math.floor(viewport.width));
        small.height = Math.max(1, Math.floor(viewport.height));
        const previewTask = page.render({ canvas: small, viewport });
        task = previewTask;
        await withTimeout(previewTask.promise, PREVIEW_STEP_TIMEOUT_MS, PAGE_TIMEOUT_MESSAGE, () => previewTask.cancel());
        const target = ref.current;
        if (controller.signal.aborted || !target || target.width > 0) return;
        target.width = small.width;
        target.height = small.height;
        const context = target.getContext('2d');
        if (context) {
          context.drawImage(small, 0, 0);
          setBusy(false);
        }
        storeThumbnail(thumbKey(docId, generation, pageNumber), small);
      } catch { /* Cancelled or failed previews fall back to the normal render. */ } finally {
        page?.cleanup();
        release?.();
        small.width = 0;
        small.height = 0;
      }
    };
    if (pageChanged || !lastPage.current) void quickPreview();
    const normalDelay = priorityRef.current === 0 ? 0 : priorityRef.current === 1 ? 30 : 120;
    const renderDelay = androidScaleOnlyChange
      ? Math.max(ANDROID_SCALE_RENDER_SETTLE_MS, normalDelay)
      : normalDelay;
    // The visible page rasterises at once. A page that only entered the render
    // window because the reader is moving waits until the surface is still, so
    // its raster does not compete with the page the user is turning to.
    installScrollActivityListener();
    let timer = 0;
    const scheduleRender = () => {
      const deferForMotion = priorityRef.current !== 0 || deferVisibleRaster;
      const delay = deferForMotion
        ? deferredRenderDelay(performance.now(), priorityRef.current === 0 ? renderDelay : normalDelay)
        : renderDelay;
      timer = window.setTimeout(() => {
        if (deferForMotion && scrollIdleFor(performance.now()) < SCROLL_SETTLE_IDLE_MS) {
          scheduleRender();
          return;
        }
        void render();
      }, delay);
    };
    scheduleRender();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
      task?.cancel();
    };
  }, [pdf, docId, pageNumber, rasterScale, maxDpr]);

  // Free the bitmap promptly when the slot unmounts.
  useEffect(() => () => {
    const c = ref.current;
    if (c) { c.width = 0; c.height = 0; }
  }, []);

  return (
    <>
      {busy && <div className="absolute inset-0 pointer-events-none shimmer bg-[hsl(40_20%_93%)]" aria-hidden />}
      <canvas
        ref={ref}
        data-testid={`canvas-pdf-page-${pageNumber}`}
        className="absolute inset-0 w-full h-full bg-[hsl(40_20%_93%)]"
      />
    </>
  );
}

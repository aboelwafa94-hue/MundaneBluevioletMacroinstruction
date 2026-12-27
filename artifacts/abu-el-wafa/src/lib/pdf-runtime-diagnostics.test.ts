import assert from 'node:assert/strict';
import test from 'node:test';
import { summarizeFrameIntervals } from './frame-timing';
import {
  ANDROID_PDF_CANVAS_BOUNDS_DIAGNOSTICS_KEY,
  ANDROID_PDF_PAGE_RENDER_DIAGNOSTICS_KEY,
  ANDROID_PDF_MOTION_FRAME_TRACES_KEY,
  PDF_RUNTIME_DIAGNOSTICS_KEY,
  cancelAndroidPdfMotionFrameTraceCapture,
  cancelAndroidPdfQualityRecoveryProbe,
  clearAndroidPdfMotionFrameTraces,
  clearAndroidPdfCanvasBoundsSamples,
  clearAndroidPdfPageRenderEvents,
  consumeAndroidPdfFastScrollDrawImageMetrics,
  isAndroidTauriRuntime,
  isAndroidPdfMotionFrameTraceCaptureArmed,
  noteAndroidPdfFullQualityReady,
  pdfRuntimeReport,
  readAndroidPdfCanvasBoundsSamples,
  readAndroidPdfPageRenderEvents,
  readAndroidPdfMotionFrameTraces,
  readPdfRuntimeEvents,
  recordAndroidPdfCanvasBoundsSample,
  recordAndroidPdfFastScrollDrawImage,
  recordAndroidPdfFrameWork,
  recordAndroidPdfMotionFrameSample,
  recordAndroidPdfPageRenderEvent,
  recordPdfImportFailure,
  startAndroidPdfQualityRecoveryProbe,
  startAndroidPdfMotionFrameTraceCapture,
  type PdfRuntimeInfo,
} from './pdf-runtime-diagnostics';
import { isAppScrollRenderHeld, setAppScrollRenderHold } from './app-render-holds';

class MemoryStorage {
  private values = new Map<string, string>();
  writes = 0;
  get length() { return this.values.size; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.writes++; this.values.set(key, String(value)); }
  removeItem(key: string) { this.values.delete(key); }
}

test('fast-scroll image diagnostics aggregate count and draw duration without per-draw events', () => {
  consumeAndroidPdfFastScrollDrawImageMetrics();
  recordAndroidPdfFastScrollDrawImage(2.4);
  recordAndroidPdfFastScrollDrawImage(1.1);
  assert.deepEqual(consumeAndroidPdfFastScrollDrawImageMetrics(), {
    count: 2,
    totalMs: 3.5,
    maxMs: 2.4,
  });
  assert.deepEqual(consumeAndroidPdfFastScrollDrawImageMetrics(), {
    count: 0,
    totalMs: 0,
    maxMs: 0,
  });
});

test('Android motion trace keeps drag and fling samples in memory until scroll is idle', async () => {
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const oldWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const storage = new MemoryStorage();
  const windowTarget = Object.assign(new EventTarget(), { localStorage: storage });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  Object.defineProperty(globalThis, 'window', { configurable: true, value: windowTarget });
  setAppScrollRenderHold(true, true);
  try {
    clearAndroidPdfMotionFrameTraces();
    storage.writes = 0;
    startAndroidPdfMotionFrameTraceCapture();
    recordAndroidPdfFrameWork('touch-pan', 1.7);
    const firstAt = performance.now();
    const sample = {
      scrollTop: 240,
      deltaScrollTop: 14,
      scrollLeft: 0,
      deltaScrollLeft: 0,
      motionSource: 'finger-drag' as const,
      touchActive: true,
      dragHeld: true,
      flingHeld: false,
      fastScroll: false,
      scrollHeld: true,
      previewOnlyExperiment: false,
      queue: {
        activeSlots: 1, activeFull: 0, activePreview: 1, activeTiles: 0,
        queuedFull: 2, queuedPreview: 0, queuedTiles: 0,
      },
      work: { 'touch-pan': { count: 1, totalMs: 1.7, maxMs: 1.7 } },
    };
    recordAndroidPdfMotionFrameSample({ ...sample, atMonotonicMs: firstAt, frameDeltaMs: 0 });
    recordAndroidPdfMotionFrameSample({
      ...sample,
      atMonotonicMs: firstAt + 16.7,
      frameDeltaMs: 16.7,
      scrollTop: 265,
      deltaScrollTop: 25,
      motionSource: 'js-fling',
      touchActive: false,
      dragHeld: false,
      flingHeld: true,
      fastScroll: true,
      work: {},
    });

    assert.equal(storage.writes, 0, 'per-frame samples must not write to local storage');
    assert.equal(isAndroidPdfMotionFrameTraceCaptureArmed(), true);
    assert.equal(isAppScrollRenderHeld(), true);
    await new Promise((resolve) => setTimeout(resolve, 190));
    assert.equal(storage.writes, 0, 'the trace must remain memory-only while motion is held');

    setAppScrollRenderHold(false);
    await new Promise((resolve) => setTimeout(resolve, 210));
    assert.equal(storage.writes, 1, 'the trace must be persisted in one batch after idle');
    assert.equal(isAndroidPdfMotionFrameTraceCaptureArmed(), false);
    const saved = readAndroidPdfMotionFrameTraces();
    assert.equal(saved.length, 1);
    assert.deepEqual(saved[0]?.samples.map((frame) => frame.motionSource), ['finger-drag', 'js-fling']);
    assert.equal(saved[0]?.samples[0]?.work['touch-pan']?.maxMs, 1.7);
    assert.ok(storage.getItem(ANDROID_PDF_MOTION_FRAME_TRACES_KEY));
    const androidRuntime: PdfRuntimeInfo = {
      appRuntime: 'tauri-android', appVersion: '1.0.0', os: 'Android',
      engine: 'Chromium', engineVersion: '120.0', pdfjsVersion: '6.4.299',
      nativeUint8ArrayToHex: true, effectiveUint8ArrayToHex: true, uint8ArrayToHexWorks: true,
      nativeMapGetOrInsertComputed: true, effectiveMapGetOrInsertComputed: true, mapGetOrInsertComputedWorks: true,
    };
    const reportText = JSON.stringify(pdfRuntimeReport(androidRuntime));
    assert.match(reportText, /finger-drag/);
    assert.match(reportText, /js-fling/);
  } finally {
    cancelAndroidPdfMotionFrameTraceCapture();
    setAppScrollRenderHold(false);
    if (oldStorage) Object.defineProperty(globalThis, 'localStorage', oldStorage);
    else Reflect.deleteProperty(globalThis, 'localStorage');
    if (oldWindow) Object.defineProperty(globalThis, 'window', oldWindow);
    else Reflect.deleteProperty(globalThis, 'window');
  }
});

test('Android PageSlot diagnostic events stay in memory until scrolling is idle', async () => {
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const oldWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const oldNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const storage = new MemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  Object.defineProperty(globalThis, 'window', { configurable: true, value: new EventTarget() });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { userAgent: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36' },
  });
  setAppScrollRenderHold(true, true);
  try {
    clearAndroidPdfPageRenderEvents();
    storage.writes = 0;
    recordAndroidPdfPageRenderEvent({
      pageNumber: 6,
      currentPageNumber: 6,
      phase: 'page-slot-commit',
      pageSlotRenderPhase: 'update',
      pageSlotRenderDurationMs: 1.2,
    });

    await new Promise((resolve) => setTimeout(resolve, 210));
    assert.equal(storage.writes, 0, 'scroll-time PageSlot events must not write to storage');
    assert.equal(readAndroidPdfPageRenderEvents().length, 1, 'the in-memory events remain available to the report');
    assert.equal(storage.writes, 0, 'reading the report during motion must not force a write');

    setAppScrollRenderHold(false);
    await new Promise((resolve) => setTimeout(resolve, 175));
    assert.equal(storage.writes, 1, 'the queued PageSlot events flush once after idle');
    assert.equal(readAndroidPdfPageRenderEvents().length, 1);
  } finally {
    setAppScrollRenderHold(false);
    clearAndroidPdfPageRenderEvents();
    if (oldStorage) Object.defineProperty(globalThis, 'localStorage', oldStorage);
    else Reflect.deleteProperty(globalThis, 'localStorage');
    if (oldWindow) Object.defineProperty(globalThis, 'window', oldWindow);
    else Reflect.deleteProperty(globalThis, 'window');
    if (oldNavigator) Object.defineProperty(globalThis, 'navigator', oldNavigator);
    else Reflect.deleteProperty(globalThis, 'navigator');
  }
});

test('PDF import diagnostics identify the fingerprint byte type without storing filename or file contents', () => {
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const oldWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const oldWarn = console.warn;
  const storage = new MemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  Object.defineProperty(globalThis, 'window', { configurable: true, value: new EventTarget() });
  console.warn = () => {};
  try {
    const runtime: PdfRuntimeInfo = {
      appRuntime: 'tauri-desktop',
      appVersion: '1.0.0',
      os: 'Windows NT 10.0',
      engine: 'WebView2 / Edge',
      engineVersion: '125.0.0.0',
      pdfjsVersion: '6.4.299',
      nativeUint8ArrayToHex: false,
      effectiveUint8ArrayToHex: true,
      uint8ArrayToHexWorks: true,
      nativeMapGetOrInsertComputed: false,
      effectiveMapGetOrInsertComputed: true,
      mapGetOrInsertComputedWorks: true,
    };
    recordPdfImportFailure(
      new Error('a.toHex is not a function in confidential-exam.pdf: %PDF-1.7 private bytes'),
      'library-import',
      runtime,
    );
    const raw = storage.getItem(PDF_RUNTIME_DIAGNOSTICS_KEY) ?? '';
    assert.doesNotMatch(raw, /confidential-exam|%PDF-1\.7|private bytes/);
    const events = readPdfRuntimeEvents();
    assert.equal(events.at(-1)?.code, 'pdfjs-fingerprint-tohex-unavailable');
    assert.equal(events.at(-1)?.valueType, 'Uint8Array PDF fingerprint bytes');
    assert.equal(pdfRuntimeReport(runtime).dataPolicy.includes('No filenames'), true);
  } finally {
    console.warn = oldWarn;
    if (oldStorage) Object.defineProperty(globalThis, 'localStorage', oldStorage);
    else Reflect.deleteProperty(globalThis, 'localStorage');
    if (oldWindow) Object.defineProperty(globalThis, 'window', oldWindow);
    else Reflect.deleteProperty(globalThis, 'window');
  }
});

test('Android canvas-bounds samples retain clipped geometry separately from render events', () => {
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const oldWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const oldNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const storage = new MemoryStorage();
  const androidWindow = Object.assign(new EventTarget(), { __TAURI_INTERNALS__: {} });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  Object.defineProperty(globalThis, 'window', { configurable: true, value: androidWindow });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { userAgent: 'Mozilla/5.0 (Linux; Android 12; wv) AppleWebKit/537.36 Chrome/114.0.0.0 Mobile Safari/537.36' },
  });
  try {
    const rect = { left: 0, top: 0, right: 400, bottom: 600, width: 400, height: 600 };
    const element = (role: string) => ({
      role, rect, overflow: 'hidden', overflowX: 'hidden', overflowY: 'hidden',
      transform: 'none', position: 'absolute', clipPath: 'none',
      clientWidth: 400, clientHeight: 600, pixelWidth: 800, pixelHeight: 1200,
    });
    recordAndroidPdfCanvasBoundsSample({
      captureDurationMs: 1.7,
      pages: [{
        pageNumber: 9,
        geometry: {
          stage: 'during', scrollActive: true, scrollDirection: 'down',
          scrollTop: 320, scrollLeft: 0, scrollViewport: rect, effectiveClip: rect,
          elements: [
            element('page-slot'), element('page-wrapper'), element('canvas-wrapper'),
            element('canvas'), element('tile-canvas-1'), element('scroll-viewport'),
          ],
          outsidePageSlot: { left: 0, top: 0, right: 2, bottom: 0 },
          outsidePageWrapper: { left: 0, top: 0, right: 0, bottom: 0 },
          outsideEffectiveClip: { left: 0, top: 0, right: 0, bottom: 0 },
          additionalCanvasOverflows: [{
            role: 'tile-canvas-1',
            outsidePageSlot: { left: 0, top: 0, right: 0, bottom: 0 },
            outsidePageWrapper: { left: 0, top: 0, right: 0, bottom: 0 },
            outsideEffectiveClip: { left: 0, top: 0, right: 3, bottom: 0 },
          }],
          clipPathPresent: false,
        },
      }],
    });
    assert.equal(storage.writes, 0, 'geometry samples should batch writes until the flush timer');
    const samples = readAndroidPdfCanvasBoundsSamples();
    assert.equal(storage.writes, 1);
    assert.equal(samples.length, 1);
    assert.equal(samples[0]?.pages[0]?.pageNumber, 9);
    assert.equal(samples[0]?.pages[0]?.geometry.stage, 'during');
    assert.equal(samples[0]?.pages[0]?.geometry.outsidePageSlot?.right, 2);
    assert.equal(samples[0]?.pages[0]?.geometry.elements.find((item) => item.role === 'canvas')?.pixelWidth, 800);
    assert.equal(samples[0]?.pages[0]?.geometry.additionalCanvasOverflows?.[0]?.outsideEffectiveClip.right, 3);
    assert.equal(storage.getItem(ANDROID_PDF_CANVAS_BOUNDS_DIAGNOSTICS_KEY)?.includes('pageNumber'), true);
    assert.equal(JSON.stringify(samples).includes('documentId'), false);

    const runtime: PdfRuntimeInfo = {
      appRuntime: 'tauri-android', appVersion: '1.0.0', os: 'Android 12',
      engine: 'Chromium', engineVersion: '114.0.0.0', pdfjsVersion: '6.4.299',
      nativeUint8ArrayToHex: false, effectiveUint8ArrayToHex: true, uint8ArrayToHexWorks: true,
      nativeMapGetOrInsertComputed: false, effectiveMapGetOrInsertComputed: true, mapGetOrInsertComputedWorks: true,
    };
    const report = pdfRuntimeReport(runtime);
    assert.equal(report.androidCanvasBounds?.length, 1);
    assert.equal(report.androidCanvasBounds?.[0]?.pages[0]?.geometry.scrollDirection, 'down');
    assert.equal(report.dataPolicy.includes('page/canvas bounds'), true);
    clearAndroidPdfCanvasBoundsSamples();
    assert.equal(readAndroidPdfCanvasBoundsSamples().length, 0);
  } finally {
    if (oldStorage) Object.defineProperty(globalThis, 'localStorage', oldStorage);
    else Reflect.deleteProperty(globalThis, 'localStorage');
    if (oldWindow) Object.defineProperty(globalThis, 'window', oldWindow);
    else Reflect.deleteProperty(globalThis, 'window');
    if (oldNavigator) Object.defineProperty(globalThis, 'navigator', oldNavigator);
    else Reflect.deleteProperty(globalThis, 'navigator');
  }
});

test('Android page-render report is bounded, local, and excludes document identifiers or PDF data', () => {
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const oldWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const oldNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const storage = new MemoryStorage();
  const androidWindow = Object.assign(new EventTarget(), { __TAURI_INTERNALS__: {} });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  Object.defineProperty(globalThis, 'window', { configurable: true, value: androidWindow });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { userAgent: 'Mozilla/5.0 (Linux; Android 12; wv) AppleWebKit/537.36 Chrome/114.0.0.0 Mobile Safari/537.36' },
  });
  try {
    assert.equal(isAndroidTauriRuntime(), true);
    assert.equal(isAndroidTauriRuntime({ tauri: true, userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/120.0' }), false);
    recordAndroidPdfPageRenderEvent({
      pageNumber: 2, phase: 'started', scale: 1, devicePixelRatio: 2, maxDpr: 1.05,
      documentId: 'private-document-id', filename: 'confidential-exam.pdf', pdfData: '%PDF-1.7',
      pointerId: 42, touchX: 123, touchY: 456,
    } as never);
    recordAndroidPdfPageRenderEvent({
      pageNumber: 2, phase: 'rendered', scale: 1, renderScale: 1.05,
      devicePixelRatio: 2, maxDpr: 1.05, canvasWidth: 1200, canvasHeight: 1600,
      visibleCanvasWidth: 1200, visibleCanvasHeight: 1600, drawTargetReady: true,
      cacheHit: false, nonWhitePixelRatio: 0.237, durationMs: 100, queueWaitMs: 13,
      pageLookupMs: 45, rasterDurationMs: 42, jsHeapUsedBytes: 4_000_000,
    });
    recordAndroidPdfPageRenderEvent({
      pageNumber: 3, phase: 'cancelled', scale: 1, devicePixelRatio: 2, maxDpr: 1.05,
      durationMs: 18, cancellationReason: 'scroll-hold',
    });
    recordAndroidPdfPageRenderEvent({
      pageNumber: 4, phase: 'preview-read', source: 'disk-preview',
      durationMs: 2.34, scrollHeld: true,
    });
    recordAndroidPdfPageRenderEvent({
      pageNumber: 5, currentPageNumber: 5, phase: 'page-slot-commit',
      pageSlotRenderPhase: 'update', pageSlotRenderDurationMs: 0.47,
      pageSlotIsCurrent: true, pageSlotVisible: true, pageSlotLive: true,
      pageSlotSurface: 'primary',
    });
    recordAndroidPdfPageRenderEvent({
      pageNumber: 4, phase: 'frame-stall', durationMs: 44.4, scrollHeld: true,
    });
    recordAndroidPdfPageRenderEvent({
      pageNumber: 7, startPageNumber: 6, phase: 'scroll-summary',
      scrollStartLeft: 0, scrollEndLeft: 2.4, scrollMinLeft: -0.5, scrollMaxLeft: 2.4,
      scrollStartTop: 400, scrollEndTop: 920, scrollEventCount: 38,
      motionProfile: 'slow', scrollDirection: 'down', maxScrollSpeedPxPerMs: 0.42,
      rangeSyncCount: 24, rangeSyncTotalMs: 3.2, frameMeasureCount: 24, frameMeasureTotalMs: 4.1,
      virtualizationCheckCount: 3, virtualizationTransientMissingPages: 1,
      fastScrollDrawImageCount: 7, fastScrollDrawImageTotalMs: 4.6, fastScrollDrawImageMaxMs: 1.7,
      fastScrollPreviewOnlyExperiment: true,
      pageLeftStart: 80, pageLeftEnd: 80, pageWidthStart: 720, pageWidthEnd: 720,
      pageHeightStart: 960, pageHeightEnd: 960, viewportWidth: 900, viewportHeight: 600,
      horizontalPanLocked: false, dragHeld: true, flingHeld: true,
    });
    recordAndroidPdfPageRenderEvent({
      pageNumber: 7, phase: 'geometry-change',
      previousPageWidth: 720, previousPageHeight: 960, pageWidth: 640, pageHeight: 860,
      previousPageLeft: 80, pageLeft: 120, scrollLeftBefore: 0, scrollLeftAfter: 0,
      scrollTopBefore: 920, scrollTopAfter: 912,
    });
    recordAndroidPdfPageRenderEvent({
      pageNumber: 8, phase: 'virtualization-check',
      visiblePageFirst: 8, visiblePageLast: 9, visiblePageCount: 2,
      mountedVisiblePageCount: 1, missingVisiblePageCount: 1, virtualizationCheckDelayFrames: 2,
    });
    recordAndroidPdfPageRenderEvent({
      pageNumber: 8, phase: 'main-thread-longtask', durationMs: 74,
      workStartMonotonicMs: 1234, activePdfjsTasks: 1, activeRenderSlots: 1,
      queuedRenderJobs: 2, activePreviewRenders: 1, queuedFullRenders: 1, penActive: true,
    });
    assert.equal(storage.writes, 0, 'render events should not synchronously serialize storage during drawing');
    const renderEvents = readAndroidPdfPageRenderEvents();
    assert.equal(storage.writes, 1, 'a report read should flush a single batched write');
    const raw = storage.getItem(ANDROID_PDF_PAGE_RENDER_DIAGNOSTICS_KEY) ?? '';
    assert.doesNotMatch(raw, /private-document-id|confidential-exam|%PDF-1\.7|pointerId|touchX|touchY/);
    assert.equal(renderEvents[1]?.pageNumber, 2);
    assert.equal(renderEvents[1]?.drawTargetReady, true);
    assert.equal(renderEvents[1]?.nonWhitePixelRatio, 0.237);
    assert.equal(renderEvents[1]?.rasterDurationMs, 42);
    assert.equal(renderEvents[1]?.queueWaitMs, 13);
    assert.equal(renderEvents[2]?.cancellationReason, 'scroll-hold');
    const scrollSummary = renderEvents.find((event) => event.phase === 'scroll-summary');
    assert.equal(scrollSummary?.fastScrollDrawImageCount, 7);
    assert.equal(scrollSummary?.fastScrollDrawImageTotalMs, 4.6);
    assert.equal(scrollSummary?.fastScrollDrawImageMaxMs, 1.7);
    assert.equal(scrollSummary?.fastScrollPreviewOnlyExperiment, true);
    const previewRead = renderEvents.find((event) => event.phase === 'preview-read');
    assert.equal(previewRead?.source, 'disk-preview');
    assert.equal(previewRead?.durationMs, 2.3);
    assert.equal(previewRead?.scrollHeld, true);
    const pageSlotCommit = renderEvents.find((event) => event.phase === 'page-slot-commit');
    assert.equal(pageSlotCommit?.currentPageNumber, 5);
    assert.equal(pageSlotCommit?.pageSlotRenderPhase, 'update');
    assert.equal(pageSlotCommit?.pageSlotRenderDurationMs, 0.5);
    assert.equal(pageSlotCommit?.pageSlotIsCurrent, true);
    assert.equal(pageSlotCommit?.pageSlotSurface, 'primary');
    const frameStall = renderEvents.find((event) => event.phase === 'frame-stall');
    assert.ok(Number.isFinite(frameStall?.monotonicMs));
    assert.equal(scrollSummary?.scrollMinLeft, -0.5);
    assert.equal(scrollSummary?.scrollMaxLeft, 2.4);
    assert.equal(scrollSummary?.flingHeld, true);
    assert.equal(scrollSummary?.motionProfile, 'slow');
    assert.equal(scrollSummary?.rangeSyncCount, 24);
    assert.equal(scrollSummary?.virtualizationTransientMissingPages, 1);
    const geometry = renderEvents.find((event) => event.phase === 'geometry-change');
    assert.equal(geometry?.pageLeft, 120);
    assert.equal(geometry?.scrollTopBefore, 920);
    const virtualization = renderEvents.find((event) => event.phase === 'virtualization-check');
    assert.equal(virtualization?.missingVisiblePageCount, 1);
    assert.equal(virtualization?.virtualizationCheckDelayFrames, 2);
    const longTask = renderEvents.find((event) => event.phase === 'main-thread-longtask');
    assert.equal(longTask?.activePdfjsTasks, 1);
    assert.equal(longTask?.penActive, true);

    recordAndroidPdfPageRenderEvent({
      pageNumber: 8, phase: 'canvas-cleared',
    });
    recordAndroidPdfPageRenderEvent({
      pageNumber: 9, phase: 'blank-placeholder', source: 'white-background',
    });
    const lifecycleEvents = readAndroidPdfPageRenderEvents();
    assert.equal(lifecycleEvents.at(-2)?.phase, 'canvas-cleared');
    assert.equal(lifecycleEvents.at(-1)?.phase, 'blank-placeholder');
    assert.equal(lifecycleEvents.at(-1)?.source, 'white-background');
    assert.ok((lifecycleEvents.at(-1)?.monotonicMs ?? 0) >= (lifecycleEvents.at(-2)?.monotonicMs ?? 0));

    const runtime: PdfRuntimeInfo = {
      appRuntime: 'tauri-android', appVersion: '1.0.0', os: 'Android 12',
      engine: 'Chromium', engineVersion: '114.0.0.0', pdfjsVersion: '6.4.299',
      nativeUint8ArrayToHex: false, effectiveUint8ArrayToHex: true, uint8ArrayToHexWorks: true,
      nativeMapGetOrInsertComputed: false, effectiveMapGetOrInsertComputed: true, mapGetOrInsertComputedWorks: true,
    };
    const balancedSample = summarizeFrameIntervals([11.1, 12, 16.7, 33.3], 100, { appRuntime: 'tauri-android' });
    const economySample = summarizeFrameIntervals([16.7, 16.7, 33.3, 50], 200, { appRuntime: 'tauri-android' });
    assert.ok(balancedSample);
    assert.ok(economySample);
    const pdfMetric = (lastMs: number) => ({ count: 1, lastMs, averageMs: lastMs, samplesMs: [lastMs] });
    const report = pdfRuntimeReport(runtime, {
      settings: { renderQuality: 'balanced', renderNeighbors: true, frameTiming: true },
      frameTimingByQuality: { balanced: balancedSample, economy: economySample },
      pdfTimings: {
        open: pdfMetric(623.7), firstPage: pdfMetric(243.3), pageJump: pdfMetric(248.4),
        documentSwitch: { count: 0, lastMs: 0, averageMs: 0, samplesMs: [] },
      },
    });
    assert.equal(report.androidPageRenders?.length, 12);
    assert.equal(report.runtime.appRuntime, 'tauri-android');
    assert.equal(report.version, 9);
    assert.match(JSON.stringify(report), /androidPdfMotionFrameTraces/);
    assert.equal(report.performance?.settings.renderQuality, 'balanced');
    assert.equal(report.performance?.frameTimingByQuality.balanced?.fps, balancedSample.fps);
    assert.equal(report.performance?.frameTimingByQuality.economy?.fps, economySample.fps);
    assert.equal(report.performance?.pdfTimings.open.lastMs, 623.7);
    assert.doesNotMatch(JSON.stringify(report), /private-document-id|confidential-exam|%PDF-1\.7/);
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0' },
    });
    recordAndroidPdfPageRenderEvent({
      pageNumber: 3, phase: 'started', scale: 1, devicePixelRatio: 1, maxDpr: 1,
    });
    assert.equal(readAndroidPdfPageRenderEvents().length, 12);
    for (let pageNumber = 3; pageNumber < 140; pageNumber += 1) {
      recordAndroidPdfPageRenderEvent({
        pageNumber, phase: 'started', scale: 1, devicePixelRatio: 1, maxDpr: 1,
      });
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: { userAgent: 'Mozilla/5.0 (Linux; Android 12) Chrome/114.0.0.0' },
      });
    }
    assert.ok(readAndroidPdfPageRenderEvents().length <= 120);
    clearAndroidPdfPageRenderEvents();
    assert.equal(readAndroidPdfPageRenderEvents().length, 0);
  } finally {
    if (oldStorage) Object.defineProperty(globalThis, 'localStorage', oldStorage);
    else Reflect.deleteProperty(globalThis, 'localStorage');
    if (oldWindow) Object.defineProperty(globalThis, 'window', oldWindow);
    else Reflect.deleteProperty(globalThis, 'window');
    if (oldNavigator) Object.defineProperty(globalThis, 'navigator', oldNavigator);
    else Reflect.deleteProperty(globalThis, 'navigator');
  }
});

test('Android browser traces record preview source and PageSlot commits locally', () => {
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const oldWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const oldNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const storage = new MemoryStorage();
  const androidBrowserWindow = new EventTarget();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  Object.defineProperty(globalThis, 'window', { configurable: true, value: androidBrowserWindow });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { userAgent: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36' },
  });
  try {
    assert.equal(isAndroidTauriRuntime(), false);
    recordAndroidPdfPageRenderEvent({
      pageNumber: 6, currentPageNumber: 6, phase: 'page-slot-commit',
      pageSlotRenderPhase: 'update', pageSlotRenderDurationMs: 0.8,
    });
    recordAndroidPdfPageRenderEvent({
      pageNumber: 6, phase: 'placeholder-painted', source: 'memory-preview',
    });
    const events = readAndroidPdfPageRenderEvents();
    assert.equal(events.length, 2);
    assert.equal(events[0]?.phase, 'page-slot-commit');
    assert.equal(events[1]?.source, 'memory-preview');
    assert.doesNotMatch(storage.getItem(ANDROID_PDF_PAGE_RENDER_DIAGNOSTICS_KEY) ?? '', /documentId|filename|pdfData/);

    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0' },
    });
    recordAndroidPdfPageRenderEvent({
      pageNumber: 7, currentPageNumber: 7, phase: 'page-slot-commit',
      pageSlotRenderPhase: 'update', pageSlotRenderDurationMs: 1,
    });
    assert.equal(readAndroidPdfPageRenderEvents().length, 2);
  } finally {
    if (oldStorage) Object.defineProperty(globalThis, 'localStorage', oldStorage);
    else Reflect.deleteProperty(globalThis, 'localStorage');
    if (oldWindow) Object.defineProperty(globalThis, 'window', oldWindow);
    else Reflect.deleteProperty(globalThis, 'window');
    if (oldNavigator) Object.defineProperty(globalThis, 'navigator', oldNavigator);
    else Reflect.deleteProperty(globalThis, 'navigator');
  }
});

test('browser PDF canvas lifecycle traces keep timestamps and affected canvas bounds locally', () => {
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const oldWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const oldNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const storage = new MemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  Object.defineProperty(globalThis, 'window', { configurable: true, value: new EventTarget() });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { userAgent: 'Mozilla/5.0 (Linux; Android 12) AppleWebKit/537.36 Chrome/133.0 Mobile Safari/537.36' },
  });
  try {
    assert.equal(isAndroidTauriRuntime(), false);
    for (const phase of ['canvas-cleared', 'page-canvas-mounted', 'preview-painted', 'render-complete'] as const) {
      recordAndroidPdfPageRenderEvent({
        pageNumber: 11,
        phase,
        regionLeft: -22.45,
        regionTop: 80.26,
        regionRight: 377.55,
        regionBottom: 680.26,
        regionWidth: 400,
        regionHeight: 600,
        viewportWidth: 1280,
        viewportHeight: 720,
      });
    }
    recordAndroidPdfPageRenderEvent({ pageNumber: 11, phase: 'started' });
    const events = readAndroidPdfPageRenderEvents();
    assert.deepEqual(events.map((event) => event.phase), [
      'canvas-cleared', 'page-canvas-mounted', 'preview-painted', 'render-complete',
    ]);
    assert.equal(events[0]?.regionLeft, -22.4);
    assert.equal(events[0]?.regionTop, 80.3);
    assert.equal(events[0]?.regionRight, 377.6);
    assert.equal(events[0]?.regionBottom, 680.3);
    assert.equal(events[0]?.regionWidth, 400);
    assert.equal(events[0]?.regionHeight, 600);
    assert.ok(events.every((event) => Number.isFinite(event.monotonicMs)));
    assert.equal(storage.writes, 1, 'lifecycle events are batched in local storage');
    const report = pdfRuntimeReport({
      appRuntime: 'web-preview', appVersion: '1.0.0', os: 'Android',
      engine: 'Chrome', engineVersion: '133.0.0.0', pdfjsVersion: '6.4.299',
      nativeUint8ArrayToHex: true, effectiveUint8ArrayToHex: true, uint8ArrayToHexWorks: true,
      nativeMapGetOrInsertComputed: true, effectiveMapGetOrInsertComputed: true, mapGetOrInsertComputedWorks: true,
    });
    assert.equal(report.pageCanvasLifecycle.length, 4);
  } finally {
    if (oldStorage) Object.defineProperty(globalThis, 'localStorage', oldStorage);
    else Reflect.deleteProperty(globalThis, 'localStorage');
    if (oldWindow) Object.defineProperty(globalThis, 'window', oldWindow);
    else Reflect.deleteProperty(globalThis, 'window');
    if (oldNavigator) Object.defineProperty(globalThis, 'navigator', oldNavigator);
    else Reflect.deleteProperty(globalThis, 'navigator');
  }
});

test('Android quality-recovery diagnostics measure sharp render time after scroll without storing scope', () => {
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const oldWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const oldNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const storage = new MemoryStorage();
  const androidWindow = Object.assign(new EventTarget(), { __TAURI_INTERNALS__: {} });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  Object.defineProperty(globalThis, 'window', { configurable: true, value: androidWindow });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { userAgent: 'Mozilla/5.0 (Linux; Android 12; wv) AppleWebKit/537.36 Chrome/114.0.0.0 Mobile Safari/537.36' },
  });
  try {
    clearAndroidPdfPageRenderEvents();
    startAndroidPdfQualityRecoveryProbe({
      scope: 'private-document-scope', pageNumber: 10, scale: 1.25,
      scrollStartedAtMs: 1000, scrollEndedAtMs: 1400, motionProfile: 'fast',
    });
    noteAndroidPdfFullQualityReady('another-document', 10, 1.25, false, 1700);
    assert.equal(readAndroidPdfPageRenderEvents().some((event) => event.phase === 'quality-recovery'), false);
    noteAndroidPdfFullQualityReady('private-document-scope', 10, 1.25, false, 1780);

    const qualityRecovery = readAndroidPdfPageRenderEvents().find((event) => event.phase === 'quality-recovery');
    assert.equal(qualityRecovery?.durationMs, 380);
    assert.equal(qualityRecovery?.qualityStartMonotonicMs, 1400);
    assert.equal(qualityRecovery?.qualityReadyMonotonicMs, 1780);
    assert.equal(qualityRecovery?.motionProfile, 'fast');
    assert.equal(qualityRecovery?.cacheHit, false);
    assert.doesNotMatch(JSON.stringify(readAndroidPdfPageRenderEvents()), /private-document-scope|another-document/);

    cancelAndroidPdfQualityRecoveryProbe('private-document-scope');
    startAndroidPdfQualityRecoveryProbe({
      scope: 'private-document-scope', pageNumber: 10, scale: 1.25,
      scrollStartedAtMs: 2000, scrollEndedAtMs: 2200, motionProfile: 'slow',
    });
    noteAndroidPdfFullQualityReady('private-document-scope', 10, 1.25, true, 2150);
    const recoveredFromCache = readAndroidPdfPageRenderEvents().filter((event) => event.phase === 'quality-recovery').at(-1);
    assert.equal(recoveredFromCache?.durationMs, 0, 'quality already ready at scroll stop should report no recovery wait');
    assert.equal(recoveredFromCache?.cacheHit, true);
  } finally {
    clearAndroidPdfPageRenderEvents();
    if (oldStorage) Object.defineProperty(globalThis, 'localStorage', oldStorage);
    else Reflect.deleteProperty(globalThis, 'localStorage');
    if (oldWindow) Object.defineProperty(globalThis, 'window', oldWindow);
    else Reflect.deleteProperty(globalThis, 'window');
    if (oldNavigator) Object.defineProperty(globalThis, 'navigator', oldNavigator);
    else Reflect.deleteProperty(globalThis, 'navigator');
  }
});

test('PDF page-render diagnostics classify the unsupported Map API without storing document data', async () => {
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const oldWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const oldWarn = console.warn;
  const storage = new MemoryStorage();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  Object.defineProperty(globalThis, 'window', { configurable: true, value: new EventTarget() });
  console.warn = () => {};
  try {
    const { recordPdfRenderFailure } = await import('./pdf-runtime-diagnostics');
    const runtime: PdfRuntimeInfo = {
      appRuntime: 'tauri-desktop', appVersion: '1.0.0', os: 'Windows NT 10.0',
      engine: 'WebView2 / Edge', engineVersion: '125.0.0.0', pdfjsVersion: '6.4.299',
      nativeUint8ArrayToHex: false, effectiveUint8ArrayToHex: true, uint8ArrayToHexWorks: true,
      nativeMapGetOrInsertComputed: false, effectiveMapGetOrInsertComputed: true, mapGetOrInsertComputedWorks: true,
    };
    recordPdfRenderFailure(
      new TypeError('this[#t].getOrInsertComputed is not a function in private-document-name.pdf'),
      runtime,
    );
    const raw = storage.getItem(PDF_RUNTIME_DIAGNOSTICS_KEY) ?? '';
    assert.doesNotMatch(raw, /private-document-name/);
    const event = readPdfRuntimeEvents().at(-1);
    assert.equal(event?.source, 'page-render');
    assert.equal(event?.code, 'pdfjs-map-get-or-insert-computed-unavailable');
    assert.equal(event?.valueType, 'Map PDF.js cache');
    assert.equal(event?.runtime.nativeMapGetOrInsertComputed, false);
  } finally {
    console.warn = oldWarn;
    if (oldStorage) Object.defineProperty(globalThis, 'localStorage', oldStorage);
    else Reflect.deleteProperty(globalThis, 'localStorage');
    if (oldWindow) Object.defineProperty(globalThis, 'window', oldWindow);
    else Reflect.deleteProperty(globalThis, 'window');
  }
});

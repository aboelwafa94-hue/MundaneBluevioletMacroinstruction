import { isAndroidTauriRuntime } from './pdf-runtime-diagnostics';
import {
  flushAndroidPdfCanvasBoundsSamples,
  recordAndroidPdfCanvasBoundsSample,
  type AndroidPdfCanvasBoundsPageSample,
  type PdfCanvasBoundsElement,
  type PdfCanvasBoundsGeometry,
  type PdfCanvasBoundsOverflow,
  type PdfCanvasBoundsRect,
} from './pdf-runtime-diagnostics';

export const PDF_CANVAS_BOUNDS_CAPTURE_KEY = 'aew:pdf-canvas-bounds-capture';
export const PDF_CANVAS_BOUNDS_CAPTURE_CHANGED = 'aew:pdf-canvas-bounds-capture-changed';

const IDLE_BASELINE_INTERVAL_MS = 500;
const ACTIVE_SAMPLE_INTERVAL_MS = 160;
const SCROLL_SETTLE_MS = 180;
const AFTER_SAMPLE_DELAYS_MS = [0, 120, 320] as const;
const MAX_VISIBLE_PAGES_PER_SAMPLE = 4;

interface ReaderCaptureState {
  latestBefore: AndroidPdfCanvasBoundsPageSample[] | null;
  active: boolean;
  lastSampleAt: number;
  lastScrollAt: number;
  lastScrollTop: number;
  lastScrollLeft: number;
  latestBeforeAt?: number;
  latestBeforeWallClock?: string;
  latestBeforeDurationMs?: number;
  direction?: PdfCanvasBoundsGeometry['scrollDirection'];
  sampleFrame: number;
  settleTimer: number;
  afterTimers: number[];
}

const captureStates = new Map<HTMLElement, ReaderCaptureState>();
let captureInstalled = false;
let captureEnabled = false;
let baselineTimer = 0;
let captureOverride: boolean | null = null;

function readCaptureEnabled() {
  if (captureOverride != null) return captureOverride;
  try {
    return window.sessionStorage.getItem(PDF_CANVAS_BOUNDS_CAPTURE_KEY) === '1';
  } catch {
    return false;
  }
}

export function isPdfCanvasBoundsCaptureEnabled() {
  return readCaptureEnabled();
}

export function setPdfCanvasBoundsCaptureEnabled(enabled: boolean) {
  captureOverride = enabled;
  try {
    if (enabled) window.sessionStorage.setItem(PDF_CANVAS_BOUNDS_CAPTURE_KEY, '1');
    else window.sessionStorage.removeItem(PDF_CANVAS_BOUNDS_CAPTURE_KEY);
  } catch {
    // The in-memory toggle still works for this app session.
  }
  window.dispatchEvent(new Event(PDF_CANVAS_BOUNDS_CAPTURE_CHANGED));
}

function rounded(value: number) {
  return Math.round(value * 10) / 10;
}

function rectFor(element: HTMLElement): PdfCanvasBoundsRect {
  const rect = element.getBoundingClientRect();
  return {
    left: rounded(rect.left),
    top: rounded(rect.top),
    right: rounded(rect.right),
    bottom: rounded(rect.bottom),
    width: rounded(rect.width),
    height: rounded(rect.height),
  };
}

function contentRectFor(element: HTMLElement): PdfCanvasBoundsRect {
  const rect = element.getBoundingClientRect();
  const left = rect.left + element.clientLeft;
  const top = rect.top + element.clientTop;
  const right = left + element.clientWidth;
  const bottom = top + element.clientHeight;
  return {
    left: rounded(left),
    top: rounded(top),
    right: rounded(right),
    bottom: rounded(bottom),
    width: rounded(element.clientWidth),
    height: rounded(element.clientHeight),
  };
}

function intersectRects(left: PdfCanvasBoundsRect, right: PdfCanvasBoundsRect): PdfCanvasBoundsRect {
  const x1 = Math.max(left.left, right.left);
  const y1 = Math.max(left.top, right.top);
  const x2 = Math.max(x1, Math.min(left.right, right.right));
  const y2 = Math.max(y1, Math.min(left.bottom, right.bottom));
  return {
    left: rounded(x1),
    top: rounded(y1),
    right: rounded(x2),
    bottom: rounded(y2),
    width: rounded(x2 - x1),
    height: rounded(y2 - y1),
  };
}

function overflowAgainst(inner: PdfCanvasBoundsRect, outer: PdfCanvasBoundsRect): PdfCanvasBoundsOverflow {
  return {
    left: rounded(Math.max(0, outer.left - inner.left)),
    top: rounded(Math.max(0, outer.top - inner.top)),
    right: rounded(Math.max(0, inner.right - outer.right)),
    bottom: rounded(Math.max(0, inner.bottom - outer.bottom)),
  };
}

function isClipping(value: string) {
  return value !== 'visible';
}

function elementSnapshot(role: string, element: HTMLElement): PdfCanvasBoundsElement {
  const style = window.getComputedStyle(element);
  return {
    role,
    rect: rectFor(element),
    overflow: style.overflow,
    overflowX: style.overflowX,
    overflowY: style.overflowY,
    transform: style.transform,
    position: style.position,
    clipPath: style.clipPath,
    clientWidth: element.clientWidth,
    clientHeight: element.clientHeight,
    ...(element instanceof HTMLCanvasElement
      ? { pixelWidth: element.width, pixelHeight: element.height } : {}),
  };
}

function visiblePageSlots(scrollRoot: HTMLElement, viewport: PdfCanvasBoundsRect) {
  const slots = Array.from(scrollRoot.querySelectorAll<HTMLElement>('[data-testid^="page-slot-"]'));
  return slots.filter((slot) => {
    if (slot.dataset.documentKind !== 'pdf' || slot.dataset.pageLayer !== 'page') return false;
    const rect = rectFor(slot);
    return rect.right > viewport.left && rect.left < viewport.right
      && rect.bottom > viewport.top && rect.top < viewport.bottom;
  }).slice(0, MAX_VISIBLE_PAGES_PER_SAMPLE);
}

function samplePage(
  scrollRoot: HTMLElement,
  slot: HTMLElement,
  viewportRect: PdfCanvasBoundsRect,
  stage: PdfCanvasBoundsGeometry['stage'],
  scrollActive: boolean,
  direction: PdfCanvasBoundsGeometry['scrollDirection'],
): AndroidPdfCanvasBoundsPageSample | null {
  const pageNumber = Number(slot.dataset.page);
  if (!Number.isInteger(pageNumber) || pageNumber < 1) return null;
  const pageWrapper = slot.firstElementChild instanceof HTMLElement ? slot.firstElementChild : null;
  if (!pageWrapper) return null;
  const canvas = slot.querySelector<HTMLCanvasElement>(`canvas[data-testid="canvas-pdf-page-${pageNumber}"]`);
  const canvasWrapper = canvas?.parentElement instanceof HTMLElement ? canvas.parentElement : null;
  const additionalCanvases = Array.from(slot.querySelectorAll<HTMLCanvasElement>('canvas'))
    .filter((candidate) => candidate !== canvas)
    .slice(0, 8)
    .map((candidate, index) => ({
      canvas: candidate,
      role: canvasWrapper?.contains(candidate) ? `tile-canvas-${index + 1}` : `aux-canvas-${index + 1}`,
    }));
  const elements: PdfCanvasBoundsElement[] = [
    elementSnapshot('page-slot', slot),
    elementSnapshot('page-wrapper', pageWrapper),
  ];
  const seen = new Set<HTMLElement>([slot, pageWrapper]);
  let effectiveClip = viewportRect;
  let clipPathPresent = false;
  let ancestor: HTMLElement | null = canvasWrapper ?? pageWrapper;
  let clipAncestorIndex = 0;
  while (ancestor) {
    const style = window.getComputedStyle(ancestor);
    const include = ancestor === canvasWrapper
      || ancestor === slot
      || ancestor === scrollRoot
      || isClipping(style.overflowX)
      || isClipping(style.overflowY)
      || style.transform !== 'none'
      || style.clipPath !== 'none';
    if (include && !seen.has(ancestor)) {
      const role = ancestor === scrollRoot
        ? 'scroll-viewport'
        : ancestor === canvasWrapper
          ? 'canvas-wrapper'
          : `clip-ancestor-${++clipAncestorIndex}`;
      elements.push(elementSnapshot(role, ancestor));
      seen.add(ancestor);
    }
    if (ancestor === scrollRoot) break;

    if (isClipping(style.overflowX) || isClipping(style.overflowY)) {
      const clipBox = contentRectFor(ancestor);
      const axisClip = {
        ...effectiveClip,
        left: isClipping(style.overflowX) ? clipBox.left : effectiveClip.left,
        right: isClipping(style.overflowX) ? clipBox.right : effectiveClip.right,
        top: isClipping(style.overflowY) ? clipBox.top : effectiveClip.top,
        bottom: isClipping(style.overflowY) ? clipBox.bottom : effectiveClip.bottom,
      };
      effectiveClip = intersectRects(effectiveClip, axisClip);
    }
    if (style.clipPath !== 'none') clipPathPresent = true;
    ancestor = ancestor.parentElement;
  }
  if (canvas) elements.push(elementSnapshot('canvas', canvas));
  for (const entry of additionalCanvases) {
    elements.push(elementSnapshot(entry.role, entry.canvas));
  }
  if (!elements.some((element) => element.role === 'scroll-viewport')) {
    elements.push(elementSnapshot('scroll-viewport', scrollRoot));
  }
  const canvasRect = canvas ? rectFor(canvas) : null;
  const pageSlotRect = elements.find((element) => element.role === 'page-slot')!.rect;
  const pageWrapperRect = elements.find((element) => element.role === 'page-wrapper')!.rect;
  return {
    pageNumber,
    geometry: {
      stage,
      scrollActive,
      ...(direction ? { scrollDirection: direction } : {}),
      scrollTop: rounded(scrollRoot.scrollTop),
      scrollLeft: rounded(scrollRoot.scrollLeft),
      scrollViewport: viewportRect,
      effectiveClip,
      elements: elements.slice(0, 16),
      ...(canvasRect ? {
        outsidePageSlot: overflowAgainst(canvasRect, pageSlotRect),
        outsidePageWrapper: overflowAgainst(canvasRect, pageWrapperRect),
        outsideEffectiveClip: overflowAgainst(canvasRect, effectiveClip),
      } : {}),
      ...(additionalCanvases.length ? {
        additionalCanvasOverflows: additionalCanvases.map(({ canvas: additionalCanvas, role }) => {
          const rect = rectFor(additionalCanvas);
          return {
            role,
            outsidePageSlot: overflowAgainst(rect, pageSlotRect),
            outsidePageWrapper: overflowAgainst(rect, pageWrapperRect),
            outsideEffectiveClip: overflowAgainst(rect, effectiveClip),
          };
        }),
      } : {}),
      clipPathPresent,
    },
  };
}

function capturePages(
  scrollRoot: HTMLElement,
  stage: PdfCanvasBoundsGeometry['stage'],
  scrollActive: boolean,
  direction?: PdfCanvasBoundsGeometry['scrollDirection'],
) {
  const viewportRect = contentRectFor(scrollRoot);
  return visiblePageSlots(scrollRoot, viewportRect).flatMap((slot) => {
    const sample = samplePage(scrollRoot, slot, viewportRect, stage, scrollActive, direction);
    return sample ? [sample] : [];
  });
}

function recordPages(
  pages: AndroidPdfCanvasBoundsPageSample[],
  captureDurationMs: number,
  timestamp?: { occurredAt: string; monotonicMs: number },
) {
  if (!pages.length) return;
  recordAndroidPdfCanvasBoundsSample({
    pages,
    captureDurationMs,
    ...(timestamp ? timestamp : {}),
  });
}

function stateFor(scrollRoot: HTMLElement): ReaderCaptureState {
  let state = captureStates.get(scrollRoot);
  if (!state) {
    state = {
      latestBefore: null,
      active: false,
      lastSampleAt: 0,
      lastScrollAt: 0,
      lastScrollTop: scrollRoot.scrollTop,
      lastScrollLeft: scrollRoot.scrollLeft,
      sampleFrame: 0,
      settleTimer: 0,
      afterTimers: [],
    };
    captureStates.set(scrollRoot, state);
  }
  return state;
}

function clearAfterTimers(state: ReaderCaptureState) {
  if (state.settleTimer) window.clearTimeout(state.settleTimer);
  state.settleTimer = 0;
  for (const timer of state.afterTimers) window.clearTimeout(timer);
  state.afterTimers = [];
}

function scheduleAfterSamples(scrollRoot: HTMLElement, state: ReaderCaptureState) {
  clearAfterTimers(state);
  state.settleTimer = window.setTimeout(() => {
    state.settleTimer = 0;
    if (performance.now() - state.lastScrollAt < SCROLL_SETTLE_MS) return;
    state.active = false;
    AFTER_SAMPLE_DELAYS_MS.forEach((delay, index) => {
      const timer = window.setTimeout(() => {
        if (state.active) return;
        const startedAt = performance.now();
        const pages = capturePages(scrollRoot, 'after', false, state.direction);
        recordPages(pages, performance.now() - startedAt);
        if (index === AFTER_SAMPLE_DELAYS_MS.length - 1) flushAndroidPdfCanvasBoundsSamples();
      }, delay);
      state.afterTimers.push(timer);
    });
  }, SCROLL_SETTLE_MS);
}

function queueDuringSample(scrollRoot: HTMLElement, state: ReaderCaptureState, now: number) {
  if (state.sampleFrame || now - state.lastSampleAt < ACTIVE_SAMPLE_INTERVAL_MS) return;
  state.lastSampleAt = now;
  state.sampleFrame = window.requestAnimationFrame(() => {
    state.sampleFrame = 0;
    if (!state.active) return;
    const startedAt = performance.now();
    const pages = capturePages(scrollRoot, 'during', true, state.direction);
    recordPages(pages, performance.now() - startedAt);
  });
}

function onScrollCapture(event: Event) {
  const scrollRoot = event.target;
  if (!(scrollRoot instanceof HTMLElement) || scrollRoot.dataset.testid !== 'workspace-scroll') return;
  const now = performance.now();
  const state = stateFor(scrollRoot);
  const deltaTop = scrollRoot.scrollTop - state.lastScrollTop;
  const deltaLeft = scrollRoot.scrollLeft - state.lastScrollLeft;
  if (Math.abs(deltaTop) > 0.1) state.direction = deltaTop > 0 ? 'down' : 'up';
  else if (Math.abs(deltaLeft) > 0.1) state.direction = deltaLeft > 0 ? 'right' : 'left';
  state.lastScrollTop = scrollRoot.scrollTop;
  state.lastScrollLeft = scrollRoot.scrollLeft;
  state.lastScrollAt = now;

  if (!state.active) {
    state.active = true;
    if (state.latestBefore) {
      recordPages(state.latestBefore, state.latestBeforeDurationMs ?? 0,
        state.latestBeforeAt != null && state.latestBeforeWallClock
          ? { monotonicMs: state.latestBeforeAt, occurredAt: state.latestBeforeWallClock }
          : undefined);
    }
  }
  queueDuringSample(scrollRoot, state, now);
  scheduleAfterSamples(scrollRoot, state);
}

function captureIdleBaselines() {
  for (const scrollRoot of document.querySelectorAll<HTMLElement>('[data-testid="workspace-scroll"]')) {
    const state = stateFor(scrollRoot);
    if (state.active) continue;
    const startedAt = performance.now();
    const wallClock = new Date().toISOString();
    state.latestBefore = capturePages(scrollRoot, 'before', false, state.direction);
    const finishedAt = performance.now();
    state.latestBeforeAt = startedAt;
    state.latestBeforeWallClock = wallClock;
    state.latestBeforeDurationMs = finishedAt - startedAt;
  }
  for (const [scrollRoot] of captureStates) {
    if (!document.contains(scrollRoot)) captureStates.delete(scrollRoot);
  }
}

function stopCapture() {
  document.removeEventListener('scroll', onScrollCapture, true);
  if (baselineTimer) window.clearInterval(baselineTimer);
  baselineTimer = 0;
  for (const [scrollRoot, state] of captureStates) {
    clearAfterTimers(state);
    if (state.sampleFrame) window.cancelAnimationFrame(state.sampleFrame);
    scrollRoot.removeEventListener('scroll', onScrollCapture, true);
  }
  captureStates.clear();
  flushAndroidPdfCanvasBoundsSamples();
  captureEnabled = false;
}

function syncCaptureState() {
  const shouldCapture = isAndroidTauriRuntime() && readCaptureEnabled();
  if (captureEnabled === shouldCapture) return;
  stopCapture();
  if (!shouldCapture) return;
  captureEnabled = true;
  document.addEventListener('scroll', onScrollCapture, { capture: true, passive: true });
  baselineTimer = window.setInterval(captureIdleBaselines, IDLE_BASELINE_INTERVAL_MS);
  captureIdleBaselines();
}

export function installPdfCanvasBoundsCapture() {
  if (captureInstalled || typeof window === 'undefined' || typeof document === 'undefined') return;
  captureInstalled = true;
  window.addEventListener(PDF_CANVAS_BOUNDS_CAPTURE_CHANGED, syncCaptureState);
  window.addEventListener('storage', syncCaptureState);
  syncCaptureState();
}

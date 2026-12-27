import {
  isAppInteractionRenderHeld, isAppPinchZoomActive, isAppScrollRenderHeld, shouldPauseBackgroundRender,
} from './app-render-holds';
import { isAndroidPdfMotionFrameTraceCaptureArmed, recordAndroidPdfFrameWork } from './pdf-runtime-diagnostics';

export type PdfRenderKind = 'full' | 'preview' | 'motion-preview' | 'page-jump' | 'tile';

export function shouldPauseFastScrollExperimentRaster(
  experimentEnabled: boolean,
  androidRuntime: boolean,
  fastScroll: boolean,
  fullRaster: boolean,
): boolean {
  return experimentEnabled && androidRuntime && fastScroll && fullRaster;
}

export function shouldThrottleSettledFullRasterStart(input: {
  experimentEnabled: boolean;
  androidRuntime: boolean;
  scrollHeld: boolean;
  fullRaster: boolean;
  priority: number;
  frameGatePending: boolean;
}): boolean {
  return input.experimentEnabled
    && input.androidRuntime
    && !input.scrollHeld
    && input.fullRaster
    && Number.isFinite(input.priority)
    && input.priority <= 1
    && input.frameGatePending;
}

export function shouldPreemptPdfRenderForVisiblePage(
  active: { kind: PdfRenderKind; priority: number },
  waiting: { kind: PdfRenderKind; priority: number },
): boolean {
  if (waiting.priority !== 0) return false;
  const activeIsPreview = active.kind === 'preview'
    || active.kind === 'motion-preview'
    || active.kind === 'page-jump';
  if (waiting.kind === 'motion-preview' || waiting.kind === 'page-jump') {
    return activeIsPreview && active.priority > waiting.priority;
  }
  if (waiting.kind !== 'full') return false;
  if (active.kind === 'full') return active.priority > waiting.priority;
  return activeIsPreview;
}

export function shouldPausePdfRender(
  priority: number,
  androidRuntime: boolean,
  kind: PdfRenderKind = 'full',
): boolean {
  if (androidRuntime && isAppPinchZoomActive()) return kind !== 'tile' || priority > 1;
  if (!androidRuntime && isAppScrollRenderHeld()) {
    if (isAppInteractionRenderHeld() && priority !== 0) return true;
    if (kind === 'full') return true;
    if (kind === 'page-jump') return priority !== 0;
    if (kind === 'tile') return priority > 1;
    return !Number.isFinite(priority) || priority > 1;
  }
  // Android scrolling and release flings get an uninterrupted motion window:
  // use already-painted pixels/previews, then rasterize after the fling settles.
  if (androidRuntime && isAppScrollRenderHeld()) {
    if (kind === 'page-jump') return priority !== 0;
    if (kind === 'motion-preview') return priority > 1 || isAppInteractionRenderHeld();
    return true;
  }
  return shouldPauseBackgroundRender(priority);
}
export function schedulePdfRenderContinuation(
  continueRendering: () => void,
  options: {
    androidRuntime: boolean;
    motionActive: boolean;
    yieldDuringMotion?: boolean;
    isAborted: () => boolean;
    requestFrame: (callback: () => void) => void;
    scheduleTask: (callback: () => void) => void;
  },
): void {
  if (options.isAborted()) return;
  const runContinuation = () => {
    if (options.isAborted()) return;
    const startedAt = isAndroidPdfMotionFrameTraceCaptureArmed() ? performance.now() : null;
    try {
      continueRendering();
    } finally {
      if (startedAt !== null) recordAndroidPdfFrameWork('pdfjs-continuation', performance.now() - startedAt);
    }
  };
  if ((!options.androidRuntime && !options.yieldDuringMotion) || !options.motionActive) {
    runContinuation();
    return;
  }
  options.requestFrame(() => {
    options.scheduleTask(() => {
      runContinuation();
    });
  });
}

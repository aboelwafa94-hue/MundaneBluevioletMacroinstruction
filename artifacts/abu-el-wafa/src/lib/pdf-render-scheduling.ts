import {
  isAppInteractionRenderHeld, isAppPinchZoomActive, isAppScrollRenderHeld, shouldPauseBackgroundRender,
} from './app-render-holds';

export function shouldPausePdfRender(
  priority: number,
  androidRuntime: boolean,
  kind: 'full' | 'preview' | 'motion-preview' | 'page-jump' | 'tile' = 'full',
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
    isAborted: () => boolean;
    requestFrame: (callback: () => void) => void;
    scheduleTask: (callback: () => void) => void;
  },
): void {
  if (options.isAborted()) return;
  if (!options.androidRuntime || !options.motionActive) {
    continueRendering();
    return;
  }
  options.requestFrame(() => {
    options.scheduleTask(() => {
      if (!options.isAborted()) continueRendering();
    });
  });
}

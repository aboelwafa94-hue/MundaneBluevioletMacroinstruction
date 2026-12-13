import {
  isAppFastScrollActive, isAppInteractionRenderHeld, isAppPinchZoomActive, isAppScrollRenderHeld,
  shouldPauseBackgroundRender,
} from './app-render-holds';

export function shouldPausePdfRender(
  priority: number,
  androidRuntime: boolean,
  kind: 'full' | 'preview' | 'page-jump' | 'tile' = 'full',
): boolean {
  if (androidRuntime && isAppPinchZoomActive()) return kind !== 'tile' || priority > 1;
  if (!androidRuntime && isAppScrollRenderHeld()) {
    if (isAppInteractionRenderHeld() && priority !== 0) return true;
    if (kind === 'full') return true;
    if (kind === 'page-jump') return priority !== 0;
    if (kind === 'tile') return priority > 1;
    return !Number.isFinite(priority) || priority > 1;
  }
  // Fast Android motion uses previews for visible pages. A direct page jump
  // may finish its active full raster after the preview; other full rasters wait.
  if (androidRuntime && isAppScrollRenderHeld()) {
    if (isAppInteractionRenderHeld() && priority !== 0) return true;
    if (isAppFastScrollActive()) {
      if (kind === 'page-jump') return priority !== 0;
      if (kind === 'tile') return true;
      return kind === 'preview' ? !Number.isFinite(priority) || priority >= -1 : true;
    }
    if (kind === 'tile') return priority > 1;
    return (kind !== 'full' && kind !== 'page-jump') || !Number.isFinite(priority) || priority > 1;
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

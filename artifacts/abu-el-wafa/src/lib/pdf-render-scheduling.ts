import { isAppScrollRenderHeld, shouldPauseBackgroundRender } from './app-render-holds';

export function shouldPausePdfRender(priority: number, androidRuntime: boolean): boolean {
  // Full-resolution PDF.js work must not compete with an Android scroll,
  // including the page currently entering the viewport. Cached pixels stay
  // visible; queued rasters resume when the scroll hold is released.
  if (androidRuntime && isAppScrollRenderHeld()) return true;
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

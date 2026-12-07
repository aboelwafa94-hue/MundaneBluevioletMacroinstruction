import { isAppScrollRenderHeld, shouldPauseBackgroundRender } from './app-render-holds';

/** Android WebView keeps PDF.js work off the active frame while the user scrolls. */
export function shouldPausePdfRender(priority: number, androidRuntime: boolean): boolean {
  if (androidRuntime && isAppScrollRenderHeld()) return priority !== 0;
  return shouldPauseBackgroundRender(priority);
}

/** Yield between PDF.js chunks so touch and compositor work can use the next frame. */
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

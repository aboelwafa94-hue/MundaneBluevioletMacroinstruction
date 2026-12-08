import { isAppScrollRenderHeld, shouldPauseBackgroundRender } from './app-render-holds';

export function shouldPausePdfRender(
  priority: number,
  androidRuntime: boolean,
  kind: 'full' | 'preview' = 'full',
): boolean {
  // During Android scrolling, permit low-resolution previews for the active
  // page and its visible neighbors only. Full rasters and distant previews wait.
  if (androidRuntime && isAppScrollRenderHeld()) {
    return kind === 'preview' ? !Number.isFinite(priority) || priority >= -1 : true;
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

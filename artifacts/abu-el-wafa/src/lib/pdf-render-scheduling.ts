import {
  isAppFastScrollActive, isAppInteractionRenderHeld, isAppScrollRenderHeld, shouldPauseBackgroundRender,
} from './app-render-holds';

export function shouldPausePdfRender(
  priority: number,
  androidRuntime: boolean,
  kind: 'full' | 'preview' = 'full',
): boolean {
  // Fast Android motion uses previews for the active page and its neighbors.
  // Slow motion keeps those same pages at full quality; offscreen work waits.
  if (androidRuntime && isAppScrollRenderHeld()) {
    if (isAppInteractionRenderHeld() && priority !== 0) return true;
    if (isAppFastScrollActive()) {
      return kind === 'preview' ? !Number.isFinite(priority) || priority >= -1 : true;
    }
    return kind !== 'full' || !Number.isFinite(priority) || priority > 1;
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
